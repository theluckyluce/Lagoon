import type { Category, LibraryCategory, Question, Round } from '@shared/types'

export const id=()=>crypto.randomUUID?.()??crypto.getRandomValues(new Uint32Array(4)).join('-')
export const blank=(value:number):Question=>({id:id(),value,clue:'',response:''})
export const price=(role:Round['role'],i:number)=>(role==='b'?200:100)*(i+1)

export function arrange<T>(items:T[],from:number,to:number){
  if(from<0||to<0||from>=items.length||to>=items.length)return
  items.splice(to,0,items.splice(from,1)[0])
}

export function renumber(r:Round){
  if(r.role!=='custom')r.pointValues=r.pointValues.map((_,i)=>price(r.role,i))
  for(const c of r.categories)c.questions.forEach((q,i)=>q.value=r.pointValues[i])
}

export function emptyColumn(c:Category){
  return !c.libraryId&&/^Category \d+$/.test(c.name)&&c.questions.every(q=>
    !q.kind&&!q.clue&&!q.response&&!q.isDailyDouble&&!q.items&&!q.unit&&
    !q.mediaUrl&&!q.responseMediaUrl&&!q.clueAudioUrl)
}

// Clone every item, including ranking arrays. A game identifies clues by ID.
export function place(r:Round,source:LibraryCategory,index:number,replace:boolean){
  const copy:Category={id:id(),name:source.name,libraryId:source.id,libraryRevision:source.revision,
    questions:structuredClone(source.questions).map(q=>({...q,id:id()}))}
  r.categories.splice(index,replace?1:0,copy)
  while(r.pointValues.length<copy.questions.length){
    const i=r.pointValues.length
    r.pointValues.push(r.role==='custom'?(r.pointValues[i-1]??0)+100:price(r.role,i))
  }
  for(const c of r.categories){
    while(c.questions.length<r.pointValues.length)c.questions.push(blank(r.pointValues[c.questions.length]))
  }
  renumber(r)
}
