import { test } from 'node:test'
import assert from 'node:assert/strict'
import { schedule, type Action } from '../src/shared/lagoon.js'
import { act,createGame,join,project } from '../src/lagoon/game.js'

for(const regular of [1,2] as const) for(const format of ['board','sequence'] as const) for(const final of [true,false]){
  test('schedule '+[regular,format,final].join('/'),()=>{
    const result=schedule({regular,format,final,seconds:10})
    assert.deepEqual(result.map(r=>r.id),['a',...(regular===2?['b']:[]),'custom',...(final?['final']:[])])
    assert.equal(result[regular].format,format)
    assert.equal(result[regular].number,regular+1)
  })
}
function game(){
  const g=createGame('ABCDE',{regular:1,format:'sequence',seconds:10,final:false},true)
  join(g,'Bea')
  join(g,'Alex')
  const [a,b]=g.players.map(p=>p.id)
  const send=(action:Action,actor='host',now=0,attempt=g.attempt,id:string=crypto.randomUUID())=>
    act(g,actor,{action,id,attempt,tile:g.boards[schedule(g.rules)[g.cursor].id][0].id},now)
  send('start')
  send('pick')
  return {g,a,b,send}
}
test('preview, broadcast and rejoin projections restrict private content',()=>{
  const {g,a,send}=game()
  for (const role of ['phone','tv'] as const){
    const view=project(g,role)
    assert.equal(view.phase,'board')
    assert(!view.active && !view.prompt && !view.answer && !view.tvKey)
    for(const secret of [g.hostKey,g.tvKey,g.keys[a],g.boards.a[0].answer,g.boards.a[0].prompt])
      assert(!JSON.stringify(view).includes(secret))
  }
  assert.throws(()=>send('reveal',a))
  send('reveal')
  assert.equal(project(g,'tv').prompt,g.boards.a[0].prompt)
  assert(!project(g,'phone',a).prompt)
  send('buzz',a)
  assert(!project(g,'tv').prompt)
  assert.equal(project(g,'host').answer,g.boards.a[0].answer)
})
test('one winner, late ruling, stale taps, reconnect and exact undo',()=>{
  const {g,a,b,send}=game()
  send('reveal')
  const open=g.attempt
  send('buzz',a,200)
  assert.throws(()=>send('buzz',b,201,open))
  assert.equal(project(g,'tv',10201).phase,'answering')
  const turn=g.attempt
  send('wrong','host',12000,turn,'once')
  assert.equal(send('wrong','host',12001,turn,'once'),false)
  assert.equal(g.players[0].score,-300)
  assert.throws(()=>send('buzz',b,12002,open))
  assert.throws(()=>send('buzz',a))
  send('buzz',b,13000)
  send('right','host',14000)
  send('undo','host',16000)
  assert.equal(g.deadline,25000)
  assert.deepEqual(g.excluded,[a])
  assert.equal(g.winner,b)
  assert.equal(g.players[1].score,0)
  assert.deepEqual(g.played,[])
  send('right','host',19000)
  send('advance')
  assert.equal(g.phase,'standings')
  send('advance')
  assert.equal(project(g,'host').slot.id,'custom')
  assert.equal(project(g,'host').board[0].value,900)
  assert.deepEqual(g.players.map(p=>p.score),[-300,300])
})
test('all misses close once, undo restores last contestant even after disk serialization',()=>{
  const {g,a,b,send}=game()
  send('reveal'); send('buzz',a); send('wrong'); send('buzz',b); send('wrong')
  assert.equal(g.phase,'resolved')
  const saved=JSON.parse(JSON.stringify(g))
  act(saved,'host',{id:'undo',attempt:saved.attempt,action:'undo'})
  assert.equal(saved.winner,b)
  assert.deepEqual(saved.excluded,[a])
  assert.equal(saved.last,'Bea −$300')
  assert.equal(saved.players[1].score,0)
})
