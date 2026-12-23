import {test} from 'node:test'
import assert from 'node:assert/strict'
import {act,createGame,join,project,type Game} from '../src/lagoon/game.js'
import {classic,type Action,type Command} from '../src/shared/lagoon.js'

function send(g:Game,action:Action,actor='host',fields:Partial<Command>={}){
  return act(g,actor,{id:crypto.randomUUID(),attempt:g.attempt,action,playback:g.playback,...fields},1000)
}
function room(){
  const g=createGame('ABCDE',{...classic,late:true,regular:1,standings:false},true)
  join(g,'Ana')
  send(g,'start')
  return g
}
function pick(g:Game){
  send(g,'pick','host',{tile:project(g,'host').board.find(t=>!g.played.includes(t.id))!.id})
  send(g,'reveal')
}
test('registration closes on the last reveal even before the host finishes a negative game',()=>{
  const g=room()
  const a=g.players[0].id
  for(let i=0;i<2;i++){
    pick(g)
    if(i===1)assert.throws(()=>join(g,'Late'),/Registration closed/)
    send(g,'buzz',a);send(g,'wrong')
    if(i===0)send(g,'advance')
  }
  assert.throws(()=>join(g,'Late'),/Registration closed/)
  send(g,'advance')
  assert.equal(g.phase,'finished')
  assert.deepEqual(g.players.map(p=>p.score),[-1200])
})

test('late arrivals wait for the next collection and can submit there',()=>{
  const g=room()
  pick(g);send(g,'pass');send(g,'advance')
  const q=g.boards.custom[0]
  q.source={id:q.id,clue:q.prompt,value:q.value,response:q.answer,kind:'written'}
  g.boards.custom.push({...q,id:'second'})
  pick(g)
  join(g,'Late')
  const b=g.players[1].id
  assert(!project(g,'phone',b).input?.mine)
  assert.throws(()=>send(g,'submit',b,{entry:'x'}))
  send(g,'close');send(g,'score');send(g,'continue')
  pick(g);send(g,'submit',b,{entry:'x'})
  assert(project(g,'phone',b).input?.mine?.locked)
})

for(const exact of [true,false])test('media checkpoint survives a buzz and restart with exact report '+exact,()=>{
  const g=room()
  join(g,'Bo')
  const q=g.boards.a[0]
  q.source={id:q.id,clue:q.prompt,value:q.value,response:q.answer,mediaType:'video',mediaUrl:'video.webm'}
  pick(g)
  send(g,'progress','tv',{position:{main:8,voice:0}})
  send(g,'buzz',g.players[0].id)
  assert(!project(g,'tv').position)
  if(exact)send(g,'position','tv',{position:{main:8.7,voice:0}})
  const saved:Game=JSON.parse(JSON.stringify(g))
  saved.paused=true
  send(saved,'resume');send(saved,'wrong')
  assert.equal(project(saved,'tv').position?.main,exact?8.7:8)
  send(saved,'undo');send(saved,'wrong')
  assert.equal(saved.position?.main,exact?8.7:8)
  send(saved,'replay')
  assert(!saved.position&&!saved.fallback)
})
