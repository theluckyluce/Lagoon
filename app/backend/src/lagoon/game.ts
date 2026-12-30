import { sampleRounds } from './samples.js'
import {begin,collect,closeCollection,label,mechanic,projectInput,review,submit,type Collection} from './collection.js'
import { boardError, ordered } from '../shared/author.js'
import type { Board, Question as Source } from '../shared/types.js'
import { classic, schedule, type View, type Player, type Phase, type Rules, type Tile, type Role, type Command, type Position, type HistoryItem } from '../shared/lagoon.js'

export type Question = Tile & { final?:boolean; prompt: string; answer: string; source?:Source }
type Turn = {
  lastCorrect?:string; nextTurn?:string
  collection?:Collection; announced?:boolean
  fallback?:Position; position?:Position; playback?:number; opened?:number; reaction?:number; locked?:Record<string,number>
  revealed?:boolean; correction?:string
  phase: Phase; active?: string; winner?: string; excluded: string[]; deadline?: number
  last?: string; players: Player[]; played: string[]
}
export type Game = Turn & {
  theme?:View['theme']
  paused?:boolean; frozen?:number; savedAt?:number; history?:HistoryItem[]
  changes?:{at:number;player:string;delta:number}[]
  title?:string; practiced?:string[]; finalClue?:Board['finalJeopardy']
  code: string; hostKey: string; tvKey: string; keys: Record<string,string>
  rules: Rules; boards: Record<string, Question[]>; cursor: number
  revision: number; attempt: number; receipts: string[]; undo?: Turn; judgedAt?: number
}

