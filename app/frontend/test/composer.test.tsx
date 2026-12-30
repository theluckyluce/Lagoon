import test from 'node:test'
import assert from 'node:assert/strict'
import {arrange,blank,emptyColumn,place,renumber} from '../src/lagoon/composer'
import type {Round,LibraryCategory} from '../../backend/src/shared/types'

function round(role:Round['role']):Round{
  return {role,id:'round',pointValues:[175],categories:[{name:'Category 1',id:'start',questions:[blank(175)]}]}
}
function example():LibraryCategory{
  return {id:'library',name:'Cities',revision:'r1',questions:Array.from({length:5},(_,i)=>({
    ...blank(999),clue:String(i+1),response:'A'+i,clueAudioUrl:'/media/test.wav',isDailyDouble:i===2
  }))}
}

test('Moving any regular question shifts intervening clues with their media, answers and wager flags',()=>{
  for(const role of ['a','b'] as const)for(let from=0;from<5;from++)for(let to=0;to<5;to++){
    const r=round(role), source=example()
    place(r,source,0,true)
    const questions=r.categories[0].questions
    const before=structuredClone(questions)
    arrange(questions,from,to)
    renumber(r)
    assert.equal(questions[to].clue,String(from+1))
    assert.deepEqual(questions.filter((_,i)=>i!==to).map(q=>q.id),before.filter((_,i)=>i!==from).map(q=>q.id))
    questions.forEach((q,i)=>{
      const value=(i+1)*(role==='a'?100:200)
      assert.deepEqual(q,{...before.find(t=>t.id===q.id),value})
    })
  }
})
test('Independent copies keep their own IDs, rankings, row values and source revision',()=>{
  const r=round('custom'), source=example()
  source.questions[0].items=['A','B']
  place(r,source,0,true)
  place(r,source,1,false)
  const [a,b]=r.categories
  a.questions[0].items![0]='edited'
  assert.equal(b.questions[0].items![0],'A')
  assert.equal(source.questions[0].items![0],'A')
  assert.equal(a.libraryRevision,'r1')
  assert.notEqual(a.id,b.id)
  assert.equal(new Set([...source.questions,...a.questions,...b.questions].map(q=>q.id)).size,15)
  arrange(a.questions,0,3)
  renumber(r)
  assert.deepEqual(a.questions.map(q=>q.value),[175,275,375,475,575])
})
test('Growing a short board preserves existing clues and never treats media or library copies as blank',()=>{
  const r=round('b'), c=r.categories[0]
  assert(emptyColumn(c))
  c.questions[0].responseMediaUrl='/media/image.png'
  assert(!emptyColumn(c))
  place(r,example(),0,false)
  assert.equal(r.categories[1],c)
  assert.equal(c.questions[0].responseMediaUrl,'/media/image.png')
  assert.deepEqual(c.questions.map(q=>q.value),[200,400,600,800,1000])
  assert(!emptyColumn({...c,libraryId:'saved',questions:[blank(100)]}))
})
