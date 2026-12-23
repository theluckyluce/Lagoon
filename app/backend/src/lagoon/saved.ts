import {randomUUID} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {schedule} from '../shared/lagoon.js'
import {lstat,readFile,readdir,unlink,rename,writeFile,open} from 'node:fs/promises'
import path from 'node:path'
import {z} from 'zod'
import type {Game} from './game.js'
import {uploadedMediaPath} from '../storage/mediaAccess.js'

export type Room=Game & {owner:string; archived?:boolean}
export const roomFile=/^[A-Z2-9]{5}\.json$/
export const changeRoom=z.discriminatedUnion('action',[
  z.object({action:z.literal('rename'),title:z.string().trim().min(1).max(80),revision:z.number().int()}),
  z.object({action:z.enum(['archive','restore']),revision:z.number().int()}),
  z.object({action:z.literal('repair'),revision:z.number().int()}),
  z.object({action:z.literal('delete'),confirm:z.string(),revision:z.number().int()})
])

class InvalidSnapshot extends Error {}
export async function readRoom(folder:string,id:string,previous=false){
  if(!roomFile.test(id+'.json')||!(await lstat(folder)).isDirectory())throw Error('Invalid room directory.')
  const filename=path.join(folder,id+(previous?'.prev':'.json'))
  const stat=await lstat(filename)
  if(!stat.isFile())throw Error('Invalid room file.')
  const raw=await readFile(filename,'utf8')
  try{
    const saved=JSON.parse(raw)
    const g:Room=saved.game
    const slots=schedule(g.rules)
    if(saved.version===1&&g.code===id&&g.owner&&g.hostKey&&g.tvKey&&g.keys&&
       Array.isArray(g.players)&&Array.isArray(g.played)&&Array.isArray(g.receipts)&&
       Number.isInteger(g.revision)&&Number.isInteger(g.attempt)&&slots[g.cursor]&&
       slots.every(s=>Array.isArray(g.boards[s.id])&&g.boards[s.id].length)&&
       (!g.active||g.boards[slots[g.cursor].id].some(q=>q.id===g.active))&&
       ['standings','stakes','ready','collect','review','verbal','lobby','board','preview','reading','open','answering','resolved','finished'].includes(g.phase))
      return {game:g,bytes:stat.size}
  }catch{ /* Truncated JSON or incomplete state */ }
  throw new InvalidSnapshot('Invalid room snapshot.')
}

async function replace(filename:string,game:Room){
  const temp=filename+'.'+randomUUID()+'.tmp'
  try{
    await writeFile(temp,JSON.stringify({version:1,game}),{flag:'wx',mode:0o600,flush:true})
    for(let retry=0;;retry++){
      try{await rename(temp,filename);return}
      catch(e){
        const code=(e as NodeJS.ErrnoException).code
        if(process.platform!=='win32'||retry>=4||(code!=='EPERM'&&code!=='EBUSY'))throw e
        await delay(15*2**retry)
      }
    }
  }finally{await unlink(temp).catch(()=>{})}
}

export async function persist(folder:string,g:Room,initial=false){
  const base=path.join(folder,g.code)
  if(initial){
    if(await lstat(base+'.prev').catch(e=>{if(e.code!=='ENOENT')throw e}))throw Error('Room code in use.')
    const file=await open(base+'.json','wx',0o600)
    try{
      await file.writeFile(JSON.stringify({version:1,game:g}))
      await file.sync()
    }catch(error){
      await file.close()
      await unlink(base+'.json').catch(()=>{})
      throw error
    }finally{await file.close()}
    return
  }
  const {game:old}=await readRoom(folder,g.code)
  if(old.hostKey!==g.hostKey||old.owner!==g.owner||old.revision>g.revision)throw Error('Room changed on disk.')
  await replace(base+'.prev',old)
  await replace(base+'.json',g)
}

// Only a damaged primary can be rolled back. Never promote a save in response to a transient I/O error.
export async function recoverable(folder:string,id:string){
  try{await readRoom(folder,id)}
  catch(e){if(e instanceof InvalidSnapshot)return (await readRoom(folder,id,true)).game;throw e}
  throw Error('Primary save is readable.')
}
export async function repairRoom(folder:string,id:string,owner:string,revision:number){
  const g=await recoverable(folder,id)
  if(g.owner!==owner||g.revision!==revision)throw Error('Recovery copy changed.')
  g.archived=true
  g.revision++
  await replace(path.join(folder,id+'.json'),g)
}

// Only the three pinned fields on a scheduled clue can nominate a file for removal.
async function inventory(folder:string,g:Room){
  const clips=path.join(folder,'clips')
  const names=new Set<string>()
  const prefix='/api/lagoon/media/'+g.code+'/'
  for(const q of Object.values(g.boards).flat()){
    for(const url of [q.source?.mediaUrl,q.source?.responseMediaUrl,q.source?.clueAudioUrl]){
      if(!url)continue
      const name=url.slice(prefix.length)
      if(!url.startsWith(prefix)||!z.string().uuid().safeParse(path.parse(name).name).success||
        path.basename(name)!==name||!uploadedMediaPath(clips,name))throw Error('Invalid media reference.')
      names.add(name)
    }
  }
  let mediaBytes=0, missing=0
  const files=new Map<string,number>()
  if(names.size){
    const dir=await lstat(clips).catch(e=>{if(e.code!=='ENOENT')throw e})
    if(dir&&!dir.isDirectory())throw Error('Invalid media directory.')
  }
  for(const name of names){
    const stat=await lstat(path.join(clips,name)).catch(e=>{if(e.code!=='ENOENT')throw e})
    if(!stat){missing++;continue}
    if(!stat.isFile())throw Error('Invalid media file.')
    files.set(name,stat.size)
    mediaBytes+=stat.size
  }
  return {files,mediaBytes,missing}
}

export async function describeRoom(folder:string,id:string,owner:string,connected:number){
  const {game:g,bytes}=await readRoom(folder,id)
  if(g.owner!==owner)return
  const {mediaBytes,missing}=await inventory(folder,g)
  const backup=await lstat(path.join(folder,id+'.prev')).catch(e=>{if(e.code!=='ENOENT')throw e})
  return {code:id,title:g.title??'Untitled',phase:g.phase,at:g.savedAt??0,revision:g.revision,
    archived:!!g.archived,connected,players:g.players.length,bytes:bytes+(backup?.size??0),mediaBytes,missing}
}

export async function removeArchived(folder:string,g:Room){
  if(!g.archived||!roomFile.test(g.code+'.json')||!(await lstat(folder)).isDirectory())throw Error('Archive this game first.')
  const {files}=await inventory(folder,g)
  // Fail before deleting anything if a second snapshot cannot be checked.
  if(files.size)for(const name of await readdir(folder)){
    if(!/^[A-Z2-9]{5}\.(json|prev)$/.test(name)||name.slice(0,5)===g.code)continue
    const other=await readRoom(folder,name.slice(0,5),name.endsWith('.prev'))
    const references=JSON.stringify(other.game).toLowerCase()
    for(const file of files.keys())if(references.includes(file.toLowerCase()))files.delete(file)
  }
  // An interruption can leave an unused copy, never a saved game missing its media.
  await unlink(path.join(folder,g.code+'.prev')).catch(e=>{if(e.code!=='ENOENT')throw e})
  await unlink(path.join(folder,g.code+'.json'))
  let freed=0, retained=0
  for(const [name,size] of files){
    try{await unlink(path.join(folder,'clips',name));freed+=size}
    catch{retained++}
  }
  return {freed,retained}
}
