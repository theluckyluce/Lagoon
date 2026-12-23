import {test} from 'node:test'
import assert from 'node:assert/strict'
import {act,createGame,join,project} from '../src/lagoon/game.js'
import {classic,type Action,type Settings} from '../src/shared/lagoon.js'

function room(options:Partial<Settings>={}){
  const game=createGame('ABCDE',{...classic,...options},true)
  for(const name of ['Ana','Bo','Cal'])join(game,name)
  const [a,b,c]=game.players.map(p=>p.id)
  const view=()=>project(game,'host')
  const send=(action:Action,actor='host',tile?:string)=>
    act(game,actor,{action,id:crypto.randomUUID(),attempt:game.attempt,tile})
  const open=()=>{send('pick','host',view().board[0].id);send('reveal')}
  send('start')
  return {game,a,b,c,view,send,open}
}

test('host chooses by default, sound is TV only, standings are private-clue safe and host paced',()=>{
  const {game,a,b,view,send,open}=room({volume:25,scoreboard:false})
  assert.equal(view().selector,'Host')
  assert.deepEqual(project(game,'tv').effects,{volume:25})
  assert.equal(project(game,'phone',a).effects,undefined)
  open();send('buzz',b);send('right');send('advance')
  const tv=project(game,'tv')
  assert.equal(tv.phase,'standings')
  assert(!tv.active&&!tv.answer&&!tv.prompt&&!tv.selector)
  assert.throws(()=>send('advance',a))
  assert.throws(()=>send('pick','host',game.boards.b[0].id))
  send('advance')
  assert.equal(view().selector,'Host')
  assert.equal(view().slot.id,'b')
})

test('last correct follows the corrected ruling and survives a pass',()=>{
  const {game,a,b,view,open,send}=room({picker:'Last correct',standings:false,sound:false})
  assert.equal(view().selector,'Host')
  assert.equal(project(game,'tv').effects,undefined)
  open();send('buzz',a);send('right');send('undo');send('wrong')
  send('buzz',b);send('right');send('advance')
  assert.equal(view().selector,'Bo')
  open();send('pass');send('advance')
  assert.equal(project(JSON.parse(JSON.stringify(game)),'tv').selector,'Bo')
})

test('lowest uses roster order for ties and updates after a miss',()=>{
  const {a,b,view,open,send}=room({picker:'Lowest score',standings:false})
  assert.equal(view().selector,'Ana')
  open();send('buzz',b);send('wrong');send('buzz',a);send('right');send('advance')
  assert.equal(view().selector,'Bo')
})

test('each team gets one turn, including across standings and cancelled previews',()=>{
  const {view,send,open}=room({teams:true,picker:'Take turns'})
  assert.equal(view().selector,'Reef')
  send('pick','host',view().board[0].id);send('cancel')
  assert.equal(view().selector,'Reef')
  for(const name of ['Coral','Reef']){
    open();send('pass');send('advance');send('advance')
    assert.equal(view().selector,name)
  }
})

test('sequence TV preview contains only category and points until announcement',()=>{
  const {game,a,view,send,open}=room({format:'sequence',regular:1,standings:false})
  open();send('pass');send('advance')
  const {category,value,id}=view().board[0]
  send('pick','host',id)
  const tv=project(game,'tv')
  assert.deepEqual(tv.upcoming,{category,value})
  assert.deepEqual(tv.board,[])
  assert(!tv.active&&!tv.kind&&!tv.disclosed&&!tv.prompt&&!tv.answer&&!tv.selector)
  assert.equal(project(game,'phone',a).upcoming,undefined)
  send('announce')
  assert.equal(project(game,'tv').disclosed,'Buzzer')
  send('reveal')
  assert.equal(project(game,'tv').upcoming,undefined)
})
