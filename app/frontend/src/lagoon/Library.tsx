import { useEffect, useRef, useState, type DragEvent } from 'react'
import type { Category, LibraryCategory, Question } from '@shared/types'
import { hostFetch } from '../lib/hostAuth'
import { api } from './studioApi'
import { arrange, blank } from './composer'
import Fields from './Fields'

const path='/api/boards/categories'
const fresh=():LibraryCategory=>({id:'',revision:'',name:'',questions:Array.from({length:5},(_,i)=>blank(100*(i+1)))})
const message=(e:unknown)=>e instanceof Error?e.message:'Could not connect to your library.'

export default function Library({selected,columns,locked,add,drag,stop,linked}:{
  selected:Category;columns:Category[];locked:boolean;add:(c:LibraryCategory)=>void
  drag:(e:DragEvent,c:LibraryCategory)=>void;stop:()=>void
  linked:(id:string,c:LibraryCategory)=>void
}){
  const [list,setList]=useState<LibraryCategory[]>([])
  const [filter,search]=useState('')
  const [item,open]=useState<LibraryCategory>()
  const [error,warn]=useState('')
  const [offline,connection]=useState(false)
  const [status,notify]=useState('')
  const [working,work]=useState(false)
  const [uploads,count]=useState(0)
  const [changed,dirty]=useState(false)
  const dialog=useRef<HTMLDialogElement>(null)
  const serial=useRef(0)
  const blocked=working||locked||uploads>0
  useEffect(()=>{
    let pending=false
    async function refresh(){
      if(document.hidden||pending)return
      pending=true
      const token=++serial.current
      try{
        const data=await api<LibraryCategory[]>(path)
        if(token===serial.current){setList(data);connection(false)}
      }catch{if(token===serial.current)connection(true)}
      finally{pending=false}
    }
    void refresh()
    const timer=setInterval(refresh,3500)
    window.addEventListener('focus',refresh)
    return ()=>{++serial.current;clearInterval(timer);window.removeEventListener('focus',refresh)}
  },[])
  useEffect(()=>{
    if(item){
      dialog.current?.showModal()
      dialog.current?.querySelector('input')?.focus()
      dialog.current?.scrollTo(0,0)
    }else dialog.current?.close()
  },[item?.id])
  useEffect(()=>{
    if(!changed&&!uploads)return
    function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[changed,uploads])
  async function run(fn:()=>Promise<void>){
    work(true);warn('');notify('')
    try{await fn()}catch(e){warn(message(e))}finally{work(false)}
  }
  function show(c?:LibraryCategory){
    warn('');dirty(false);open(c)
  }
  function dismiss(){
    if(!blocked&&(!changed||confirm('Discard unsaved category changes?')))show()
  }
  function change(fn:(c:LibraryCategory)=>void){
    dirty(true)
    open(old=>{const next=structuredClone(old!);fn(next);return next})
  }
  function patch(i:number,fields:Partial<Question>){
    change(c=>Object.assign(c.questions[i],fields))
  }
  function publish(c:Category,original?:LibraryCategory,again=false,remove=false){
    if(remove&&!confirm('Delete “'+c.name+'” from the library? Board copies will stay.'))return
    if(original&&!remove&&!item&&!confirm('Replace “'+original.name+'” in the library with this column? '+
      (selected.libraryRevision!==original.revision?'The library may have changed since this copy was made. ':'')+
      'Other boards keep their own copies.'))return
    void run(async()=>{
      const next=await api<LibraryCategory[]>(path+(original?'/'+original.id:''),remove?'DELETE':original?'PUT':'POST',remove?undefined:c,original?.revision)
      ++serial.current;setList(next);connection(false)
      if(!item&&!remove){
        const saved=original?next.find(t=>t.id===original.id)!:next[next.length-1]
        linked(c.id,saved)
      }
      notify((remove?'Removed ':'Saved ')+c.name)
      search('')
      show(again?fresh():undefined)
      if(again){dialog.current?.scrollTo(0,0);dialog.current?.querySelector('input')?.focus()}
    })
  }
  async function download(){
    const res=await hostFetch(path+'/export')
    if(!res.ok)throw Error((await res.json().catch(()=>null))?.error??'Could not export the library.')
    const link=document.createElement('a')
    link.href=URL.createObjectURL(await res.blob());link.download='Lagoon-categories.zip';link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
  async function upload(file:File){
    const body=new FormData()
    body.append('file',file)
    const result=await api<{count:number}>(path+'/import','POST',body)
    notify('Imported '+result.count+'. Matching names get a number.')
    search('')
    const data=await api<LibraryCategory[]>(path)
    ++serial.current;setList(data);connection(false)
  }
  const visible=list.filter(c=>c.name.toLowerCase().includes(filter.trim().toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}))
  const original=list.find(c=>c.id===selected.libraryId)??list.find(c=>c.name.toLowerCase()===selected.name.trim().toLowerCase())
  const feedback=error?<p role="alert">{error}</p>:status?<p role="status">{status}</p>:null
  return <aside className="shelf">
    <div className="bar"><h2>Categories</h2><b>{list.length}</b></div>
    <input type="search" aria-label="Search categories" placeholder="Search categories" value={filter} onChange={e=>search(e.target.value)}/>
    <button className="solid" disabled={blocked} onClick={()=>{notify('');show(fresh())}}>+ New category</button>
    {offline&&<p role="alert">Library offline. Retrying…</p>}
    {!item&&feedback}
    <div className="shelf-list">
      {!visible.length&&<p>{list.length?'No matches.':'Build your library here, then drag a category onto any board.'}</p>}
      {visible.map(c=>{
        const used=columns.some(a=>a.libraryId===c.id)
        const ready=c.questions.filter(q=>q.clue.trim()&&(q.response.trim()||q.kind==='ranking')).length
        return <div key={c.id} className="shelf-card" draggable={!blocked} onDragStart={e=>drag(e,c)} onDragEnd={stop}>
          <span aria-hidden="true">⠿</span>
          <button disabled={blocked} aria-label={'Edit '+c.name} onClick={()=>{notify('');show(structuredClone(c))}}>
            {c.name}<span>{ready}/{c.questions.length} ready{used?' · On board':''}</span></button>
          <button disabled={blocked} title="Add a copy to this round" aria-label={'Add '+c.name} onClick={()=>add(c)}>+</button>
        </div>
      })}
    </div>
    <div className="shelf-actions">
      <small>Selected column</small>
      <button disabled={blocked||!selected.name.trim()} onClick={()=>publish(selected,original)}>{original?'Update library':'Save to library'}</button>
      {original&&original.name!==selected.name&&<button disabled={blocked} onClick={()=>publish(selected)}>Save as new</button>}
      <div className="bar">
        <button disabled={blocked||!list.length} onClick={()=>void run(download)}>Export ZIP</button>
        <button disabled={blocked} onClick={()=>document.getElementById('category-import')?.click()}>Import ZIP</button>
        <input hidden id="category-import" type="file" accept=".zip" onChange={e=>{
          const file=e.target.files?.[0];e.target.value=''
          if(file)void run(()=>upload(file))
        }}/>
      </div>
    </div>
    <dialog ref={dialog} onCancel={e=>{e.preventDefault();dismiss()}} aria-label="Category editor">
      {item&&<>
        <div className="bar"><h2>{item.id?'Edit category':'New category'}</h2><button disabled={blocked} onClick={dismiss}>Cancel</button></div>
        <input className="lg-wide" aria-label="Category name" placeholder="Category name" maxLength={160} value={item.name} onChange={e=>change(c=>c.name=e.target.value)}/>
        <p>Start with the easiest question. Each board assigns its own points.</p>
        <fieldset disabled={working}>
          {item.questions.map((q,i)=><div className="lg-inspector pair" key={q.id}>
            <div className="bar"><small>Question {i+1}</small>
              <button disabled={blocked||!i} aria-label={'Move question '+(i+1)+' up'} onClick={()=>change(c=>arrange(c.questions,i,i-1))}>↑</button>
              <button disabled={blocked||i===item.questions.length-1} aria-label={'Move question '+(i+1)+' down'} onClick={()=>change(c=>arrange(c.questions,i,i+1))}>↓</button>
            </div>
            <Fields q={q} custom={!!q.kind&&q.kind!=='buzzer'} patch={fields=>patch(i,fields)} media={{disabled:blocked,onUploadingChange:on=>count(n=>n+(on?1:-1))}}/>
          </div>)}
        </fieldset>
        <footer>{feedback}<div className="bar">
          {item.id?<button className="remove" disabled={blocked} onClick={()=>publish(item,item,false,true)}>Delete category</button>:
            <button disabled={blocked||!item.name.trim()} onClick={()=>publish(item,undefined,true)}>Save & next</button>}
          <button className="solid" disabled={blocked||!item.name.trim()} onClick={()=>publish(item,item.id?item:undefined)}>Save category</button>
        </div></footer>
      </>}
    </dialog>
  </aside>
}