export function createGame(code: string, options: Rules, short: boolean, source?:Board): Game {
  const rules={...classic,...options}
  const boards: Game['boards'] = {}
  if(source){
    for(const slot of schedule({...rules,final:false})){
      const r=source.rounds.find(r=>r.role===slot.id)
      if(!r)throw Error('Missing '+slot.id.toUpperCase()+' round. Open the board editor first.')
      const error=boardError({name:source.name,rounds:[r]},true)
      if(error)throw Error(error)
      const questions=slot.format==='sequence'?ordered(r):r.categories.flatMap(c=>c.questions)
      boards[slot.id]=questions.map(q=>({
        category:r.categories.find(c=>c.questions.includes(q))!.name,id:q.id,value:q.value,
        prompt:q.clue,answer:q.kind==='ranking'?q.items!.join(' → '):[q.response,q.kind==='guess'?q.unit:undefined].filter(Boolean).join(' '),
        source:structuredClone(q)
      }))
    }
  }else for (const [i,id] of ['a','b','custom'].entries()) {
    const rows = short ? [2] : [0,1,2,3,4]
    boards[id] = rows.flatMap(row =>
      Object.entries(sampleRounds).slice(0, short ? 1 : 5).map(([category, pairs],column) => {
        const [prompt, answer] = pairs[i*5+row]
        return {id:id+row+column, category, value:100*(i+1)*(row+1), prompt, answer}
      }))
  }
  if(rules.final){
    const final=source?.finalJeopardy
    if(!final?.category.trim()||!final.clue.trim()||!final.response.trim())throw Error('Configure the final wager clue before hosting.')
    boards.final=[{id:'final',value:0,final:true,category:final.category,prompt:final.clue,answer:final.response,
      source:structuredClone({...final,id:'final',value:0})}]
  }
  return { code, rules, boards, title:source?.name??'Friday Night', finalClue:structuredClone(source?.finalJeopardy), hostKey:crypto.randomUUID(), tvKey:crypto.randomUUID(), keys:{},
    phase:'lobby', players:[], excluded:[], played:[], cursor:0, revision:0, attempt:0, receipts:[] }
}
export function join(g: Game, name: string) {
  if(g.paused)throw Error('Room paused. Wait for the host to resume.')
  const {slot,left,clue}=current(g)
  if(slot.id==='final')throw Error('The final round has started.')
  if(slot.id==='custom'&&(!left.length||(left.length===1&&clue&&left[0]===clue&&g.phase!=='preview')))
    throw Error('Registration closed for the last clue.')
  if ((g.phase !== 'lobby' && (!g.rules.late||g.phase==='finished')) || g.players.length >= 10) throw Error('This lobby is closed or full.')
  if (g.players.some(p=>p.name.toLowerCase()===name.toLowerCase())) throw Error('Choose a different name.')
  const id = crypto.randomUUID()
  g.keys[id] = crypto.randomUUID()
  const p:Player={id,name,score:0}
  if(g.rules.teams){
    const count=g.players.filter(p=>p.team==='Reef').length
    const reef=count*2===g.players.length&&g.rules.shuffle?Math.random()<0.5:count*2<=g.players.length
    p.team=reef?'Reef':'Coral'
    const mate=g.players.find(m=>m.team===p.team)
    p.captain=!mate
    p.score=mate?.score??0
    if(g.rules.teamBlock&&g.players.some(m=>m.team===p.team&&g.excluded.includes(m.id)))g.excluded.push(id)
  }
  g.players.push(p)
  if(g.undo){
    const prior=g.undo.players.find(m=>m.team&&m.team===p.team)
    if(prior&&g.rules.teamBlock&&g.undo.excluded.includes(prior.id))g.undo.excluded.push(id)
    g.undo.players.push({...p,score:prior?.score??0})
  }
  return g.keys[id]
}
function current(g: Game) {
  const slots = schedule({...g.rules,final:!!g.boards.final})
  const slot = slots[g.cursor]
  const board = g.boards[slot.id]
  const clue = board.find(c=>c.id===g.active)
  const left = board.filter(c=>!g.played.includes(c.id))
  return {slot,board,clue,left,rounds:slots.length}
}
function tile({id,category,value}: Question): Tile { return {id,category,value} }
// Teams choose as a single contestant in the order they first joined.
const owner = (p: Player) => p.team ?? p.id
function contestants(g:Game) {
  return g.players.filter((p,i,list)=>list.findIndex(other=>owner(other)===owner(p))===i)
}
function selector(g:Game) {
  const roster=contestants(g)
  switch(g.rules.picker){
    case 'Last correct': return roster.find(p=>owner(p)===g.lastCorrect)
    case 'Lowest score': return roster.sort((a,b)=>a.score-b.score)[0]
    case 'Take turns': return roster.find(p=>owner(p)===g.nextTurn)??roster[0]
  }
}
function finishChoice(g:Game) {
  if(g.rules.picker==='Take turns'){
    const roster=contestants(g)
    const index=roster.findIndex(p=>owner(p)===g.nextTurn)
    g.nextTurn=owner(roster[(Math.max(0,index)+1)%roster.length])
  }
  if(g.collection){
    const correct=contestants(g).find(p=>g.collection!.rows.some(r=>r.id===owner(p)&&r.correct&&r.scored))
    if(correct)g.lastCorrect=owner(correct)
  }
}
export function project(g: Game, role: Role, player?: string, now=Date.now()): View {
  const {slot,board,clue,left,rounds} = current(g)
  const host = role==='host'
  const source=clue?.source
  const showing=['reading','open','collect','verbal'].includes(g.phase)
  const solved=g.phase==='resolved'&&!!g.revealed
  const media=host||(role==='tv'&&showing)
  const solution=host||(role==='tv'&&solved)
  const waiting=g.phase==='board'||g.phase==='preview'
  const chooser=waiting&&slot.format==='board'?selector(g):undefined
  const next=role==='tv'&&waiting&&slot.format==='sequence'?left[0]:undefined
  const visible = host || g.phase!=='preview'
  return {
    selector:waiting&&slot.format==='board'?(chooser?.team??chooser?.name??'Host'):undefined,
    upcoming:next?{category:next.category,value:next.value}:undefined,
    effects:role==='tv'&&g.rules.sound?{volume:g.rules.volume??50}:undefined,
    paused:g.paused,frozen:g.frozen,history:host?g.history:undefined,
    disclosed:g.announced&&clue?label(g,clue):undefined,
    input:clue?projectInput(g,clue,role,player):undefined,
    ...(media&&source?.mediaUrl?{media:{type:source.mediaType??'image',url:source.mediaUrl}}:{}),
    ...(media&&source?.clueAudioUrl?{voice:{type:'audio',url:source.clueAudioUrl}}:{}),
    ...(solution&&source?.responseMediaUrl?{solution:{type:source.responseMediaType??'image',url:source.responseMediaUrl}}:{}),
    ...(role!=='phone'&&visible?{playback:g.playback,position:g.position,afterRecording:!!(source?.clueAudioUrl&&source.openBuzzersAfterAudio&&!g.rules.manualOpen),revealed:solved}:{}),
    ...(host?{correction:g.correction}:{}),
    ...(player?{lockedUntil:g.locked?.[player],early:!!g.rules.lockout}:{}),
    reaction:g.rules.reactions&&g.winner?g.reaction:undefined,
    title:g.title,teams:g.rules.teams,scoreboard:g.rules.scoreboard,
    practice:g.phase==='lobby'&&g.rules.practice,practiced:g.phase==='lobby'?g.practiced:undefined,
    code:g.code, theme:g.theme??'Lagoon', revision:g.revision, attempt:g.attempt, players:g.players, player,
    phase:visible ? g.phase : 'board', slot, rounds, now, remaining:left.length,
    board: role==='phone' || (!host && slot.format!=='board') ? [] : board.map(tile),
    active:visible && clue ? tile(clue) : undefined, played:g.played,
    winner:g.winner, excluded:g.excluded, deadline:g.deadline, last:g.last,
    ...(host ? {settings:g.rules,kind:clue?label(g,clue):undefined,canUndo:!!g.undo,tvKey:g.tvKey,prompt:clue?.prompt,answer:clue?.answer} : {}),
    ...(role==='tv' && showing ? {prompt:clue?.prompt} : {}),
    ...(role==='tv' && solved ? {answer:clue?.answer} : {})
  }
}
function check(ok: unknown): asserts ok {
  if (!ok) throw Error('That action is no longer available.')
}
function checkpoint(g: Game): Turn {
  const {collection,announced,phase,active,winner,excluded,deadline,last,players,played,position,playback,opened,reaction,locked,revealed,correction} = g
  return structuredClone({fallback:g.fallback,lastCorrect:g.lastCorrect,collection,announced,phase,active,winner,excluded,deadline,last,players,played,position,playback,opened,reaction,locked,revealed,correction})
}
function clear(g: Game) {
  g.phase='board'
  delete g.collection
  delete g.fallback
  delete g.announced
  delete g.position
  delete g.playback
  delete g.reaction
  delete g.opened
  delete g.locked
  delete g.revealed
  delete g.correction
  g.excluded=[]
  delete g.winner
  delete g.active
  delete g.last
  delete g.deadline
  delete g.undo
}

