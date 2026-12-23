import { useState,useRef,useEffect } from 'react'
import type { View, Entry, Command, Action } from '@shared/lagoon'

export type Act=(action:Action,tile?:string,extra?:Pick<Command,'position'|'amount'|'playback'|'entry'>)=>void
type Props={v:View;act:Act}
const names={guess:'Closest Guess',written:'Everyone Answers',ranking:'Rankings',hidden:'Hidden wager',final:'Final wager'}
export function Launch({v,act}:Props){
  const [picked,choose]=useState('')
  const options=v.players.filter(p=>!p.team||p.captain)
  const hidden=v.kind==='Hidden wager'
  const final=v.slot.id==='final'
  const text=final?'Reveal category & collect wagers':hidden?'Collect wager':v.kind!=='Buzzer'?'Show question':v.settings?.manualOpen||v.afterRecording?'Show clue':'Show clue & open buzzers'
  return <>
    {hidden&&<label>Who chose the clue? <select value={picked} onChange={e=>choose(e.target.value)}>
      <option value="">Select contestant</option>
      {options.map(p=><option key={p.id} value={p.team??p.id}>{p.team??p.name}</option>)}</select></label>}
    {!v.disclosed&&!final&&<button className="lg-link" onClick={()=>act('announce')}>Announce type on TV</button>}
    {v.disclosed&&<p>TV shows {v.disclosed}</p>}
    <button className="lg-primary" disabled={hidden&&!picked} onClick={()=>act('reveal',picked||undefined)}>{text}</button>
    {!final&&<button className="lg-link" onClick={()=>act('cancel')}>Back to board</button>}
  </>
}
export function HostEntries({v,act}:Props){
  const {phase,input:f}=v
  if(!f||phase==='resolved')return null
  const final=f.mode==='final'
  const collecting=phase==='collect'||phase==='stakes'
  const row=f.publicRow
  return <div className="lg-entries">
    {collecting&&<>
      <h3>{f.count} of {f.total} locked</h3>
      {phase==='stakes'&&<p>{final?'Missing stakes default to $0.':f.selected+' chooses a private stake.'}</p>}
      {phase==='stakes'&&!final&&!f.count&&<button className="lg-link" onClick={()=>act('cancel')}>Cancel wager and return</button>}
      <button className="lg-primary" disabled={phase==='stakes'&&!final&&!f.count} onClick={()=>act('close')}>{phase==='stakes'?'Close wagers':'Close answers'}</button>
    </>}
    {phase==='ready'&&<>
      {f.rows?.map(r=><p key={r.id}>{r.name} · ${r.stake}</p>)}
      <button className="lg-primary" onClick={()=>act('reveal')}>{final?'Show final question':'Show wager clue'}</button>
    </>}
    {v.teams&&(collecting||phase==='ready')&&<details><summary>Change captain</summary>
      {v.players.filter(p=>!p.captain).map(p=><button className="lg-link" key={p.id} onClick={()=>act('captain',p.id)}>{p.team} · Make {p.name} captain</button>)}</details>}
    {phase==='verbal'&&<h3>{f.selected} · ${f.rows?.[0].stake} at stake</h3>}
    {phase==='review'&&<>
      <h3>{final?'Reveal one at a time':'Review answers'}</h3>
      {f.rows?.map(r=><div className="lg-line" key={r.id}><div><b>{r.name}{final?' · $'+r.stake:''}</b><p>{r.text??'No response'}</p></div>
        {final?r.scored?<b>{r.delta} points</b>:<button disabled={!!row} onClick={()=>act('expose',r.id)}>Reveal {r.name}</button>:
        r.text&&<button aria-pressed={r.correct} onClick={()=>act('flip',r.id)}>{r.correct?'Accepted':'Rejected'}</button>}
      </div>)}
      {!final&&<><p>Select a ruling to change it before scoring.</p><button className="lg-primary" onClick={()=>act('score')}>Apply scores</button></>}
    </>}
    {row&&<h3>On TV · {row.name} · {row.text??'No response'}</h3>}
    {(row||phase==='verbal')&&<div className="lg-actions">
      <button className="lg-primary" disabled={!!row&&!row.text} onClick={()=>act('judgeYes')}>Correct</button>
      <button className="lg-primary" onClick={()=>act('judgeNo')}>Wrong</button>
    </div>}
  </div>
}
export function PhoneEntries({v,act}:Props){
  const f=v.input!,mine=f.mine
  const stakes=v.phase==='stakes'
  const [value,set]=useState<Entry>(mine?.value??mine?.choices?.map(c=>c.id)??'')
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
  useEffect(()=>()=>clearTimeout(timer.current),[])
  const edit=(entry:Entry)=>{
    set(entry)
    clearTimeout(timer.current)
    timer.current=setTimeout(()=>act('draft',undefined,{entry}),160)
  }
  function move(i:number,step:number){
    if(!Array.isArray(value))return
    const next=value.slice()
    next.splice(i,1)
    next.splice(i+step,0,value[i])
    edit(next)
  }
  const title=stakes?'Place your wager':names[f.mode]
  if(v.phase==='verbal')return <h2>{f.selected} answers aloud</h2>
  if(v.phase==='review'||v.phase==='resolved')return <h2>{v.last??'Answers closed'}</h2>
  if(v.phase==='ready')return <h2>Wagers closed</h2>
  if(!mine)return <h2>{v.phase==='collect'?'You’ll play from the next clue':'Watch the TV'}</h2>
  if(mine.locked)return <h2>{stakes?'Wager locked':'Answer locked'}</h2>
  if(!mine.allowed)return <h2>Discuss with your captain</h2>
  return <form className="lg-entry" onSubmit={e=>{e.preventDefault();clearTimeout(timer.current);act('submit',undefined,{entry:value})}}>
    <h2>{title}</h2>
    {stakes&&<p>Whole points · $0 to ${mine.max}</p>}
    {Array.isArray(value)?<>
      <p>Arrange from first to last</p>
      {value.map((id,i)=>{
        const label=mine.choices!.find(c=>c.id===id)!.label
        return <div key={id} className="lg-line"><span>{i+1}. {label}</span>
          <button type="button" aria-label={'Move '+label+' up'} disabled={!i} onClick={()=>move(i,-1)}>↑</button>
          <button type="button" aria-label={'Move '+label+' down'} disabled={i===value.length-1} onClick={()=>move(i,1)}>↓</button>
        </div>
      })}</>:<input required maxLength={500} autoComplete="off" aria-label={stakes?'Wager':'Your answer'}
        placeholder={stakes?'0':f.unit||'Your answer'} value={value}
        inputMode={stakes?'numeric':f.mode==='guess'?'decimal':'text'} onChange={e=>edit(e.target.value)}/>}
    {f.unit&&<p>{f.unit}</p>}
    <button className="lg-primary">{stakes?'Lock wager':'Submit answer'}</button>
    <p>Once submitted, your entry is locked.</p>
  </form>
}
export function DisplayEntries({v}:{v:View}){
  const f=v.input!
  const row=f.publicRow
  if(v.phase==='stakes'||v.phase==='ready')return <>
    <small>{names[f.mode]} · {f.selected??'All contestants'}</small>
    {v.phase==='ready'?'Wagers locked':f.count+' of '+f.total+' locked'}
  </>
  if(v.phase==='review')return row?<><small>{row.name} · ${row.stake}</small>{row.text??'No response'}</>:<>{v.last??'Answers closed'}</>
  return <><small>{names[f.mode]} · {f.selected??f.count+' of '+f.total+' locked'}</small>{v.prompt}</>
}
