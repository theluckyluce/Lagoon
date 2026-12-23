import { useState } from 'react'
import type { Board, EditableBoard, Round, Question } from '@shared/types'
import { boardError, kinds, roles, ordered } from '@shared/author'
import MediaEditor from '../components/shared/MediaEditor'

type Role=keyof typeof roles
const id=()=>crypto.randomUUID?.()??crypto.getRandomValues(new Uint32Array(4)).join('-')
const blank=(value:number):Question=>({id:id(),value,clue:'',response:''})
function newRound(role:Role):Round{
  const value=role==='b'?200:100
  return {role,id:id(),name:roles[role],pointValues:[value],categories:[{id:id(),name:'Category 1',questions:[blank(value)]}]}
}
export type Draft=Pick<Board,'name'|'rounds'|'finalJeopardy'>
export function draft(source?:EditableBoard):Draft{
  const rounds=structuredClone(source?.rounds??[])
  if(rounds.length>3)throw Error('Use the original editor for boards with more than three rounds.')
  rounds.forEach((r,i)=>{
    r.role??=(['a','b','custom'] as const)[i]
    if(!r.pointValues.length)r.pointValues=r.categories[0]?.questions.map(q=>q.value)??[]
    if(!r.pointValues.length)r.pointValues=[100]
    if(!r.categories.length)r.categories.push({id:id(),name:'Category 1',questions:[]})
    for(const c of r.categories){
      if(c.questions.length>r.pointValues.length)throw Error('Use the original editor to align the rows before importing.')
      while(c.questions.length<r.pointValues.length)c.questions.push(blank(r.pointValues[c.questions.length]))
    }
  })
  if(new Set(rounds.map(r=>r.role)).size!==rounds.length)throw Error('Resolve duplicate rounds in the original editor.')
  return {name:source?.name??'',rounds:(Object.keys(roles) as Role[]).map(role=>rounds.find(r=>r.role===role)??newRound(role)),finalJeopardy:source?.finalJeopardy}
}
export default function Editor({source,save,close,busy}:{source?:EditableBoard;save:(data:Draft)=>void;close:()=>void;busy:boolean}){
  const [data,set]=useState(()=>draft(source))
  const [ri,round]=useState(0)
  const [x,col]=useState(0)
  const [y,row]=useState(0)
  const [uploads,count]=useState(0)
  const [dirty,touch]=useState(false)
  const r=data.rounds[ri], c=r.categories[x], q=c.questions[y]
  const order=ordered(r), pos=order.findIndex(t=>t.id===q.id)
  const issue=boardError(data)
  const locked=busy||uploads>0
  function edit(fn:(r:Round,q:Question,d:Draft)=>void){
    touch(true)
    set(old=>{
      const next=structuredClone(old), current=next.rounds[ri]
      fn(current,current.categories[x].questions[y],next)
      if(current.sequence)current.sequence=ordered(current).map(t=>t.id)
      return next
    })
  }
  function patch(fields:Partial<Question>){edit((_,item)=>Object.assign(item,fields))}
  function move(delta:number){
    const ids=order.map(t=>t.id)
    ids.splice(pos,1);ids.splice(pos+delta,0,q.id)
    edit(r=>r.sequence=ids)
  }
  const upload=(on:boolean)=>count(n=>n+(on?1:-1))
  const media={disabled:locked,onUploadingChange:upload}
  return <>
    <div className="lg-line"><h1>{source?.isOwner?'Edit board':source?'Copy shared board':'New board'}</h1>
      <button disabled={locked} onClick={()=>{if(!dirty||confirm('Discard unsaved changes?'))close()}}>Back to library</button></div>
    <div className="lg-split"><section className="lg-panel">
      <input className="lg-wide" aria-label="Board name" placeholder="Board name" value={data.name} onChange={e=>edit((_,__,d)=>d.name=e.target.value)}/>
      <div className="lg-tools">{data.rounds.map((t,i)=><button key={i} disabled={locked} aria-pressed={ri===i} onClick={()=>{round(i);col(0);row(0)}}>{roles[t.role!]}</button>)}</div>
      <div className="lg-scroll"><div className="lg-grid">{r.categories.map((cat,i)=><div key={cat.id}>
        <input aria-label={'Category '+(i+1)} value={cat.name} onChange={e=>edit(r=>r.categories[i].name=e.target.value)}/>
        {cat.questions.map((t,j)=><button disabled={locked} className={t===q?'chosen':''} key={t.id} onClick={()=>{col(i);row(j)}}>
          ${t.value}<span>{!t.clue?'Empty':ri===2?kinds[t.kind??'buzzer']:'Ready'}</span></button>)}
      </div>)}</div></div>
      <div className="lg-tools">
        <button disabled={locked||r.categories.length>=6} onClick={()=>{edit(r=>r.categories.push({id:id(),name:'Category '+(r.categories.length+1),questions:r.pointValues.map(blank)}));col(r.categories.length);row(0)}}>+ Category</button>
        <button disabled={locked||r.pointValues.length>=6} onClick={()=>{edit(r=>{const value=r.pointValues[r.pointValues.length-1]+(ri===1?200:100);r.pointValues.push(value);r.categories.forEach(c=>c.questions.push(blank(value)))});row(r.pointValues.length)}}>+ Row</button>
        <button disabled={locked||r.categories.length<2} onClick={()=>{if(confirm('Remove the selected category and all its clues?')){edit(r=>r.categories.splice(x,1));col(0)}}}>Remove category</button>
        <button disabled={locked||r.pointValues.length<2} onClick={()=>{if(confirm('Remove this row across all categories?')){edit(r=>{r.pointValues.splice(y,1);r.categories.forEach(c=>c.questions.splice(y,1))});row(0)}}}>Remove row</button>
      </div>
      {ri===2&&<><h3>Sequence order</h3><p>Board mode keeps the grid above.</p>
        {order.map((t,i)=><div key={t.id} className="lg-line"><button disabled={locked} onClick={()=>{const k=r.categories.findIndex(a=>a.questions.includes(t));col(k);row(r.categories[k].questions.indexOf(t))}}>{i+1}. {t.clue||'Untitled'} · ${t.value}</button>
          {t===q&&<div className="lg-tools"><button disabled={!pos} onClick={()=>move(-1)}>Earlier</button><button disabled={pos===order.length-1} onClick={()=>move(1)}>Later</button></div>}</div>)}</>}
      <details><summary>Final wager clue</summary>
        <label><input type="checkbox" checked={!!data.finalJeopardy} onChange={e=>edit((_,__,d)=>d.finalJeopardy=e.target.checked?{category:'',clue:'',response:''}:undefined)}/> Include final content</label>
        {data.finalJeopardy&&(['category','clue','response'] as const).map(key=><label key={key}>{key}<input className="lg-wide" value={data.finalJeopardy![key]} onChange={e=>edit((_,__,d)=>d.finalJeopardy![key]=e.target.value)}/></label>)}
      </details>
      {issue&&<p role="status">{issue}</p>}
      <button className="lg-primary" disabled={locked||!!issue} onClick={()=>save(data)}>{source&&!source.isOwner?'Save a copy':'Save board'}</button>
    </section>
    <section className="lg-panel lg-inspector">
      <small>{roles[r.role!]} · {c.name}</small>
      <label>Row value<input type="number" value={q.value||''} onChange={e=>edit(r=>{r.pointValues[y]=+e.target.value;r.categories.forEach(c=>c.questions[y].value=+e.target.value)})}/></label>
      {ri===2&&<label>Question type<select aria-label="Question type" value={q.kind??'buzzer'} onChange={e=>patch({kind:e.target.value as Question['kind'],isDailyDouble:e.target.value==='buzzer'?q.isDailyDouble:false})}>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
      <label>Question<textarea value={q.clue} onChange={e=>patch({clue:e.target.value})}/></label>
      {q.kind==='ranking'?<label>Correct order · one item per line<textarea rows={5} value={q.items?.join('\n')??''} onChange={e=>patch({items:e.target.value.split('\n')})}/></label>:<>
        <label>{q.kind==='guess'?'Target number':q.kind==='written'?'Accepted answers · one per line':'Answer'}<textarea value={q.response} onChange={e=>patch({response:e.target.value})}/></label>
        {q.kind==='guess'&&<label>Unit<input value={q.unit??''} onChange={e=>patch({unit:e.target.value})}/></label>}
      </>}
      {(!q.kind||q.kind==='buzzer')&&<label><input type="checkbox" checked={!!q.isDailyDouble} onChange={e=>patch({isDailyDouble:e.target.checked})}/> Hidden wager clue</label>}
      <details key={q.id} open={!!(q.mediaUrl||q.clueAudioUrl||q.responseMediaUrl)}><summary>Media & recordings</summary>
        <div className="lg-media">
          <MediaEditor {...media} label="Question media" mediaType={q.mediaType} mediaUrl={q.mediaUrl} onChange={patch}/>
          <MediaEditor {...media} label="Recording" audioOnly mediaType="audio" mediaUrl={q.clueAudioUrl} onChange={m=>patch({clueAudioUrl:m.mediaUrl})}/>
          {q.clueAudioUrl&&<label><input type="checkbox" checked={!!q.openBuzzersAfterAudio} onChange={e=>patch({openBuzzersAfterAudio:e.target.checked})}/> Open after recording</label>}
          <MediaEditor {...media} label="Answer media" mediaType={q.responseMediaType} mediaUrl={q.responseMediaUrl} onChange={m=>patch({responseMediaType:m.mediaType,responseMediaUrl:m.mediaUrl})}/>
        </div></details>
    </section></div></>
}