export function expire(g:Game,now:number){
  if(g.paused||g.phase!=='collect'||!g.rules.autoClose||!g.deadline||now<g.deadline)return false
  closeCollection(g,current(g).clue!)
  g.attempt++
  return true
}

// Called on an isolated draft. Every change of stage invalidates old button presses.
export function act(g: Game, actor: string, cmd: Command, now=Date.now()): boolean {
  const receipt = actor+':'+cmd.id
  if (g.receipts.includes(receipt)) return false
  check(cmd.attempt===g.attempt)
  if(g.paused){
    check(actor==='host'&&cmd.action==='resume')
    delete g.paused
    if(g.frozen!==undefined)g.deadline=now+g.frozen
    delete g.frozen
    g.attempt++
    g.receipts=[...g.receipts.slice(-127),receipt]
    expire(g,now)
    return true
  }
  const {board,clue,left,slot,rounds} = current(g)
  const prior=new Map(g.players.map(p=>[p.team??p.id,p.score]))
  const {phase}=g
  if(cmd.action==='submit'||cmd.action==='draft'){
    submit(g,actor,cmd,now)
    g.receipts=[...g.receipts.slice(-127),receipt]
    return true
  }
  if(cmd.action==='practice'){
    check(phase==='lobby'&&g.rules.practice&&g.players.some(p=>p.id===actor))
    g.practiced??=[]
    if(g.practiced.includes(actor))return false
    g.practiced.push(actor)
    return true
  }
  if(actor==='tv'){
    check(cmd.playback===(g.playback??0)&&clue?.source)
    if(cmd.action==='progress'){
      check(['open','reading','collect','verbal'].includes(phase)&&cmd.position)
      g.position=cmd.position
      return true
    }
    if(cmd.action==='position'){
      check(phase==='answering'&&cmd.position)
      if(g.position)return false
      delete g.fallback
      g.position=cmd.position
      return true
    }
    check(cmd.action==='ended'&&phase==='reading'&&clue.source.clueAudioUrl&&
      clue.source.openBuzzersAfterAudio&&!g.rules.manualOpen)
    g.phase='open'
  }else if (cmd.action==='buzz'||cmd.action==='early') {
    if(cmd.action==='early'){
      check(phase==='reading')
      check(g.rules.lockout&&g.players.some(p=>p.id===actor))
      g.locked??={}
      if((g.locked[actor]??0)>now)return false
      g.locked[actor]=now+g.rules.lockout
      return true
    }
    check((g.locked?.[actor]??0)<=now)
    check(phase==='open' && g.players.some(p=>p.id===actor) && !g.excluded.includes(actor))
    g.reaction=Math.max(0,now-(g.opened??now))
    g.fallback=g.position
    delete g.position
    g.winner=actor
    g.phase='answering'
    const seconds=g.rules.teams?g.rules.teamSeconds:g.rules.seconds
    if(seconds)g.deadline=now+seconds*1000
  } else {
    check(actor==='host')
    switch(cmd.action) {
      case 'announce':
        check(phase==='preview'&&clue)
        g.announced=true
        break
      case 'close':
        check(clue)
        closeCollection(g,clue)
        break
      case 'score':
      case 'judgeYes':
      case 'judgeNo':
      case 'flip':
      case 'expose':
        check(clue)
        if(cmd.action!=='flip'&&cmd.action!=='expose'){
          g.undo=checkpoint(g)
          g.judgedAt=now
        }
        review(g,clue,cmd)
        break
      case 'correctScore': {
        check(g.rules.adjustments&&['board','resolved','finished'].includes(phase))
        const player=g.players.find(p=>p.id===cmd.tile)
        check(player&&cmd.amount&&Number.isSafeInteger(cmd.amount)&&Math.abs(cmd.amount)<=1000000)
        const total=Math.max(g.rules.negative===false?0:-Infinity,player.score+cmd.amount)
        const delta=total-player.score
        check(delta&&Number.isSafeInteger(total))
        for(const m of g.players)if(m===player||(player.team&&m.team===player.team))m.score=total
        g.changes??=[]
        g.changes.push({at:now,player:player.id,delta})
        g.correction=(player.team??player.name)+' '+(delta>0?'+':'')+delta
        delete g.undo
        break
      }
      case 'showAnswer':
        check(phase==='resolved'&&!g.revealed)
        g.revealed=true
        break
      case 'replay':
        check(['reading','open','collect','verbal'].includes(phase)&&(clue?.source?.clueAudioUrl||clue?.source?.mediaUrl))
        g.playback=(g.playback??0)+1
        delete g.position
        g.receipts=[...g.receipts.slice(-127),receipt]
        return true
      case 'assign':
      case 'captain':
      case 'shuffle': {
        check(g.rules.teams&&(phase==='lobby'||(cmd.action==='captain'&&['stakes','collect','ready'].includes(phase))))
        if(phase!=='lobby'){
          const chosen=g.players.find(p=>p.id===cmd.tile)
          check(chosen)
          g.players.filter(p=>p.team===chosen.team).forEach(p=>p.captain=p===chosen)
          g.receipts=[...g.receipts.slice(-127),receipt]
          return true
        }
        if(cmd.action==='shuffle'){
          const members=g.players.slice()
          for(let i=members.length-1;i>0;i--){
            const j=Math.floor(Math.random()*(i+1))
            ;[members[i],members[j]]=[members[j],members[i]]
          }
          members.forEach((p,i)=>{p.team=i%2?'Coral':'Reef';p.captain=i<2})
        }else{
          const p=g.players.find(p=>p.id===cmd.tile)
          check(p)
          if(cmd.action==='assign'){
            p.team=p.team==='Reef'?'Coral':'Reef'
            p.captain=false
          }else g.players.filter(m=>m.team===p.team).forEach(m=>m.captain=m===p)
          for(const team of ['Reef','Coral']){
            const members=g.players.filter(m=>m.team===team)
            if(members.length&&!members.some(m=>m.captain))members[0].captain=true
          }
        }
        break
      }
      case 'start':
        check(phase==='lobby' && g.players.length)
        if(g.rules.teams&&new Set(g.players.map(p=>p.team)).size<2)throw Error('Assign players to both teams.')
        delete g.practiced
        clear(g)
        break
      case 'pick':
        check(phase==='board' && left.some(q=>q.id===cmd.tile))
        check(slot.format!=='sequence' || left[0].id===cmd.tile)
        g.active=cmd.tile
        g.phase='preview'
        break
      case 'cancel':
        check((phase==='preview'||phase==='stakes')&&slot.id!=='final')
        clear(g)
        break
      case 'reveal': {
        check(clue&&(phase==='preview'||phase==='ready'))
        if(phase==='ready'){collect(g,now);break}
        const mode=mechanic(g,clue)
        if(mode){begin(g,clue,board,mode,cmd.tile,now);break}
        g.playback=0
        g.phase=g.rules.manualOpen||(clue?.source?.openBuzzersAfterAudio&&clue.source.clueAudioUrl)?'reading':'open'
        break
      }
      case 'open':
        check(phase==='reading')
        g.phase='open'
        break
      case 'pass':
        check(phase==='open' && clue)
        g.undo=checkpoint(g)
        g.phase='resolved'
        g.last='No answer'
        g.played.push(clue.id)
        break
      case 'right':
      case 'wrong': {
        const p=g.players.find(p=>p.id===g.winner)
        check(phase==='answering' && p && clue)
        g.undo=checkpoint(g)
        const correct=cmd.action==='right'
        if(correct)g.lastCorrect=owner(p)
        const penalty=g.rules.penalty==='none'?0:g.rules.penalty==='half'?Math.round(clue.value/2):clue.value
        const score=Math.max(g.rules.negative===false?0:-Infinity,p.score+(correct?clue.value:-penalty))
        const delta=score-p.score
        g.last=(p.team??p.name)+(delta===0?' · No change':(correct?' +$':' −$')+Math.abs(delta))
        const members=g.players.filter(m=>m===p||(p.team&&m.team===p.team))
        members.forEach(m=>m.score=score)
        delete g.deadline
        delete g.winner
        if(!correct&&g.rules.repeat)g.excluded=[]
        if (!correct)g.excluded.push(...(g.rules.teamBlock?members:[p]).map(m=>m.id))
        if (!correct && g.rules.retry!==false && g.excluded.length<g.players.length) {
          g.position??=g.fallback
          delete g.fallback
          g.phase='open'
        }
        else { g.phase='resolved'; g.played.push(clue.id) }
        break
      }
      case 'undo': {
        const old=g.undo
        check(old)
        const remaining=old.deadline===undefined ? undefined : Math.max(0,old.deadline-(g.judgedAt??now))
        delete g.winner
        delete g.deadline
        delete g.last
        delete g.revealed
        delete g.collection
        delete g.position
        delete g.reaction
        delete g.fallback
        delete g.lastCorrect
        Object.assign(g,old)
        if (remaining!==undefined) g.deadline=now+remaining
        delete g.undo
        break
      }
      case 'continue':
        check(phase==='resolved' && left.length)
        if(slot.format==='board')finishChoice(g)
        clear(g)
        break
      case 'advance':
        check((phase==='resolved'||phase==='standings') && !left.length)
        if(phase==='resolved'&&slot.format==='board')finishChoice(g)
        clear(g)
        if(phase==='resolved'&&g.rules.standings&&g.cursor+1<rounds){
          g.phase='standings'
          break
        }
        if (g.cursor+1===rounds) g.phase='finished'
        else {
          g.cursor++
          if(current(g).slot.id==='final'){
            g.active='final'
            g.phase='preview'
          }
        }
        break
      default: throw Error('Unknown action')
    }
  }
  for(const p of g.players){
    const id=p.team??p.id
    const before=prior.get(id)
    if(before===undefined||p.score===before)continue
    prior.delete(id)
    g.history??=[]
    g.history.push({at:now,round:slot.id,clue:clue?.category??'Adjustment',name:p.team??p.name,delta:p.score-before,score:p.score,action:cmd.action})
  }
  if(g.phase==='open'&&phase!=='open')g.opened=now
  if(g.phase==='resolved'&&phase!=='resolved')g.revealed=!!g.rules.autoReveal
  if (cmd.action==='right'||cmd.action==='wrong'||cmd.action==='pass') g.judgedAt=now
  g.attempt++
  g.receipts.push(receipt)
  g.receipts=g.receipts.slice(-128)
  return true
}
