import type { Board, Round, Question } from './types.js'
export const kinds = {buzzer:'Buzzer',guess:'Closest Guess',written:'Everyone Answers',ranking:'Rankings'}
export const roles = {a:'Regular A',b:'Regular B',custom:'Custom'}
export function ordered(r:Round) {
  const entries = r.categories.flatMap(c=>c.questions)
  const byId = new Map(entries.map(q=>[q.id,q]))
  const ids = new Set(r.sequence ?? [])
  for(const q of entries) ids.add(q.id)
  return Array.from(ids).map(id=>byId.get(id)).filter((q):q is Question=>!!q)
}
export function questionError(q:Question) {
  if(q.mediaType&&!q.mediaUrl?.trim()||q.responseMediaType&&!q.responseMediaUrl?.trim())return 'Add or remove the empty media link.'
  if(q.unit!==undefined&&typeof q.unit!=='string')return 'Invalid unit.'
  if(q.kind!==undefined && !Object.prototype.hasOwnProperty.call(kinds,q.kind))return 'Unknown question type.'
  if(q.kind==='ranking'){
    const items=q.items
    if(!Array.isArray(items)||items.length<2||items.length>12||items.some(s=>typeof s!=='string'||!s.trim()))
      return 'Use 2–12 items, one per line.'
    if(new Set(items.map(s=>s.trim().toLowerCase())).size!==items.length)return 'Ranking items must be unique.'
  }
  if(q.kind==='guess' && (q.response.length>500||!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d{1,3})?$/i.test(q.response.trim())||!Number.isFinite(Number(q.response))))return 'Enter a finite target number.'
  return ''
}
export function boardError(board:Pick<Board,'name'|'rounds'>,playing=false) {
  if(!board.rounds.length)return 'Add a round.'
  if(!board.name.trim())return 'Name the board.'
  const ids=new Set<string>()
  const used=new Set<string>()
  for(const r of board.rounds){
    if(!r.role||!Object.prototype.hasOwnProperty.call(roles,r.role)||used.has(r.role))return 'Assign a unique role to each round.'
    used.add(r.role)
    const prefix=roles[r.role]+' · '
    if(new Set(r.categories.map(c=>c.name.trim().toLowerCase())).size!==r.categories.length)return prefix+'Use distinct category names.'
    if(!r.categories.length||!r.pointValues.length)return prefix+'Add a category and a row.'
    for(const c of r.categories){
      if(!c.name.trim()||c.questions.length!==r.pointValues.length)return prefix+'Check category names and rows.'
      for(const q of c.questions){
        const label=prefix+c.name+' $'+q.value+' · '
        if(!q.id||q.id.length>128||ids.has(q.id))return label+'Check question IDs.'
        ids.add(q.id)
        if(!Number.isSafeInteger(q.value)||q.value<1||q.value>1000000)return label+'Points must be 1–1,000,000.'
        if(r.role!=='custom'&&q.kind&&q.kind!=='buzzer')return label+'Only custom rounds support this type.'
        const issue=questionError(q)
        if(issue)return label+issue
        if(playing&&(!q.clue.trim()||(!q.response.trim()&&q.kind!=='ranking')))return label+'Fill in the question and answer before hosting.'
      }
    }
    const count=r.categories.reduce((n,c)=>n+c.questions.length,0)
    if(r.sequence!==undefined && (!Array.isArray(r.sequence)||r.sequence.length!==count||new Set(r.sequence).size!==count||ordered(r).some((q,i)=>q.id!==r.sequence![i])))return prefix+'Invalid sequence.'
  }
  return ''
}
