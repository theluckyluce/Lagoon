import {lstat,readFile,readdir,unlink} from 'node:fs/promises'
import path from 'node:path'
import {z} from 'zod'
import type {Game} from './game.js'
import {uploadedMediaPath} from '../storage/mediaAccess.js'

export type Room=Game & {owner:string; archived?:boolean}
export const roomFile=/^[A-Z2-9]{5}\.json$/
export const changeRoom=z.discriminatedUnion('action',[
  z.object({action:z.literal('rename'),title:z.string().trim().min(1).max(80),revision:z.number().int()}),
  z.object({action:z.enum(['archive','restore']),revision:z.number().int()}),
  z.object({action:z.literal('delete'),confirm:z.string(),revision:z.number().int()})
])

export async function readRoom(folder:string,id:string){
  if(!roomFile.test(id+'.json')||!(await lstat(folder)).isDirectory())throw Error('Invalid room directory.')
  const filename=path.join(folder,id+'.json')
  const stat=await lstat(filename)
  if(!stat.isFile())throw Error('Invalid room file.')
  const saved=JSON.parse(await readFile(filename,'utf8'))
  if(saved.version!==1||saved.game?.code!==id||!saved.game.boards||!Array.isArray(saved.game.players))
    throw Error('Invalid room snapshot.')
  return {game:saved.game as Room,bytes:stat.size}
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
  return {code:id,title:g.title??'Untitled',phase:g.phase,at:g.savedAt??0,revision:g.revision,
    archived:!!g.archived,connected,players:g.players.length,bytes,mediaBytes,missing}
}

export async function removeArchived(folder:string,g:Room){
  if(!g.archived||!roomFile.test(g.code+'.json')||!(await lstat(folder)).isDirectory())throw Error('Archive this game first.')
  const {files}=await inventory(folder,g)
  // Fail before deleting anything if a second snapshot cannot be checked.
  if(files.size)for(const name of await readdir(folder)){
    if(!roomFile.test(name)||name===g.code+'.json')continue
    const other=await readRoom(folder,name.slice(0,5))
    const references=JSON.stringify(other.game).toLowerCase()
    for(const file of files.keys())if(references.includes(file.toLowerCase()))files.delete(file)
  }
  // An interruption can leave an unused copy, never a saved game missing its media.
  await unlink(path.join(folder,g.code+'.json'))
  let freed=0, retained=0
  for(const [name,size] of files){
    try{await unlink(path.join(folder,'clips',name));freed+=size}
    catch{retained++}
  }
  return {freed,retained}
}
