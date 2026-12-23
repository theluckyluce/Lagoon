import {useState} from 'react'
import type {SavedRoom} from '@shared/lagoon'

type Change = {action:'rename'|'archive'|'restore'|'delete'|'repair';title?:string;confirm?:string}
type Props = {
  rooms:SavedRoom[]; busy:boolean; refresh:()=>void; open:(id:string)=>void
  manage:(room:SavedRoom,change:Change)=>Promise<{freed:number;retained:number}|undefined>
}
function size(bytes:number){
  if(bytes<1024)return bytes+' B'
  if(bytes<1024**2)return (bytes/1024).toFixed(1)+' KB'
  return (bytes/1024**2).toFixed(1)+' MB'
}
export default function SavedGames({rooms,busy,refresh,open,manage}:Props){
  const [archived,archive]=useState(false)
  const [query,search]=useState('')
  const [editing,edit]=useState<{room:SavedRoom;action:'rename'|'delete'}>()
  const [text,set]=useState('')
  const [notice,report]=useState('')
  const visible=rooms.filter(r=>!r.damaged&&r.archived===archived&&
    (r.title+' '+r.code).toLowerCase().includes(query.trim().toLowerCase()))
  const media=rooms.reduce((sum,r)=>sum+r.mediaBytes,0)
  async function change(r:SavedRoom,c:Change){
    report('')
    const result=await manage(r,c)
    if(!result)return
    edit(undefined)
    report(c.action==='delete'?'Deleted '+r.code+'. Released '+size(result.freed)+' of media.'+
      (result.retained?' Could not remove '+result.retained+' media copies.':''):
      r.code+({repair:' recovered. Find it under Archived.',rename:' renamed.',archive:' archived.',restore:' restored.'} as const)[c.action])
  }
  return <section className="lg-saved">
    <h1>Saved games</h1>
    <div className="lg-split">
      <section className="lg-panel">
        {rooms.filter(r=>r.damaged).map(r=><div key={r.code} role="alert">
          <h3>{r.title} · {r.code}</h3>
          <p>Unreadable save. The previous copy is from {new Date(r.at).toLocaleString()}. Back up before replacing the damaged file. Recent actions may be missing.</p>
          <div className="lg-tools"><button disabled={busy} onClick={()=>{
            if(confirm('Replace the unreadable save for '+r.code+' with the previous copy and archive it?'))void change(r,{action:'repair'})
          }}>Recover previous copy</button></div>
        </div>)}
        <div className="lg-tools">
          {[false,true].map(a=><button key={String(a)} aria-pressed={a===archived}
            onClick={()=>{archive(a);edit(undefined)}}>{a?'Archived':'Games'} ({rooms.filter(r=>!r.damaged&&r.archived===a).length})</button>)}
          <button disabled={busy} onClick={()=>{edit(undefined);refresh()}}>Refresh</button>
        </div>
        <input className="lg-wide" aria-label="Find a saved game" placeholder="Search by game name or room code"
          value={query} onChange={e=>{search(e.target.value);edit(undefined)}}/>
        <p role="status">{notice}</p>
        {!visible.length&&<p>No matching games.</p>}
        {visible.map(r=><article key={r.code} className="lg-save-row">
          <div className="lg-line"><small>{r.code} · {r.phase}</small><span>{size(r.bytes+r.mediaBytes)}</span></div>
          <h3>{r.title}</h3>
          <p>{new Date(r.at).toLocaleString()} · {r.players} {r.players===1?'player':'players'} · {r.connected} connected</p>
          {!!r.missing&&<p>{r.missing} missing media copies</p>}
          <div className="lg-tools">
            {!archived&&<button disabled={busy} onClick={()=>open(r.code)}>{r.phase==='finished'?'View results':'Open game'}</button>}
            <button disabled={busy||!!r.connected} onClick={()=>{set(r.title);edit({room:r,action:'rename'})}}>Rename</button>
            <button disabled={busy||!!r.connected} onClick={()=>change(r,{action:archived?'restore':'archive'})}>{archived?'Restore':'Archive'}</button>
            {archived&&<button disabled={busy} onClick={()=>{set('');edit({room:r,action:'delete'})}}>Delete</button>}
          </div>
          {editing?.room.code===r.code&&<form onSubmit={e=>{
            e.preventDefault()
            void change(editing.room,editing.action==='delete'?{action:'delete',confirm:text}:{action:'rename',title:text.trim()})
          }}>
            <label>{editing.action==='delete'?'Permanently remove this save and its exclusive media copies. Type '+r.code+' to confirm.':'Saved game name'}
              <input autoFocus required maxLength={editing.action==='delete'?5:80} className="lg-wide" value={text}
                onChange={e=>set(editing.action==='delete'?e.target.value.toUpperCase():e.target.value)}/>
            </label>
            <div className="lg-tools">
              <button disabled={busy||(editing.action==='delete'?text!==r.code:!text.trim())}
                className={editing.action==='delete'?'lg-danger':''}>{editing.action==='delete'?'Delete permanently':'Save name'}</button>
              <button type="button" disabled={busy} onClick={()=>edit(undefined)}>Cancel</button>
            </div>
          </form>}
        </article>)}
      </section>
      <aside className="lg-panel lg-teal">
        <small>Saved game storage</small>
        <h2>{size(rooms.reduce((sum,r)=>sum+r.bytes,media))} total</h2>
        <p>{size(media)} in pinned media across {rooms.length} {rooms.length===1?'game':'games'}, including archives.</p>
        <h3>Keep a game for later</h3>
        <p>Close the host, TV and phone tabs, then refresh. Archive keeps scores and media and blocks joining until restored.</p>
        <h3>Free space</h3>
        <p>Back up first. Only archived games can be deleted. Boards, original uploads and presets stay in the library.</p>
      </aside>
    </div>
  </section>
}
