import { useState, useEffect } from 'react'
import type { Board, EditableBoard, Round, Question } from '@shared/types'
import { boardError, kinds, roles, ordered } from '@shared/author'
import Fields from './Fields'
import Library from './Library'
import {blank,id,arrange,place,emptyColumn,price,renumber} from './composer'
import type {LibraryCategory} from '@shared/types'
import type {DragEvent} from 'react'

type Role=keyof typeof roles
function newRound(role:Role):Round{
  const pointValues=Array.from({length:role==='custom'?1:5},(_,i)=>price(role,i))
  return {role,id:id(),name:roles[role],pointValues,categories:[{id:id(),name:'Category 1',questions:pointValues.map(blank)}]}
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
  useEffect(()=>{
    if(!dirty&&!uploads)return
    function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty,uploads])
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
  type Drag={kind:'library';item:LibraryCategory}|{kind:'column';i:number}|{kind:'question';i:number;j:number}
  const [drag,dragging]=useState<Drag>()
  const [target,over]=useState('')
  const [fit,overview]=useState(false)
  const [notice,note]=useState('')
  function start(e:DragEvent,action:Drag){
    e.dataTransfer.effectAllowed=action.kind==='library'?'copy':'move'
    e.dataTransfer.setData('application/x-lagoon',action.kind)
    dragging(action);note('')
  }
  function stop(){dragging(undefined);over('')}
  function select(i:number,j=0){col(i);row(j);note('')}
  function add(item:LibraryCategory,index?:number){
    if(ri!==2&&item.questions.some(t=>t.kind&&t.kind!=='buzzer')){
      note('Switch to Custom to add this question type.');return
    }
    const empty=r.categories.findIndex(emptyColumn)
    const full=r.categories.length>=6
    const to=index===undefined||index===r.categories.length
      ?(empty>=0?empty:full?x:r.categories.length):index
    const replace=full||!!r.categories[to]&&emptyColumn(r.categories[to])
    if(full&&!emptyColumn(r.categories[to])&&!confirm('Replace “'+r.categories[to].name+'” and all its questions with “'+item.name+'”?'))return
    edit(current=>place(current,item,to,replace))
    select(to)
    requestAnimationFrame(()=>document.querySelector('.column.active')?.scrollIntoView({block:'nearest',inline:'nearest'}))
  }
  function shift(i:number,j:number,to:number){
    edit(current=>{arrange(current.categories[i].questions,j,to);renumber(current)})
    select(i,to)
  }
  function slide(i:number,to:number){
    edit(current=>{arrange(current.categories,i,to);renumber(current)})
    select(to,i===x?y:0)
  }
  function drop(i:number,j?:number){
    const key=i+'-'+j
    const enabled=drag&&!locked&&(drag.kind==='question'?drag.i===i&&j!==undefined:j===undefined)
    return {
      'data-over':enabled&&target===key,
      onDragOver:(e:DragEvent)=>{
        if(!enabled)return
        e.preventDefault();e.stopPropagation()
        e.dataTransfer.dropEffect=drag.kind==='library'?'copy':'move'
        over(key)
      },
      onDrop:(e:DragEvent)=>{
        if(!enabled)return
        e.preventDefault();e.stopPropagation()
        if(drag.kind==='library')add(drag.item,i)
        else if(drag.kind==='column')slide(drag.i,Math.min(i,r.categories.length-1))
        else shift(i,drag.j,j!)
        stop()
      }
    }
  }
  return <div className="composer" data-fit={fit} onDragEnd={stop}>
    <div className="board-title bar">
      <button disabled={locked} onClick={()=>{if(!dirty||confirm('Discard unsaved changes?'))close()}}>‹ Back to library</button>
      <input aria-label="Board name" placeholder="Board name" value={data.name} onChange={e=>edit((_,__,d)=>d.name=e.target.value)}/>
      <div className="tabs">{data.rounds.map((t,i)=><button key={i} disabled={locked} aria-pressed={ri===i} onClick={()=>{round(i);select(0)}}>{roles[t.role!]}</button>)}</div>
      <button className="solid" title={issue||undefined} disabled={locked||!!issue} onClick={()=>save(data)}>{source&&!source.isOwner?'Save a copy':'Save board'}</button>
    </div>
    <Library selected={c} columns={r.categories} locked={locked} add={add} drag={(e,item)=>start(e,{kind:'library',item})} stop={stop}
      linked={(id,saved)=>edit((_,__,draft)=>{
        const column=draft.rounds.flatMap(t=>t.categories).find(a=>a.id===id)
        if(column){column.libraryId=saved.id;column.libraryRevision=saved.revision}
      })}/>
    <section className="canvas">
      <div className="bar"><small>{r.categories.length} / 6 columns</small>
        <button className="fit" aria-pressed={fit} onClick={()=>overview(!fit)}>{fit?'Show editor':'Fit board'}</button>
        <span>{ri===2?'Custom points':ri===1?'Double points':'Standard points'}</span>
      </div>
      <p className="hint">{drag?.kind==='question'?'Drop on a row in the same column to move the question.':drag?.kind==='library'?'Drop into an empty column or insert before a column.':'Drag a category by its grip. Drag questions up or down to change their value.'}</p>
      <div className="columns">{r.categories.map((cat,i)=><div className={'column'+(i===x?' active':'')} key={cat.id} {...drop(i)}>
        <div className="column-name">
          <button aria-label={'Move column '+(i+1)} draggable={!locked} onDragStart={e=>start(e,{kind:'column',i})} onClick={()=>select(i)}>⠿</button>
          <input title={cat.name} aria-label={'Category '+(i+1)} value={cat.name} onFocus={()=>{if(i!==x)select(i)}} onChange={e=>edit(r=>r.categories[i].name=e.target.value)}/>
        </div>
        {cat.questions.map((t,j)=><button {...drop(i,j)} draggable={!locked} onDragStart={e=>start(e,{kind:'question',i,j})} disabled={locked}
          className={'clue-card'+(t===q?' chosen':'')} key={t.id} onClick={()=>{select(i,j);overview(false)}}>
          <span><b>${t.value}</b>{t.isDailyDouble?'★ ':''}{t.mediaUrl||t.clueAudioUrl||t.responseMediaUrl?'Media ':''}{ri===2?kinds[t.kind??'buzzer']:t.clue.trim()&&t.response.trim()?'✓':'⠿'}</span>
          <span>{t.clue||'Add question'}</span>
        </button>)}
      </div>)}
      {r.categories.length<6&&<button className="drop-slot" aria-label="+ Category" {...drop(r.categories.length)} disabled={locked} onClick={()=>{
        edit(r=>r.categories.push({id:id(),name:'Category '+(r.categories.length+1),questions:r.pointValues.map(blank)}))
        select(r.categories.length)
        requestAnimationFrame(()=>document.querySelector<HTMLInputElement>('.column.active input')?.select())
      }}>+ Category<span>or drop here</span></button>}</div>
      <div className="bar row-actions">
        <button disabled={locked||r.pointValues.length>=6} onClick={()=>{edit(r=>{const value=r.pointValues[r.pointValues.length-1]+(ri===1?200:100);r.pointValues.push(value);r.categories.forEach(c=>c.questions.push(blank(value)));renumber(r)});row(r.pointValues.length)}}>+ Row</button>
        <button disabled={locked||r.pointValues.length<2} onClick={()=>{if(confirm('Remove this row across all categories?')){edit(r=>{r.pointValues.splice(y,1);r.categories.forEach(c=>c.questions.splice(y,1));renumber(r)});row(0)}}}>Remove row</button>
        <button disabled={locked||r.categories.length<2} onClick={()=>{if(confirm('Remove the selected category and all its clues?')){edit(r=>r.categories.splice(x,1));select(0)}}}>Remove category</button>
      </div>
      {(notice||issue)&&<p role="status">{notice||issue}</p>}
      {ri===2&&<><h3>Sequence order</h3><p>Board mode keeps the grid above.</p>
        {order.map((t,i)=><div key={t.id} className="lg-line"><button disabled={locked} onClick={()=>{const k=r.categories.findIndex(a=>a.questions.includes(t));select(k,r.categories[k].questions.indexOf(t))}}>{i+1}. {t.clue||'Untitled'} · ${t.value}</button>
          {t===q&&<div className="lg-tools"><button disabled={!pos} onClick={()=>move(-1)}>Earlier</button><button disabled={pos===order.length-1} onClick={()=>move(1)}>Later</button></div>}</div>)}</>}
      <details><summary>Final wager clue</summary>
        <label><input type="checkbox" checked={!!data.finalJeopardy} onChange={e=>edit((_,__,d)=>d.finalJeopardy=e.target.checked?{category:'',clue:'',response:''}:undefined)}/> Include final content</label>
        {data.finalJeopardy&&(['category','clue','response'] as const).map(key=><label key={key}>{key}<input className="lg-wide" value={data.finalJeopardy![key]} onChange={e=>edit((_,__,d)=>d.finalJeopardy![key]=e.target.value)}/></label>)}
      </details>
    </section>
    <section className="lg-inspector inspector">
      <div className="bar"><small>{roles[r.role!]}</small>
        <button aria-label="Move category left" disabled={locked||!x} onClick={()=>slide(x,x-1)}>←</button>
        <button aria-label="Move category right" disabled={locked||x===r.categories.length-1} onClick={()=>slide(x,x+1)}>→</button>
      </div>
      <h2>{c.name||'Untitled'}</h2>
      <div className="bar worth"><b>${q.value}</b>
        <button aria-label="Move question up" disabled={locked||!y} onClick={()=>shift(x,y,y-1)}>↑</button>
        <button aria-label="Move question down" disabled={locked||y===c.questions.length-1} onClick={()=>shift(x,y,y+1)}>↓</button>
      </div>
      {ri===2&&<label>Row value<input type="number" value={q.value||''} onChange={e=>edit(r=>{r.pointValues[y]=+e.target.value;renumber(r)})}/></label>}
      <Fields q={q} patch={patch} custom={ri===2} media={media}/>
      <button className="next" disabled={locked||y===c.questions.length-1} onClick={()=>{row(y+1);document.querySelector<HTMLTextAreaElement>('.inspector textarea')?.focus()}}>Next question ↓</button>
    </section>
  </div>
}
