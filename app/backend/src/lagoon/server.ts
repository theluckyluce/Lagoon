import { randomInt, randomUUID } from 'node:crypto'
import { mkdir, readdir, unlink } from 'node:fs/promises'
import path from 'node:path'
import type { Server } from 'socket.io'
import { z } from 'zod'
import type { Express } from 'express'
import { copyFile, constants, lstat } from 'node:fs/promises'
import { uploadedMediaPath, canReadUploadedMedia } from '../storage/mediaAccess.js'
import { themes } from '../shared/lagoon.js'
import { settings } from './presets.js'
import { getBoard } from '../storage/boardStorage.js'
import { requireHostPasscode } from '../middleware/requireHostPasscode.js'
import { canAccessBoard, getHostUser } from '../middleware/adminAuth.js'
import { expire, act, createGame, join, project } from './game.js'
import {changeRoom,describeRoom,persist,readRoom,recoverable,repairRoom,removeArchived,roomFile,type Room} from './saved.js'
import type { Reply, Role, SavedRoom } from '../shared/lagoon.js'

const code = z.string().regex(/^[A-Z2-9]{5}$/)
const key = z.string().uuid()
const commands = z.object({
  entry:z.union([z.string().max(500),z.array(z.string().max(64)).max(12)]).optional(),
  action:z.enum(['resume','progress','announce','draft','submit','close','flip','score','expose','judgeYes','judgeNo','early','correctScore','showAnswer','replay','position','ended','open','practice','assign','captain','shuffle','start','pick','cancel','reveal','buzz','right','wrong','pass','undo','continue','advance']),
  playback:z.number().int().nonnegative().optional(), amount:z.number().int().min(-1000000).max(1000000).optional(),
  position:z.object({voiceDone:z.boolean().optional(),main:z.number().min(0).max(86400),voice:z.number().min(0).max(86400)}).optional(),
  id:key, attempt:z.number().int().nonnegative(), tile:z.string().max(128).optional()
})
const events = z.discriminatedUnion('type',[
  z.object({type:z.literal('create'), regular:z.union([z.literal(1),z.literal(2)]),
    format:z.enum(['board','sequence']),seconds:z.number().int().min(0).max(600),
    theme:z.enum(themes).optional(),rules:settings.optional(),boardId:key.optional(),version:z.string().optional(),
    short:z.boolean(),passcode:z.string().max(512).optional()}),
  z.object({type:z.literal('join'),code,name:z.string().trim().min(1).max(20)}),
  z.object({type:z.literal('attach'),code,key}),
  z.object({type:z.literal('command'),command:commands})
])
type Access = {code:string; role:Role; player?:string}

function identify(g: Room, secret: string): Access {
  const code=g.code
  if (secret===g.hostKey) return {code,role:'host'}
  if (secret===g.tvKey) return {code,role:'tv'}
  const player=g.players.find(p=>g.keys[p.id]===secret)
  if (player) return {code,role:'phone',player:player.id}
  throw Error('This link is invalid. Reopen the original room link.')
}
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function roomCode() { return Array.from({length:5},()=>alphabet[randomInt(alphabet.length)]).join('') }

