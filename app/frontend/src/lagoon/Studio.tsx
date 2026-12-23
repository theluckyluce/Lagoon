import { useState,useEffect } from 'react'
import { getStoredPasscode, hostFetch } from '../lib/hostAuth'
import { builtins,schedule,type Preset,type Reply,type SavedRoom } from '@shared/lagoon'
import type { BoardSummary,EditableBoard } from '@shared/types'
import { boardError,roles } from '@shared/author'
import Editor,{draft,type Draft} from './Editor'
import Rules from './Rules'
import SavedGames from './SavedGames'

const presets='/api/lagoon/presets', boards='/api/boards'
async function api<T>(url:string,method='GET',body?:unknown,version?:string):Promise<T>{
  const form=body instanceof FormData
  const res=await hostFetch(url,{method,headers:{...(!form&&body?{'Content-Type':'application/json'}:{}),...(version?{'X-Board-Version':version}:{})},
    body:form?body:JSON.stringify(body)})
  if(!res.ok)throw Error((await res.json().catch(()=>null))?.error??'Could not complete the request.')
  return res.status===204?undefined as T:res.json()
}
export default function Studio({send}:{send:(data:object,ok:(r:Reply)=>void)=>void}){
  const [page,show]=useState<'setup'|'library'|'editor'|'saved'>('setup')
  const [list,library]=useState<BoardSummary[]>([])
  const [editing,editSource]=useState<EditableBoard>()
  const [board,select]=useState<EditableBoard>()
  const [custom,save]=useState<Preset[]>([])
  const [preset,pick]=useState(builtins[0])
  const [rules,set]=useState(preset.rules)
  const [name,rename]=useState('')
  const [short,size]=useState(false)
  const [error,warn]=useState('')
  const [busy,working]=useState(false)
  const [rooms,showRooms]=useState<SavedRoom[]>([])
  const [unreadable,setUnreadable]=useState(false)
  const resumable=rooms.filter(r=>!r.archived&&r.phase!=='finished')
  async function refreshRooms(){
    const res=await hostFetch('/api/lagoon/rooms')
    if(!res.ok)throw Error('Could not load saved games. Check storage and host access.')
    setUnreadable(res.headers.has('X-Lagoon-Storage-Warning'))
    showRooms(await res.json())
  }
  async function recover(code:string){
    const res=await api<Reply>('/api/lagoon/rooms/'+code+'/recover','POST')
    localStorage.setItem('lagoon:host:'+code,res.key!)
    localStorage.setItem('lagoon:last',code)
    location.href='/play/host/'+code
  }
  const modified=Object.keys(rules).some(k=>rules[k as keyof typeof rules]!==preset.rules[k as keyof typeof rules])
  const personal=custom.some(p=>p.id===preset.id)
  const slots=schedule(rules)
  const seconds=rules.teams?rules.teamSeconds:rules.seconds
  const rounds=slots.filter(s=>s.id!=='final').map(slot=>board?.rounds.find(r=>r.role===slot.id))
  const final=board?.finalJeopardy
  const issue=rules.final&&(!final?.category.trim()||!final.clue.trim()||!final.response.trim())?'Add a final wager clue in the editor or turn off Final wager.':board?(rounds.some(r=>!r)?'Open the editor to add the missing rounds.':boardError({name:board.name,rounds:rounds.map(r=>r!)},true)):''
  async function run(fn:()=>Promise<void>){
    working(true);warn('')
    try{await fn()}catch(e){warn(e instanceof Error?e.message:'Request failed.')}finally{working(false)}
  }
  async function refresh(){library(await api<BoardSummary[]>(boards))}
  function apply(p:Preset){pick(p);set(p.rules);rename('');localStorage.setItem('lagoon:preset',p.id)}
  useEffect(()=>{void run(async()=>{
    await refresh()
    const saved=await api<Preset[]>(presets)
    save(saved)
    await refreshRooms()
    apply([...builtins,...saved].find(p=>p.id===localStorage.getItem('lagoon:preset'))??builtins[0])
    const id=localStorage.getItem('lagoon:board')
    if(id)select(await api<EditableBoard>(boards+'/'+id))
  })},[])
  function open(b?:EditableBoard){
    select(b);localStorage.setItem('lagoon:board',b?.id??'');show('setup')
  }
  function change(method:'POST'|'PUT'|'DELETE'){
    void run(async()=>{
      const next=await api<Preset[]>(method==='POST'?presets:presets+'/'+preset.id,method,method==='DELETE'?undefined:{name:method==='POST'?name:preset.name,rules})
      save(next);apply(method==='DELETE'?builtins[0]:method==='POST'?next[next.length-1]:next.find(p=>p.id===preset.id)!)
    })
  }
  function saveBoard(data:Draft){
    void run(async()=>{
      const edit=editing?.isOwner
      const result=await api<EditableBoard>(edit?boards+'/'+editing.id:boards,edit?'PUT':'POST',{...data,finalJeopardy:data.finalJeopardy??null},edit?editing.updatedAt:undefined)
      open(result);await refresh()
    })
  }
  function create(){
    send({type:'create',regular:rules.regular,format:rules.format,seconds:rules.seconds,rules,short,
      boardId:board?.id,version:board?.updatedAt,passcode:getStoredPasscode()??undefined},r=>{
        localStorage.setItem('lagoon:host:'+r.code,r.key!)
        localStorage.setItem('lagoon:last',r.code!)
        location.href='/play/host/'+r.code
      })
  }
  async function download(b:BoardSummary){
    const res=await hostFetch(boards+'/'+b.id+'/backup')
    if(!res.ok)throw Error('Could not export this board.')
    const link=document.createElement('a')
    link.href=URL.createObjectURL(await res.blob());link.download=b.name+'.zip';link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
  return <div className="lg-desk lg-studio">
    <header><b className="lg-brand">Lagoon</b>{page==='setup'&&<button disabled={busy} onClick={()=>{show('saved');void run(refreshRooms)}}>Saved games</button>}{page!=='editor'&&<button onClick={()=>show(page==='setup'?'library':'setup')}>{page==='setup'?'Board library':'Game setup'}</button>}</header>
    <main>
    {unreadable&&<p role="alert">Some saves could not be read. Stop the launcher and check your backup before changing saved games.</p>}
    {rooms.some(r=>r.damaged)&&page!=='saved'&&<p role="alert">A save needs recovery. Open Saved games to review the previous copy.</p>}
    {page==='saved'?<SavedGames rooms={rooms} busy={busy} refresh={()=>run(refreshRooms)} open={code=>run(()=>recover(code))}
      manage={async(room,change)=>{
        let result:{freed:number;retained:number}|undefined
        await run(async()=>{
          result=await api<{freed:number;retained:number}>('/api/lagoon/rooms/'+room.code+'/manage','POST',
            {...change,revision:room.revision})??{freed:0,retained:0}
          if(change.action==='delete'){
            localStorage.removeItem('lagoon:host:'+room.code)
            if(localStorage.getItem('lagoon:last')===room.code)localStorage.removeItem('lagoon:last')
          }
          await refreshRooms()
        })
        return result
      }}/>:page==='editor'?<Editor source={editing} busy={busy} save={saveBoard} close={()=>show('library')}/>:page==='library'?<>
      <h1>Board library</h1>
      <div className="lg-split"><section className="lg-panel">
        <div className="lg-line"><b>Friday Night · Sample</b><button onClick={()=>open()}>Use sample</button></div>
        {list.map(b=><div key={b.id} className="lg-line"><div><b>{b.name}</b><p>{b.roundCount} rounds · {b.isOwner?'Mine':'Shared'}</p></div>
          <div className="lg-tools"><button onClick={()=>run(async()=>open(await api(boards+'/'+b.id)))}>Use board</button>
          <button onClick={()=>run(async()=>{const src=await api<EditableBoard>(boards+'/'+b.id);draft(src);editSource(src);show('editor')})}>{b.isOwner?'Edit':'Copy'}</button>
          <button onClick={()=>run(()=>download(b))}>Export ZIP</button>
          {b.isOwner&&<button onClick={()=>{if(confirm('Delete '+b.name+'?'))void run(async()=>{await api(boards+'/'+b.id,'DELETE');if(board?.id===b.id){select(undefined);localStorage.removeItem('lagoon:board')}await refresh()})}}>Delete</button>}</div>
        </div>)}
      </section><section className="lg-panel lg-teal"><small>Content</small><h2>Build a game</h2>
        <p>Save both regular boards and one custom round. Choose how many to play during setup.</p>
        <button className="lg-primary" onClick={()=>{editSource(undefined);show('editor')}}>New board</button>
        <label className="lg-link">Import ZIP<input type="file" hidden accept=".zip" onChange={e=>{
          const file=e.target.files?.[0];e.target.value=''
          if(file)void run(async()=>{const form=new FormData();form.append('file',file);open(await api(boards+'/import','POST',form));await refresh()})
        }}/></label>
        <a className="lg-link" href="/library">Original library & sharing ↗</a>
      </section></div></>:<>
      <div className="lg-line"><div><small>Game setup</small><h1>{board?.name??'Friday Night'}</h1></div>
        <button onClick={()=>show('library')}>Change board</button></div>
      <div className="lg-split">
        <div><div className="lg-panel lg-presets">
          <div className="lg-tools"><b>Rule preset</b><select aria-label="Rule preset" value={preset.id} onChange={e=>apply([...builtins,...custom].find(p=>p.id===e.target.value)!)}>
            {[...builtins,...custom].map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
            {modified&&<><span>Temporary changes</span><button onClick={()=>set(preset.rules)}>Revert</button></>}
            {personal&&<><button disabled={!modified} onClick={()=>change('PUT')}>Update preset</button><button onClick={()=>{if(confirm('Delete '+preset.name+'?'))change('DELETE')}}>Delete preset</button></>}
          </div>
          <details><summary>Save as new preset</summary><div className="lg-tools"><input placeholder="Preset name" value={name} maxLength={60} onChange={e=>rename(e.target.value)}/><button disabled={busy||!name.trim()} onClick={()=>change('POST')}>Save preset</button></div></details>
        </div><Rules r={rules} set={set}/></div>
        <aside className="lg-panel lg-teal"><small>Game summary</small>
          <h2>{rounds.length} rounds{rules.final?' + final':''} · {rounds.reduce((n,r)=>n+(r?r.categories.reduce((a,c)=>a+c.questions.length,0):board?0:short?1:25),0)+(rules.final?1:0)} clues</h2>
          {slots.map(s=><div className="lg-line" key={s.id}><span>{s.id==='final'?'Final':'Round '+s.number}</span><b>{s.id==='final'?'Final wager':roles[s.id]+(s.id==='custom'?' · '+s.format:'')}</b></div>)}
          {!board&&<label className="lg-line">Sample size<select aria-label="Sample size" value={short?'short':'full'} onChange={e=>size(e.target.value==='short')}><option value="full">25 per round</option><option value="short">1 per round</option></select></label>}
          <div className="lg-line"><b>{rules.teams?'Two teams':'Individual'}</b><span>{seconds?seconds+'s to answer':'Answer timer off'}</span></div>
          <div className="lg-line"><b>Next selector</b><span>{rules.picker}</span></div>
          <div className="lg-line"><b>Miss</b><span>{rules.penalty==='none'?'No loss':rules.penalty==='half'?'Half loss':'Full loss'} · {rules.retry?'retry':'end clue'}</span></div>
          <div className="lg-line"><b>Buzzers</b><span>{rules.manualOpen?'Host opens':'With clue'} · {rules.lockout?rules.lockout+' ms lockout':'No lockout'}</span></div>
          <div className="lg-line"><b>Hidden wagers</b><span>{rules.wager?'Enabled':'Disabled'}</span></div>
          <div className="lg-line"><b>Timed entries</b><span>{rules.autoClose?'Auto-close':'Wait for host'}</span></div>
          <p>Guess / written / ranking · {[rules.guessSeconds,rules.writtenSeconds,rules.rankingSeconds].map(s=>s?s+'s':'Off').join(' / ')}</p>
          {issue&&<p>{issue}</p>}
          <button className="lg-primary" disabled={busy||!!issue} onClick={create}>Create room →</button>
          {resumable.length>0&&<details><summary>Saved rooms ({resumable.length})</summary>
            {resumable.map(room=><button key={room.code} className="lg-link" onClick={()=>run(()=>recover(room.code))}>{room.title} · {room.code} · {room.phase}</button>)}
          </details>}
          <a className="lg-link" href="/play/join">Join with a room code</a>
          <p className="lg-note">Upload local media for playback. The host chooses who takes a hidden wager. Final wagers use the written answer timer.</p>
        </aside>
      </div></>}
      {error&&<button className="lg-error" onClick={()=>warn('')}>{error} ×</button>}
    </main></div>
}
