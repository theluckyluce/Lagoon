import type { Game, Question } from './game.js'
import type { Choice, Command, Entry, Mechanic, Player, ResultRow, Role, RoundInput } from '../shared/lagoon.js'
import { kinds } from '../shared/author.js'

type RecordRow=ResultRow & {draft?:Entry;locked?:Entry;max:number}
export type Collection={
  mode:Mechanic; rows:RecordRow[]; choices?:Choice[]; solution?:string[]; exposed?:string
}
const owner=(p:Player)=>p.team??p.id
const eligible=(p:Player)=>!p.team||p.captain
function requireStage(value:unknown,message='That action is no longer available.'):asserts value{
  if(!value)throw Error(message)
}
export function mechanic(g:Game,q:Question):Mechanic|undefined{
  if(q.final)return 'final'
  if(q.source?.kind&&q.source.kind!=='buzzer')return q.source.kind
  if(g.rules.wager&&q.source?.isDailyDouble)return 'hidden'
}
export function label(g:Game,q:Question){
  const mode=mechanic(g,q)
  return mode==='hidden'?'Hidden wager':mode==='final'?'Final wager':kinds[mode??'buzzer']
}
function setTimer(g:Game,seconds:number|undefined,now:number){
  delete g.deadline
  if(seconds)g.deadline=now+seconds*1000
}
export function begin(g:Game,q:Question,board:Question[],mode:Mechanic,selected:string|undefined,now:number){
  const high=board.reduce((n,t)=>Math.max(n,t.value),0)
  const rows=g.players.filter(eligible).filter(p=>mode!=='hidden'||owner(p)===selected).map(p=>({
    id:owner(p),name:p.team??p.name,max:Math.max(p.score,mode==='hidden'?high:0)
  }))
  requireStage(rows.length,'Choose a contestant first.')
  const f:Collection=g.collection={mode,rows}
  if(mode==='ranking'){
    const items=q.source!.items!.map(label=>({id:crypto.randomUUID(),label}))
    f.solution=items.map(item=>item.id)
    for(let i=items.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1))
      ;[items[i],items[j]]=[items[j],items[i]]
    }

    f.choices=items
  }
  if(mode==='hidden'||mode==='final'){
    g.phase='stakes'
    for(const row of f.rows)if(!row.max)row.locked='0'
  }else collect(g,now)
}
export function collect(g:Game,now:number){
  const f=g.collection!
  g.playback=0
  g.phase=f.mode==='hidden'?'verbal':'collect'
  const r=g.rules
  setTimer(g,f.mode==='hidden'?(r.teams?r.teamSeconds:r.seconds):
    f.mode==='guess'?r.guessSeconds:f.mode==='ranking'?r.rankingSeconds:r.writtenSeconds,now)
}
export function inputAllowed(g:Game,now:number){
  return (g.phase==='collect'||g.phase==='stakes')&&!(g.rules.autoClose&&g.deadline&&now>=g.deadline)
}
const decimal=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d{1,3})?$/i
// Convert decimals to integers on one shared scale so equidistant guesses tie exactly.
function distances(target:string,values:string[]){
  const parts=[target,...values].map(raw=>{
    const [digits,exp]=raw.trim().toLowerCase().split('e')
    return {n:BigInt(digits.replace('.','')),scale:(digits.split('.')[1]?.length??0)-Number(exp??0)}
  })
  const scale=Math.max(...parts.map(p=>p.scale))
  const [base,...all]=parts.map(p=>p.n*10n**BigInt(scale-p.scale))
  return all.map(n=>n<base?base-n:n-base)
}
export function submit(g:Game,actor:string,cmd:Command,now:number){
  requireStage(inputAllowed(g,now),'Input is closed.')
  const p=g.players.find(m=>m.id===actor)
  requireStage(p&&eligible(p),'Only the captain can submit.')
  const f=g.collection!
  const row=f.rows.find(r=>r.id===owner(p))
  requireStage(row&&row.locked===undefined,'Already locked or ineligible.')
  const value=cmd.entry
  requireStage(value!==undefined)
  if(f.mode==='ranking'){
    requireStage(Array.isArray(value)&&value.length===f.choices!.length&&
      new Set(value).size===value.length&&value.every(id=>f.choices!.some(i=>i.id===id)),'Use each item exactly once.')
  }else{
    requireStage(typeof value==='string'&&value.length<=500)
    if(cmd.action==='submit'){
      requireStage(value.trim(),'Enter a response.')
      if(g.phase==='stakes')requireStage(/^\d+$/.test(value.trim())&&Number(value)<=row.max,'Enter a whole stake from 0 to '+row.max+'.')
      else if(f.mode==='guess')requireStage(decimal.test(value.trim())&&Number.isFinite(Number(value)),'Enter a finite number.')
    }
  }
  if(cmd.action==='draft')row.draft=value
  else {row.locked=value;delete row.draft}
}
export function closeCollection(g:Game,q:Question){
  const f=g.collection!
  requireStage(g.phase==='stakes'||g.phase==='collect')
  delete g.deadline
  if(g.phase==='stakes'){
    if(f.mode==='hidden')requireStage(f.rows[0].locked!==undefined,'Wait for the selected stake.')
    for(const row of f.rows){
      row.stake=Number(row.locked??0)
      delete row.draft;delete row.locked
    }
    g.phase='ready'
    return
  }
  g.phase='review'
  const submitted=f.rows.filter(r=>r.locked!==undefined)
  const diffs=f.mode==='guess'?distances(q.source!.response,submitted.map(r=>String(r.locked))):[]
  const closest=diffs.reduce((a,b)=>a<b?a:b,diffs[0])
  for(const [i,row] of submitted.entries()){
    const entry=row.locked!
    row.text=Array.isArray(entry)?entry.map(id=>f.choices!.find(t=>t.id===id)!.label).join(' → '):entry.trim()
    row.correct=f.mode==='guess'?diffs[i]===closest:f.mode==='ranking'?
      Array.isArray(entry)&&entry.every((id,k)=>id===f.solution![k]):
      q.answer.split('\n').some(s=>s.trim().toLowerCase()===row.text!.toLowerCase())
  }
  for(const row of f.rows)delete row.draft
}
function award(g:Game,row:RecordRow,change:number){
  requireStage(!row.scored)
  const group=g.players.filter(p=>owner(p)===row.id)
  const old=group[0].score
  const next=Math.max(g.rules.negative===false?0:-Infinity,old+change)
  requireStage(Number.isSafeInteger(next),'Score exceeds the supported range.')
  group.forEach(p=>p.score=next)
  row.delta=next-old
  row.scored=true
}
export function review(g:Game,q:Question,cmd:Command){
  const f=g.collection
  requireStage(f&&(g.phase==='review'||g.phase==='verbal'))
  const row=f.rows.find(r=>r.id===cmd.tile)
  if(cmd.action==='flip'){
    requireStage(f.mode!=='final'&&row?.locked!==undefined)
    row.correct=!row.correct
    return
  }
  if(cmd.action==='expose'){
    requireStage(f.mode==='final'&&row&&!row.scored&&!f.exposed)
    f.exposed=row.id
    return
  }
  if(cmd.action==='score'){
    requireStage(g.phase==='review'&&f.mode!=='final')
    for(const r of f.rows)award(g,r,r.correct?q.value:0)
    g.last=f.rows.filter(r=>r.correct).length+' of '+f.rows.length+' correct'
  }else{
    requireStage(cmd.action==='judgeYes'||cmd.action==='judgeNo')
    const r=f.mode==='hidden'?f.rows[0]:f.rows.find(r=>r.id===f.exposed)
    requireStage(r&&(f.mode==='hidden'||f.mode==='final'))
    r.correct=cmd.action==='judgeYes'
    requireStage(!r.correct||f.mode==='hidden'||r.locked!==undefined)
    award(g,r,(r.correct?1:-1)*r.stake!)
    g.last=r.name+' '+(r.delta!<0?'−$':'+$')+Math.abs(r.delta!)
    delete f.exposed
    if(f.rows.some(r=>!r.scored))return
  }
  delete g.deadline
  g.phase='resolved'
  g.played.push(q.id)
}
function publicRow({id,name,text,correct,stake,scored,delta}:RecordRow):ResultRow{
  return {id,name,text,correct,stake,scored,delta}
}
export function projectInput(g:Game,q:Question,role:Role,player?:string):RoundInput|undefined{
  const f=g.collection
  if(!f)return
  const p=g.players.find(m=>m.id===player)
  const row=p&&f.rows.find(r=>r.id===owner(p))
  const exposed=f.rows.find(r=>r.id===f.exposed)
  const input:RoundInput={mode:f.mode,count:f.rows.filter(r=>r.locked!==undefined).length,total:f.rows.length,
    selected:f.mode==='hidden'?f.rows[0].name:undefined,autoClose:g.rules.autoClose,unit:f.mode==='guess'?q.source?.unit:undefined}
  if(role==='host'&&['review','ready','verbal','resolved'].includes(g.phase))input.rows=f.rows.map(publicRow)
  if(role==='phone'&&row&&p&&(g.phase==='collect'||g.phase==='stakes')){
    const allowed=!!eligible(p)
    input.mine={allowed,locked:row.locked!==undefined,value:allowed?row.locked??row.draft:undefined,
      choices:allowed?f.choices:undefined,max:allowed&&g.phase==='stakes'?row.max:undefined}
  }
  if(exposed)input.publicRow={id:exposed.id,name:exposed.name,text:exposed.text,stake:exposed.stake}
  if(f.mode==='final'||g.revealed)input.results=f.rows.filter(r=>r.scored).map(publicRow)
  return input
}