export function registerLagoon(io: Server, data: string, app:Express) {
  const channel=io.of('/lagoon')
  const folder=path.resolve(data,'lagoon')
  const storageErrors=new Set<string>()
  const rooms=new Map<string,Room>()
  const pending=new Map<string,Promise<void>>()
  let stopping=false

  const alarms=new Map<string,NodeJS.Timeout>()
  function scheduleClose(g:Room){
    const id=g.code
    clearTimeout(alarms.get(id))
    alarms.delete(id)
    if(stopping||g.paused||!g.rules.autoClose||!g.deadline||g.phase!=='collect')return
    const handle=setTimeout(()=>{
      if(alarms.get(id)!==handle)return
      alarms.delete(id)
      const task=(pending.get(id)??Promise.resolve()).then(async()=>{
        const live=rooms.get(id)
        if(!live||live.attempt!==g.attempt)return
        const draft=structuredClone(live)
        if(expire(draft,Date.now())){
          draft.revision++
          await commit(draft)
          broadcast(draft)
        }else scheduleClose(live)
      }).catch(()=>console.error('Could not persist input closure.')).finally(()=>{
        if(pending.get(id)===task)pending.delete(id)
      })
      pending.set(id,task)
    },Math.max(1,g.deadline-Date.now()))
    alarms.set(id,handle)
  }
  async function load(id:string) {
    const current=rooms.get(id)
    if (current) return current
    const {game:g}=await readRoom(folder,id)
    if(!g.paused&&!['finished','lobby'].includes(g.phase)){
      g.paused=true
      g.attempt++
      if(g.deadline!==undefined)g.frozen=Math.max(0,g.deadline-(g.savedAt??Date.now()))
      delete g.deadline
      g.locked={}
    }
    rooms.set(id,g)
    return g
  }
  async function snapshot(id:string):Promise<Room>{
    return rooms.get(id)??(await readRoom(folder,id)).game
  }
  app.get('/api/lagoon/rooms',requireHostPasscode,async(req,res,next)=>{
    try{
      const owner=getHostUser(req.headers,req.header('X-Host-Passcode'))!.id
      const list:SavedRoom[]=[]
      let unreadable=false
      await mkdir(folder,{recursive:true})
      for(const name of await readdir(folder)){
        if(!roomFile.test(name))continue
        const id=name.slice(0,5)
        try{
          const summary=await describeRoom(folder,id,owner,channel.adapter.rooms.get(id)?.size??0)
          if(summary)list.push(summary)
        }catch{
          try{
            const g=await recoverable(folder,id)
            if(g.owner===owner)list.push({code:id,title:g.title??'Untitled',damaged:true,phase:g.phase,
              at:g.savedAt??0,revision:g.revision,archived:true,connected:0,players:g.players.length,
              bytes:0,mediaBytes:0,missing:0})
          }catch{unreadable=true}
        }
      }
      if(unreadable)res.set('X-Lagoon-Storage-Warning','unreadable')
      res.set('Cache-Control','no-store').json(list.sort((a,b)=>b.at-a.at))
    }catch(error){next(error)}
  })
  app.post('/api/lagoon/rooms/:id/recover',requireHostPasscode,async(req,res)=>{
    const id=req.params.id
    if(!code.safeParse(id).success)return res.sendStatus(404)
    try{
      const owner=getHostUser(req.headers,req.header('X-Host-Passcode'))!.id
      const g=await snapshot(id)
      if(g.owner!==owner||g.code!==id||g.archived)return res.sendStatus(404)
      res.set('Cache-Control','no-store').json({key:g.hostKey})
    }catch{res.sendStatus(404)}
  })
  app.post('/api/lagoon/rooms/:id/manage',requireHostPasscode,(req,res)=>{
    const id=req.params.id
    const input=changeRoom.safeParse(req.body)
    if(!code.safeParse(id).success||!input.success){
      res.status(400).json({error:'Check the room code and game name.'})
      return
    }
    const owner=getHostUser(req.headers,req.header('X-Host-Passcode'))!.id
    const change=input.data
    // Serialize with the same room's joins, socket commands and timer checkpoints.
    const task=(pending.get(id)??Promise.resolve()).then(async()=>{
      if(change.action==='repair'){
        if(rooms.has(id)||channel.adapter.rooms.get(id)?.size){
          res.status(409).json({error:'Stop the launcher, back up your data and restart before recovery.'});return
        }
        await repairRoom(folder,id,owner,change.revision)
        res.sendStatus(204)
        return
      }
      const {game:saved}=await readRoom(folder,id)
      const live=rooms.get(id)
      if(live&&(live.hostKey!==saved.hostKey||live.revision!==saved.revision||live.owner!==saved.owner)){
        res.status(409).json({error:'Saved data changed outside this server. Restart before managing games.'});return
      }
      if(saved.owner!==owner){res.sendStatus(404);return}
      if(saved.revision!==change.revision){
        res.status(409).json({error:'The game changed. Refresh the list and try again.'});return
      }
      if(channel.adapter.rooms.get(id)?.size){
        res.status(409).json({error:'Close all room tabs and refresh before managing this game.'});return
      }
      if((change.action==='restore'&&!saved.archived)||(change.action==='archive'&&saved.archived)){
        res.status(409).json({error:'Refresh to see the current archive status.'});return
      }
      if(change.action==='delete'){
        if(!saved.archived||change.confirm!==id){
          res.status(409).json({error:'Archive the game and confirm its room code.'});return
        }
        const result=await removeArchived(folder,saved)
        rooms.delete(id)
        storageErrors.delete(id)
        clearTimeout(alarms.get(id))
        alarms.delete(id)
        res.json(result)
        return
      }
      const g=structuredClone(await load(id))
      if(change.action==='rename')g.title=change.title
      else {
        g.archived=change.action==='archive'
        if(g.archived&&!g.paused&&!['finished','lobby'].includes(g.phase)){
          g.paused=true
          g.attempt++
          if(g.deadline!==undefined)g.frozen=Math.max(0,g.deadline-Date.now())
          delete g.deadline
          g.locked={}
        }
      }
      g.revision++
      await commit(g)
      res.sendStatus(204)
    }).catch((e:NodeJS.ErrnoException)=>{
      if(e.code==='ENOENT')res.sendStatus(404)
      else res.status(409).json({error:'Could not verify or update saved files. Check the game data before retrying.'})
    }).finally(()=>{if(pending.get(id)===task)pending.delete(id)})
    pending.set(id,task)
  })
  // Random per-room filenames are read capabilities. Restrict each to the current clue.
  const clips=path.join(folder,'clips')
  app.get('/api/lagoon/media/:room/:name',async(req,res)=>{
    const {room,name}=req.params
    const local=uploadedMediaPath(clips,name)
    const game=rooms.get(room)
    if(!game||game.archived||!local)return res.sendStatus(404)
    const view=project(game,'host')
    const url='/api/lagoon/media/'+room+'/'+name
    if(![view.media,view.voice,view.solution].some(m=>m?.url===url))return res.sendStatus(404)
    res.set('Cache-Control','private, no-store')
    res.sendFile(local,{cacheControl:false})
  })
  async function commit(g: Room, initial=false) {
    try{
      await mkdir(folder,{recursive:true})
      g.savedAt=Date.now()
      await persist(folder,g,initial)
      storageErrors.delete(g.code)
    }catch(error){
      const live=rooms.get(g.code)
      if(!initial&&live){
        storageErrors.add(g.code)
        clearTimeout(alarms.get(g.code))
        alarms.delete(g.code)
        if(!live.paused){
          live.paused=true
          live.attempt++
          if(live.deadline!==undefined)live.frozen=Math.max(0,live.deadline-Date.now())
          delete live.deadline
          live.locked={}
        }
        broadcast(live)
      }
      throw Object.assign(Error('Storage unavailable.'),{code:'EIO',cause:error})
    }
    rooms.set(g.code,g)
    scheduleClose(g)
  }
  // Keep the remaining clock close to the last durable state without advancing play.
  const checkpoints=setInterval(()=>{
    for(const [id,g] of rooms){
      if(g.paused||!g.deadline||g.deadline<=(g.savedAt??0)||pending.has(id)||Date.now()-(g.savedAt??0)<900)continue
      const task=commit(structuredClone(g)).catch(()=>console.warn('Clock checkpoint failed',id))
        .finally(()=>{if(pending.get(id)===task)pending.delete(id)})
      pending.set(id,task)
    }
  },1000).unref()
  function view(g:Room,access:Access){
    const state=project(g,access.role,access.player)
    if(access.role==='host'&&storageErrors.has(g.code))state.storageError=true
    return state
  }
  function broadcast(g:Room) {
    for(const id of channel.adapter.rooms.get(g.code)??[]) {
      const peer=channel.sockets.get(id)
      const access:Access|undefined=peer?.data.access
      if (peer && access?.code===g.code) peer.emit('view',view(g,access))
    }
  }
  function presence(code:string){
    const peers=Array.from(channel.adapter.rooms.get(code)??[],id=>channel.sockets.get(id))
    const online=new Set<string>()
    let tv=false
    for(const peer of peers){
      const access:Access|undefined=peer?.data.access
      if(access?.role==='tv')tv=true
      if(access?.player)online.add(access.player)
    }
    for(const peer of peers)if(peer?.data.access?.role==='host')
      peer.emit('presence',{code,tv,online:[...online]})
  }
  channel.on('connection', socket=>{
    socket.on('disconnect',()=>{if(socket.data.access)presence(socket.data.access.code)})
    let busy=0
    socket.on('request',(raw:unknown, reply:(response:Reply)=>void)=>{
      if(typeof reply!=='function') return
      if(stopping)return reply({error:'Server stopping.'})
      const received=Date.now()
      const parsed=events.safeParse(raw)
      if(!parsed.success || (busy>0&&!(busy<4&&parsed.data.type==='command'&&['submit','draft','ended','position','progress'].includes(parsed.data.command.action)))) return reply({error:'Invalid request or action in progress.'})
      const msg=parsed.data
      const access:Access|undefined=socket.data.access
      if(msg.type==='command' && (!access || (access.role==='tv')!==['position','progress','ended'].includes(msg.command.action))) return reply({error:'Access denied.'})
      const id=msg.type==='create'?roomCode():msg.type==='command'?access!.code:msg.code
      const race=msg.type==='command'&&msg.command.action==='buzz'&&process.env.LAGOON_TIMING==='1'
      if(race)console.log('TAP',id,msg.command.attempt,received)
      busy++
      const task=(pending.get(id)??Promise.resolve()).then(async()=>{
        if(msg.type==='create') {
          const user=getHostUser(socket.handshake.headers,msg.passcode)
          if(!user) return reply({error:'Host sign-in required.'})
          const {regular,format,seconds,short}=msg
          const board=msg.boardId?await getBoard(msg.boardId):undefined
          if(msg.boardId&&(!board||!canAccessBoard(board,user.id)||board.updatedAt!==msg.version))
            throw Error('Board unavailable or changed. Reload the library.')
          const g={...createGame(id,msg.rules??{regular,format,seconds,final:false},short,board??undefined),theme:msg.theme,owner:user.id}
          const created:string[]=[]
          try{
            if(board){
              const clues=Object.values(g.boards).flat().map(t=>t.source)
              const urls=new Set(clues.flatMap(q=>[q?.mediaUrl,q?.clueAudioUrl,q?.responseMediaUrl]))
              const files=new Map<string,string>()
              for(const url of urls){
                if(!url)continue
                if(!url.startsWith('/media/'))throw Error('Live playback requires an uploaded file. Replace external links before hosting.')
                const name=url.slice(7)
                const local=uploadedMediaPath(path.join(data,'media'),name)
                if(!local||!await canReadUploadedMedia(name,user.id)||!await lstat(local).then(s=>s.isFile(),()=>false))
                  throw Error('A media file is missing or inaccessible. Check this board in the editor.')
                files.set(url,local)
              }
              if(files.size)await mkdir(clips,{recursive:true})
              const pinned=new Map<string,string>()
              for(const [url,local] of files){
                const name=randomUUID()+path.extname(local)
                await copyFile(local,path.join(clips,name),constants.COPYFILE_FICLONE|constants.COPYFILE_EXCL)
                created.push(path.join(clips,name))
                pinned.set(url,'/api/lagoon/media/'+id+'/'+name)
              }
              for(const q of clues)if(q)for(const field of ['mediaUrl','responseMediaUrl','clueAudioUrl'] as const){
                const url=q[field]
                if(url)q[field]=pinned.get(url)
              }
            }
            await commit(g,true)
          }catch(error){
            for(const filename of created)await unlink(filename).catch(()=>console.warn('Could not remove unused clip.'))
            throw error
          }
          return reply({code:id,key:g.hostKey})
        }
        let current=await load(id)
        if(current.archived)return reply({error:'This game is archived.'})
        if(current.phase==='collect'&&current.rules.autoClose&&current.deadline&&received>=current.deadline){
          const closed=structuredClone(current)
          if(expire(closed,received)){
            closed.revision++
            await commit(closed)
            broadcast(closed)
            current=closed
          }
        }
        if(msg.type==='command') {
          const actor=access!.player??access!.role
          if(msg.command.action==='buzz'&&(msg.command.attempt!==current.attempt||
            (current.locked?.[actor]??0)>received||current.excluded.includes(actor)))return reply({})
          if(actor==='tv'&&(current.paused||msg.command.attempt!==current.attempt||msg.command.playback!==current.playback))return reply({})
          const draft=structuredClone(current)
          if(act(draft,actor,msg.command,received)){
            if(race&&draft.winner)console.log('WIN',id,msg.command.attempt,received,Date.now())
            draft.revision++
            await commit(draft)
            if(!['position','progress','draft'].includes(msg.command.action))broadcast(draft)
          }
          return reply({})
        }
        const g=structuredClone(current)
        const secret=msg.type==='join'?join(g,msg.name):msg.key
        const next=identify(g,secret)
        if(msg.type==='join'){
          g.revision++
          await commit(g)
        }
        if(access){await socket.leave(access.code);presence(access.code)}
        socket.data.access=next
        await socket.join(id)
        reply({key:secret})
        if(msg.type==='join') broadcast(g)
        else socket.emit('view',view(g,next))
        presence(id)
      }).catch((e:NodeJS.ErrnoException)=>{
        if(e.code && e.code!=='ENOENT') console.error('Lagoon storage error',e.code)
        reply({error:e.code==='ENOENT'?'Room not found.':e.code?'Storage unavailable. Retry the action.':e.message})
      }).finally(()=>{
        busy--
        if(pending.get(id)===task) pending.delete(id)
      })
      pending.set(id,task)
    })
  })
  return async function drainRooms(){
    stopping=true
    clearInterval(checkpoints)
    for(const timer of alarms.values())clearTimeout(timer)
    alarms.clear()
    // Each queue tail includes every earlier write to that room.
    while(pending.size)await Promise.allSettled([...pending.values()])
    if(storageErrors.size)throw Error('Storage error. Check the drive and last saved state before playing again.')
  }
}
