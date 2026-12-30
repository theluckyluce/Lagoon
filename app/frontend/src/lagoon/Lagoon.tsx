import { useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import { QRCodeSVG } from 'qrcode.react'
import Playback,{Preview} from './Playback'
import Studio from './Studio'
import Effects from './Effects'
import { Launch, HostEntries, PhoneEntries, DisplayEntries, type Act } from './Entries'
import { themes,type Theme,type Reply,type View,type Presence } from '@shared/lagoon'
import './lagoon.css'
import './composer.css'

const [, , role, code] = location.pathname.split('/')
const socket = io((import.meta.env.VITE_BACKEND_URL || location.origin) + '/lagoon', {
  autoConnect: false, transports:['websocket','polling']
})
const storeKey = 'lagoon:'+role+':'+code
const money = (n:number) => (n<0?'−':'')+'$'+Math.abs(n).toLocaleString('en-US')
const round = (v:View) => v.slot.id==='final'?'Final wager':'Round 0'+v.slot.number+(v.slot.id==='custom'?' · Custom':'')
const joinUrl = (v:View) => location.origin+'/play/phone/'+v.code+(v.theme&&v.theme!=='Lagoon'?'#'+v.theme:'')
const tvUrl = (v:View) => '/play/tv/'+v.code+'#'+v.tvKey
const winner = (v:View) => v.players.find(p=>p.id===v.winner)?.name
const sorted = (v:View) => v.players.filter((p,i)=>!p.team||v.players.findIndex(m=>m.team===p.team)===i).map(p=>({...p,name:p.team??p.name})).sort((a,b)=>b.score-a.score)
import './studio.css'

type Props = {v:View; act:Act}

function Brand({title}:{title?:string}){
  return <div className="lg-identity"><b className="lg-brand">Lagoon</b>{title&&<span>{title}</span>}</div>
}
function Standings({v}:{v:View}){
  const list=sorted(v)
  return <section className="lg-standings">
    <h2>Standings</h2>
    <ol>{list.map(p=><li key={p.id}>
      <small>{list.findIndex(other=>other.score===p.score)+1}</small>
      <span>{p.name}</span><b>{money(p.score)}</b>
    </li>)}</ol>
  </section>
}
function Timer({v}:{v:View}){
  const [seconds,setSeconds]=useState<number>()
  useEffect(()=>{
    if(!v.deadline)return
    const end=performance.now()+v.deadline-v.now
    const tick=()=>setSeconds(Math.max(0,Math.ceil((end-performance.now())/1000)))
    tick()
    const id=setInterval(tick,200)
    return ()=>clearInterval(id)
  },[v.deadline,v.now])
  return v.deadline?<strong className="lg-timer">{seconds===0?'Time’s up · Waiting for host':(seconds??'…')+'s to answer'}</strong>:null
}
function Scores({v}:{v:View}){
  return <div className="lg-scores">{sorted(v).map(p=><div key={p.id}><span>{p.name}</span><b>{money(p.score)}</b></div>)}</div>
}
function Grid({v,act}:{v:View;act?:Act}){
  if(v.slot.id==='final')return <h2>Final wager</h2>
  const next=v.board.find(t=>!v.played.includes(t.id))
  if(act&&v.slot.format==='sequence')return <div className="lg-panel">{v.board.map((t,i)=><div className="lg-line" key={t.id}><b>{i+1}. {t.category} · {money(t.value)}</b><button disabled={v.phase!=='board'||next!==t} onClick={()=>act('pick',t.id)}>{v.played.includes(t.id)?'Played':next===t?'Preview':'Waiting'}</button></div>)}</div>
  const categories=[...new Set(v.board.map(t=>t.category))]
  return <div className="lg-grid" data-single={categories.length===1}>{categories.map(category=><div key={category}>
    <div className="lg-cat" data-long={category.length>14}>{category}</div>
    {v.board.filter(t=>t.category===category).map(t=>
    <button key={t.id} aria-label={categories.length>1?category+' '+money(t.value):money(t.value)}
      className={(v.active?.id===t.id?'chosen ':'')+(v.played.includes(t.id)?'spent':'')}
      disabled={!act||v.phase!=='board'||v.played.includes(t.id)||(v.slot.format==='sequence'&&t.id!==next?.id)}
      onClick={()=>act?.('pick',t.id)}>{money(t.value)}</button>)}
  </div>)}</div>
}
function Lobby({v}:{v:View}){
  return <div className="lg-lobby" data-large={v.players.length>5}>
    <div className="lg-qr"><small>Scan to join</small><QRCodeSVG value={joinUrl(v)} size={500} bgColor="#fff6db" fgColor="#062c35" marginSize={3}/><b>{v.code}</b><p className="lg-address">{location.host}/play/join</p></div>
    <div><small>{v.players.length} players joined</small>{v.players.map((p,i)=><div className="lg-line" key={p.id}><span>{v.practiced?.includes(p.id)?'✓':i+1}</span><b>{p.name}{p.team&&<p>{p.team}{p.captain?' · Captain':''}</p>}</b></div>)}</div>
  </div>
}
function Result({v}:{v:View}){
  const leaders=sorted(v).filter(p=>p.score===sorted(v)[0].score)
  return <div className="lg-result" data-many={leaders.map(p=>p.name).join(' · ').length>36}><small>{leaders.length>1?'Shared victory':'Winner'}</small><h2>{leaders.map(p=>p.name).join(' · ')}</h2><strong>{money(leaders[0].score)}</strong></div>
}
function Adjust({v,act}:Props){
  const [delta,set]=useState('')
  if(!v.settings?.adjustments||!['board','resolved','finished'].includes(v.phase))return null
  return <details className="lg-adjust"><summary>Adjust scores {v.correction&&' · '+v.correction}</summary>
    <p>Enter a signed change. Applying it closes undo for the previous ruling.</p>
    <form onSubmit={e=>{
      e.preventDefault()
      act('correctScore',String(new FormData(e.currentTarget).get('player')),{amount:Number(delta)})
      set('')
    }}>
      <select aria-label="Contestant" name="player">{sorted(v).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
      <input aria-label="Score change" type="number" step={1} min={-1000000} max={1000000} required placeholder="± points" value={delta} onChange={e=>set(e.target.value)}/>
      <button disabled={!Number(delta)}>Apply change</button>
    </form></details>
}
function Paused({v,act}:Props){
  return <div className="lg-phone lg-teal">
    <header><Brand title={v.title}/><small>Room {v.code}</small></header>
    <div className="lg-center"><small>{round(v)}</small><h1>Game paused</h1>
      {v.frozen!==undefined&&<p>{Math.ceil(v.frozen/1000)} seconds remaining</p>}
      {role==='host'?<>
        <p role="status">{v.storageError?'Save failed. Play is paused at the last saved state. Check free space and write access, then retry. Repeat any unconfirmed action.':'Room restored. Resume when your players and TV are ready.'}</p>
        <a target="_blank" rel="noreferrer" href={tvUrl(v)}>Open TV ↗</a>
        <button className="lg-primary" onClick={()=>act('resume')}>{v.storageError?'Retry save and resume':'Resume game'}</button>
      </>:<p>Waiting for the host to resume.</p>}
    </div>
  </div>
}
function Join(){
  return <div className="lg-phone lg-teal"><header><Brand/></header>
    <form className="lg-center" onSubmit={e=>{
      e.preventDefault()
      const room=String(new FormData(e.currentTarget).get('room')).trim().toUpperCase()
      location.href='/play/phone/'+room
    }}><h1>Join a room</h1>
      <input aria-label="Room code" name="room" required pattern="[A-Za-z2-9]{5}" maxLength={5} autoCapitalize="characters" autoComplete="off" placeholder="Room code"/>
      <button className="lg-primary">Continue</button>
    </form></div>
}
function Host({v,act,presence}:Props & {presence?:Presence}){
  const offline=v.players.filter(p=>presence&&!presence.online.includes(p.id))
  const latest=v.history?.[v.history.length-1]
  const changes=latest?v.history!.filter(h=>h.at===latest.at):[]
  const {phase,active}=v
  const [copied,setCopied]=useState(false)
  return <div className="lg-desk">
    <header><Brand title={phase==='lobby'?undefined:v.title}/><span>Room {v.code}</span><a target="_blank" rel="noreferrer" href={tvUrl(v)}>Open TV ↗</a></header>
    <main><div className="lg-line"><h1>{phase==='lobby'?'Lobby':phase==='finished'?'Final scores':round(v)}</h1><a href="/play/setup">Game setup</a></div>
    {presence&&phase!=='finished'&&<div className="lg-presence" role="status">
      <b>{presence.tv?'TV connected':'TV offline'}</b>
      <span>{v.players.length-offline.length} of {v.players.length} players online</span>
      {!!offline.length&&<strong>Offline · {offline.map(p=>p.name).join(', ')}</strong>}
    </div>}
    {phase==='lobby'?<div className="lg-split">
      <div className="lg-panel lg-teal"><Lobby v={v}/></div>
      <div className="lg-panel"><small>Invite players</small><h2>Room {v.code}</h2><p>{joinUrl(v)}</p><p>Or enter the code at {location.origin}/play/join</p>
      <button className="lg-link" onClick={async()=>{try{await navigator.clipboard.writeText(joinUrl(v));setCopied(true)}catch{window.prompt('Player link',joinUrl(v))}}}>{copied?'Link copied':'Copy player link'}</button>
      {['localhost','127.0.0.1'].includes(location.hostname)&&<p>This link works on this computer only. Use separate browser profiles for players.</p>}
      <h3>{v.title}</h3>
      <p>{v.rounds} rounds · {v.settings?.late?'Late joins allowed':'Lobby closes at start'}</p>
      <p>{v.teams?'Teams':'Individual'} · {v.settings?.picker} chooses · {v.settings?.manualOpen?'Host opens buzzers':'Buzzers open with clue'}</p>
      {v.practice&&<p>Practice is open. A check mark confirms each buzzer.</p>}
      {v.teams&&<>
        {v.players.map(p=><div className="lg-line" key={p.id}><b>{p.name}</b><button onClick={()=>act('assign',p.id)}>Move to {p.team==='Reef'?'Coral':'Reef'}</button><button disabled={p.captain} onClick={()=>act('captain',p.id)}>{p.captain?'Captain':'Make captain'}</button></div>)}
        <button className="lg-link" onClick={()=>act('shuffle')}>Shuffle teams</button></>}
      <button className="lg-primary" disabled={!v.players.length} onClick={()=>act('start')}>Start game</button></div>
    </div>:<>
      {phase==='standings'?<>
        <Standings v={v}/>
        <button className="lg-primary" onClick={()=>act('advance')}>Next round</button>
      </>:phase==='finished'?<Result v={v}/>:<div className="lg-split">
        <div><small>{v.slot.format==='sequence'?'Running order':'Private board'}</small>
          <Grid v={v} act={act}/><p>{phase==='board'?'Select a clue to preview it privately.':'Only the host can see the answer here.'}</p>
        </div>
        <div className="lg-panel">
          {!active?<><small>{v.selector ? v.selector+' chooses' : 'Host controls'}</small><h2>{v.remaining} remaining</h2></>:<>
            <small>{active.category} {v.slot.id!=='final'&&money(active.value)} · {v.kind??'Buzzer'}</small>
            <h2>{v.prompt}</h2><small>Answer · Host only</small><p className="lg-answer">{v.answer}</p>
            {phase==='preview'&&<div className="lg-preview"><Preview clip={v.media}/><Preview clip={v.voice}/><Preview clip={v.solution}/></div>}
            {(phase==='open'||phase==='reading'||phase==='collect'||phase==='verbal')&&(v.voice||v.media?.type==='video'||v.media?.type==='audio')&&<button className="lg-link" onClick={()=>act('replay')}>Replay media</button>}
            {v.last&&<b>{v.last}</b>}
            {phase==='preview'&&<Launch v={v} act={act}/>}
            {v.input&&<><Timer v={v}/><HostEntries v={v} act={act}/></>}
            {phase==='reading'&&v.afterRecording&&<p>Buzzers open when the recording ends. You can open them now.</p>}
            {phase==='reading'&&<button className="lg-primary" onClick={()=>act('open')}>Open buzzers</button>}
            {phase==='open'&&<><h3>Buzzers open</h3><button className="lg-link" onClick={()=>act('pass')}>Close without points</button></>}
            {phase==='answering'&&<><h3>{winner(v)} is answering</h3>{v.teams&&<p>{v.players.find(p=>p.id===v.winner)?.team} can discuss</p>}{v.reaction!==undefined&&<p>{v.reaction} ms</p>}<Timer v={v}/><div className="lg-actions"><button className="lg-primary" onClick={()=>act('right')}>Correct</button><button className="lg-primary" onClick={()=>act('wrong')}>Wrong</button></div></>}
            {phase==='resolved'&&v.excluded.length===v.players.length&&<p>No eligible players left.</p>}
            {phase==='resolved'&&!v.revealed&&<button className="lg-link" onClick={()=>act('showAnswer')}>Reveal answer</button>}
            {phase==='resolved'&&<button className="lg-primary" onClick={()=>act(v.remaining?'continue':'advance')}>{v.remaining?'Back to board':v.slot.number===v.rounds?'Finish game':v.settings?.standings?'Show standings':'Next round'}</button>}
            {v.canUndo&&<button className="lg-link" onClick={()=>act('undo')}>Undo ruling</button>}
          </>}
        </div>
      </div>}
      {phase!=='standings'&&<Scores v={v}/>}<Adjust v={v} act={act}/>
      {!!changes.length&&<div className="lg-receipt" role="status"><small>{latest?.action==='undo'?'Ruling undone':latest?.action==='correctScore'?'Score adjusted':'Latest score change'}</small>
        {changes.map(h=><span key={h.name}>{h.name} {h.delta>0?'+':''}{money(h.delta)} → {money(h.score)}</span>)}
      </div>}
      {!!v.history?.length&&<details className="lg-adjust"><summary>Score history</summary>
        {[...v.history].reverse().map((h,i)=><div className="lg-line" key={i}><span>{h.name} · {h.clue} {h.action==='undo'?'· Undo':''}</span><b>{h.delta>0?'+':''}{money(h.delta)} → {money(h.score)}</b></div>)}
      </details>}
    </>}
    </main>
  </div>
}
function TV({v,act}:Props){
  const {active,phase}=v
  const length=Math.max(v.prompt?.length??0,v.answer?.length??0,v.input?.publicRow?.text?.length??0)
  return <div className="lg-tv lg-teal" data-length={length>250?'extra':length>105?'long':'short'}>
    <header><Brand title={v.title}/><Effects v={v}/>{v.selector&&<small>{v.selector} chooses</small>}<small>{phase==='lobby'?'Room '+v.code:phase==='finished'?'Final scores':round(v)}</small></header>
    {phase==='lobby'?<Lobby v={v}/>:<>
      {phase==='standings'?<Standings v={v}/>:phase==='finished'?<Result v={v}/>:phase==='board'?
        v.upcoming?<div className="lg-card">{v.disclosed&&<small>{v.disclosed}</small>}{v.upcoming.category} · {money(v.upcoming.value)}</div>:
        v.disclosed?<div className="lg-card">{v.disclosed}</div>:v.slot.id==='final'?<div className="lg-card">Final wager</div>:<Grid v={v}/>:
        <><div className="lg-band"><div className="lg-cat">{active?.category}{v.slot.id!=='final'&&v.input?.mode!=='hidden'?' · '+money(active!.value):''}</div></div>
        <div className="lg-card" data-visual={!!(v.media||v.solution)}>
          {!['resolved','stakes','ready','review'].includes(phase)&&<Playback key={active!.id+'-'+v.playback} v={v}
            report={(event,position)=>act(event,undefined,{position,playback:v.playback})}/>}
          {phase==='answering'?<><small>First to buzz</small><b>{winner(v)}</b>
            {v.teams&&<small>{v.players.find(p=>p.id===v.winner)?.team} · Discuss together</small>}
            {v.reaction!==undefined&&<small>{v.reaction} ms</small>}<Timer v={v}/></>:
           phase==='resolved'?<>{v.revealed?<><small>{v.last}</small><Preview clip={v.solution}/><span>{v.answer}</span>
            {v.input?.results&&v.input.mode!=='final'&&v.input.mode!=='hidden'&&<small>{v.input.results.filter(r=>r.correct).map(r=>r.name).join(' · ')||'No correct responses'}</small>}
            </>:v.last}</>:v.input?<><DisplayEntries v={v}/><Timer v={v}/></>:v.prompt}
        </div></>}
      {phase!=='standings'&&(v.scoreboard!==false||phase==='finished')&&<Scores v={v}/>}
    </>}
  </div>
}
function Phone({v,act}:Props){
  const me=v.players.find(p=>p.id===v.player)!
  const excluded=v.excluded.includes(me.id)
  const [locked,lock]=useState(false)
  useEffect(()=>{
    const ms=(v.lockedUntil??0)-v.now
    lock(ms>0)
    if(ms>0){const t=setTimeout(()=>lock(false),ms);return ()=>clearTimeout(t)}
  },[v.lockedUntil,v.now])
  const enabled=v.phase==='open'&&!excluded&&!locked
  const early=v.phase==='reading'&&v.early&&!locked
  const tap=()=>act(early?'early':'buzz')
  const discussing=me.team&&v.winner&&v.players.some(p=>p.id===v.winner&&p.team===me.team)
  const text=v.phase==='standings'?'Break':locked?'Early':enabled?'Buzz':discussing?'Discuss':v.phase==='finished'?'Final':v.phase==='resolved'?'Closed':excluded?'Out':v.winner===me.id?'You’re up':v.winner?'Too late':'Wait'
  return <div className="lg-phone lg-teal"><header><Brand title={v.title}/><small>Room {v.code}</small></header>
    <div className="lg-line"><b>{me.name}</b><b>{money(me.score)}</b></div>
    {me.team&&<b>{me.team}{me.captain?' · Captain':''}</b>}
    {v.practice&&<button className="lg-primary" disabled={v.practiced?.includes(me.id)} onClick={()=>act('practice')}>{v.practiced?.includes(me.id)?'Buzzer tested':'Practice buzz'}</button>}
    <div className="lg-center"><small>{v.active?.category??round(v)}</small>
      {v.input?<PhoneEntries key={v.attempt+'-'+v.input.mine?.allowed+'-'+v.input.mine?.locked} v={v} act={act}/>:<>
      <button className="lg-disc" disabled={!enabled&&!early} onPointerDown={e=>{if(e.button===0)tap()}} onClick={e=>{if(!e.detail)tap()}}>{text}</button>
      <p>{v.selector?v.selector+' chooses':v.phase==='standings'?'Standings on TV':locked?'Brief lockout':discussing?'Discuss with your team':v.phase==='finished'?'Game complete':v.phase==='resolved'?v.last:excluded?'Wait for the next clue':enabled?'Tap to answer':v.winner===me.id?'Answer aloud':v.winner?winner(v)+' buzzed first':'Waiting for host'}</p></>}
      <Timer v={v}/>
    </div>
  </div>
}
export default function Lagoon(){
  const [theme,choose]=useState<Theme>(()=>themes.find(t=>t===(role==='phone'?location.hash.slice(1):localStorage.getItem('lagoon:theme')))??'Lagoon')
  const [v,setView]=useState<View>()
  const [presence,setPresence]=useState<Presence>()
  const [error,setError]=useState('')
  const [connected,setConnected]=useState(false)
  function send(data:object,ok?:(r:Reply)=>void){
    if(!socket.connected)return
    setError('')
    socket.timeout(8000).emit('request',data,(err:Error|null,r:Reply)=>{
      if(err||r.error)setError(err?'No response. Reload to reconnect.':r.error!)
      else ok?.(r)
    })
  }
  useEffect(()=>{document.title=v?.title?v.title+' · Lagoon':'Lagoon'},[v?.title])
  useEffect(()=>{
    const connect=()=>{
      setConnected(true)
      setError('')
      if(!code)return
      const key=role==='tv'?location.hash.slice(1):localStorage.getItem(storeKey)
      if(key)send({type:'attach',code,key})
      else if(role!=='phone')setError('Open the original room link on the host device.')
    }
    socket.on('connect',connect)
    socket.on('presence',(p:Presence)=>{if(p.code===code)setPresence(p)})
    socket.on('disconnect',()=>{setPresence(undefined);setView(undefined);setConnected(false)})
    socket.on('connect_error',()=>setConnected(false))
    socket.on('view',(next:View)=>{setView(next);setError('')})
    const wake=()=>{
      if(document.visibilityState!=='visible')return
      if(!socket.connected)socket.connect()
      else if(code&&role==='phone'){
        const key=localStorage.getItem(storeKey)
        if(key)send({type:'attach',code,key})
      }
    }
    document.addEventListener('visibilitychange',wake)
    socket.connect()
    return ()=>{document.removeEventListener('visibilitychange',wake);socket.removeAllListeners();socket.disconnect()}
  },[])
  const act:Act=(action,tile,extra)=>send({type:'command',command:{action,tile,...extra,attempt:v!.attempt,
    id:crypto.randomUUID?.()??'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g,()=> (crypto.getRandomValues(new Uint8Array(1))[0]%16).toString(16))}})
  return <div className="lagoon" data-theme={v?.theme??theme}>
    {role==='join'?<Join/>:!connected?<div className="lg-wait">Connecting…</div>:!code?<Studio send={send} theme={theme} choose={t=>{choose(t);localStorage.setItem('lagoon:theme',t)}}/>:v?.paused?<Paused v={v} act={act}/>:v?
      role==='host'?<Host v={v} act={act} presence={presence}/>:role==='tv'?<TV v={v} act={act}/>:<Phone v={v} act={act}/>:
      role==='phone'&&(!localStorage.getItem(storeKey)||error)?<div className="lg-phone lg-teal"><header><Brand/><small>Room {code}</small></header>
        <form className="lg-center" onSubmit={e=>{e.preventDefault()
          const name=new FormData(e.currentTarget).get('name')
          send({type:'join',code,name},r=>localStorage.setItem(storeKey,r.key!))
        }}><h1>Join the game</h1><input required name="name" maxLength={20} autoComplete="off" placeholder="Your name"/><button className="lg-primary">Join room</button></form>
      </div>:<div className="lg-wait">{error?<a href="/play/setup">Game setup</a>:'Rejoining…'}</div>}
    {error&&<button className="lg-error" onClick={()=>setError('')}>{error} ×</button>}
  </div>
}
