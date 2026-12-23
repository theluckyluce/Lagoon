import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classic, type Command, type Settings } from '../src/shared/lagoon.js'
import { act,createGame,join,project } from '../src/lagoon/game.js'

function setup(options:Partial<Settings>={}){
  const g=createGame('ABCDE',{...classic,...options},true)
  const clue=g.boards.a[0]
  clue.source={id:clue.id,clue:clue.prompt,value:clue.value,response:clue.answer,
    mediaType:'video',mediaUrl:'video.webm',responseMediaType:'image',responseMediaUrl:'answer.png',
    clueAudioUrl:'recording.wav',openBuzzersAfterAudio:true}
  for(const name of ['One','Two','Three','Four'])join(g,name)
  const [a,b,c,d]=g.players.map(p=>p.id)
  const send=(action:Command['action'],actor='host',now=0,extra:Partial<Command>={})=>
    act(g,actor,{id:crypto.randomUUID(),attempt:g.attempt,action,tile:clue.id,playback:g.playback,...extra},now)
  send('start');send('pick');send('reveal')
  return {g,a,b,c,d,send}
}

test('replay invalidates delayed recording callbacks and only the TV can finish a recording',()=>{
  const {g,a,send}=setup()
  const playback=g.playback
  send('replay')
  assert.throws(()=>send('ended','tv',100,{playback}))
  assert.throws(()=>send('ended',a))
  assert.throws(()=>send('ended','host'))
  assert.equal(g.phase,'reading')
  send('ended','tv',200)
  assert.equal(g.phase,'open')
  assert.throws(()=>send('ended','tv',300))
  send('buzz',a,400)
  assert.throws(()=>send('replay'))
  assert.equal(g.winner,a)
})

test('personal lockout, manual opening, repeat attempts, discussion and team exclusion',()=>{
  const {g,a,b,c,d,send}=setup({teams:true,manualOpen:true,repeat:true,reactions:true})
  send('early',a,100)
  assert.throws(()=>send('ended','tv',110))
  send('open','host',150)
  assert.throws(()=>send('buzz',a,210))
  send('buzz',c,215)
  assert.equal(project(g,'tv').reaction,65)
  assert.equal(g.deadline,15215)
  send('wrong','host',17000)
  assert.deepEqual(g.excluded,[a,c])
  assert.throws(()=>send('buzz',a,17100))
  send('buzz',b,17200);send('wrong','host',17300)
  assert.deepEqual(g.excluded,[b,d])
  send('buzz',a,17500)
  assert.equal(g.winner,a)
})

test('pause, hidden payloads, stale callback after retry, undo and deliberate answer reveal',()=>{
  const {g,a,b,send}=setup()
  send('open')
  assert.equal(project(g,'tv').media?.url,'video.webm')
  assert(!project(g,'phone',a).media)
  send('buzz',a)
  const saved=g.attempt
  const position={main:3.3,voice:2,voiceDone:true}
  const hidden=project(g,'tv')
  assert(!hidden.media&&!hidden.voice&&!hidden.prompt&&!hidden.solution)
  assert.throws(()=>send('position',a,0,{position}))
  send('position','tv',10,{position})
  send('wrong','host',300)
  assert.deepEqual(project(g,'tv').position,position)
  send('buzz',b,500)
  assert.throws(()=>send('position','tv',501,{position,attempt:saved}))
  send('position','tv',502,{position:{...position,main:4}})
  send('right','host',700)
  assert(!project(g,'tv').answer&&!project(g,'tv').solution)
  send('showAnswer')
  assert.equal(project(g,'tv').solution?.url,'answer.png')
  assert(!project(g,'phone',b).solution)
  send('undo','host',1000)
  assert.equal(g.phase,'answering')
  assert.equal(g.position?.main,4)
  assert(!project(g,'tv').answer)
  assert.equal(g.winner,b)
})

test('end on miss, floors, correction permissions and shared actual delta',()=>{
  const {g,a,send}=setup({teams:true,retry:false,negative:false,autoReveal:true})
  send('open');send('buzz',a);send('wrong')
  assert.equal(g.phase,'resolved')
  assert(project(g,'tv').answer)
  assert.deepEqual(g.players.map(p=>p.score),[0,0,0,0])
  assert.throws(()=>send('correctScore',a,0,{tile:a,amount:10}))
  send('correctScore','host',1,{tile:a,amount:100})
  send('correctScore','host',2,{tile:a,amount:-500})
  assert.deepEqual(g.changes?.map(c=>c.delta),[100,-100])
  assert.deepEqual(g.players.map(p=>p.score),[0,0,0,0])
  assert.throws(()=>send('undo'))
  const locked=setup({adjustments:false,penalty:'none',retry:false})
  locked.send('open');locked.send('buzz',locked.a);locked.send('wrong')
  assert.equal(locked.g.players[0].score,0)
  assert.throws(()=>locked.send('correctScore','host',0,{tile:locked.a,amount:100}))
})
