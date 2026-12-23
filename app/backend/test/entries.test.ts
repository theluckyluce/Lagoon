import {test} from 'node:test'
import assert from 'node:assert/strict'
import {act,createGame,expire,join,project} from '../src/lagoon/game.js'
import {classic,type Action,type Command,type Settings} from '../src/shared/lagoon.js'
import type {Board,Question} from '../src/shared/types.js'

for(const regular of [1,2] as const)for(const wager of [false,true])for(const final of [false,true]){
  test('complete schedule '+JSON.stringify({regular,wager,final}),()=>{
    const source:Board={id:'board',name:'Schedule',createdAt:'',updatedAt:'',
      finalJeopardy:{category:'Final',clue:'Final question',response:'End'},
      rounds:(['a','b','custom'] as const).map(role=>({id:role,role,pointValues:[200],
        categories:[{id:role,name:'Category',questions:[{id:role,clue:'Question',value:200,
          kind:role==='custom'?'written':'buzzer',response:'Yes',isDailyDouble:role==='a'}]}]}))}
    const g=createGame('ABCDE',{...classic,regular,wager,final},false,source)
    join(g,'Ada');join(g,'Ben')
    const [a,b]=g.players.map(p=>p.id)
    const send=(action:Action,actor='host',tile?:string,entry?:string)=>
      act(g,actor,{id:crypto.randomUUID(),action,attempt:g.attempt,tile,entry})
    for(const id of ['a',...(regular===2?['b']:[]),'custom']){
      if(id==='a')send('start')
      assert.equal(project(g,'host').slot.id,id)
      send('pick','host',id)
      send('reveal','host',a)
      if(id==='a'&&wager){
        send('submit',a,undefined,'50');send('close');send('reveal');send('judgeYes')
      }else if(id==='custom'){
        send('submit',b,undefined,'Yes');send('close');send('score')
      }else{send('buzz',a);send('right')}
      send('advance')
      if(id!=='custom'||final){
        assert.equal(g.phase,'standings')
        send('advance')
      }
    }
    if(final){
      send('reveal')
      send('submit',a,undefined,'40');send('submit',b,undefined,'30')
      send('close');send('reveal');send('submit',b,undefined,'End');send('close')
      send('expose','host',a);send('judgeNo')
      send('expose','host',b);send('judgeYes')
      send('advance')
    }
    assert.equal(g.phase,'finished')
    assert.deepEqual(g.players.map(p=>p.score),[(wager?50:200)+(regular-1)*200-(final?40:0),final?230:200])
  })
}

for(const mode of ['wait','auto','off'])test('before, at and after zero under '+mode,()=>{
  const {send,g,a,b,c,d}=game('written',{autoClose:mode==='auto',writtenSeconds:mode==='off'?0:5})
  send('reveal')
  assert.equal(g.deadline,mode==='off'?undefined:5001)
  send('submit',a,{entry:'Yes'},5000)
  for(const [id,now] of [[b,5001],[c,5002]] as const){
    const submit=()=>send('submit',id,{entry:'Yes'},now)
    if(mode==='auto')assert.throws(submit)
    else submit()
  }
  send('close')
  assert.throws(()=>send('submit',d,{entry:'Yes'},5003))
})

function game(kind:Question['kind'],settings:Partial<Settings>={}){
  const source:Board={id:'board',name:'Test',createdAt:'',updatedAt:'',
    finalJeopardy:{category:'Final category',clue:'Final secret',response:'End'},
    rounds:(['a','custom'] as const).map(role=>({id:role,role,pointValues:[200],
      categories:[{id:role,name:'Category',questions:[{id:role,clue:'Secret',value:200,
        kind:role==='a'?'buzzer':kind,response:kind==='guess'?'0.3':'Yes\nY',isDailyDouble:role==='a',
        items:['First','Second','Last']}]}]}))}
  const g=createGame('ABCDE',{...classic,regular:1,standings:false,...settings},false,source)
  for(const name of ['Ada','Al','Jo','Tim'])join(g,name)
  const [a,b,c,d]=g.players.map(p=>p.id)
  const send=(action:Action,actor='host',args:Partial<Command>={},now=1)=>
    act(g,actor,{id:crypto.randomUUID(),action,attempt:g.attempt,...args},now)
  const view=(p:string)=>project(g,'phone',p)
  send('start');send('pick','host',{tile:'a'})
  if(!settings.wager){
    send('reveal');send('buzz',a);send('right');send('advance')
    send('pick','host',{tile:'custom'})
  }
  return {g,send,view,a,b,c,d}
}

test('exact ties, omitted guesses, private drafts, duplicate locks and soft deadline',()=>{
  const {g,a,b,c,d,send,view}=game('guess',{guessSeconds:5})
  assert(!project(g,'tv').kind&&!view(a).input)
  send('announce')
  assert.equal(project(g,'tv').disclosed,'Closest Guess')
  send('reveal')
  const opening=g.attempt
  send('draft',a,{entry:'0.199'})
  assert.equal(view(a).input?.mine?.value,'0.199')
  assert(!JSON.stringify(view(b)).includes('0.199'))
  assert(!project(g,'host').input?.rows)
  assert(!expire(g,5010))
  assert.throws(()=>send('submit',a,{entry:'Infinity'}))
  assert.throws(()=>send('submit',a,{entry:' '}))
  send('submit',a,{entry:'0.2',id:'once'},6000)
  assert(!send('submit',a,{entry:'0.2',id:'once'},6001))
  assert.throws(()=>send('submit',a,{entry:'1'}))
  assert.throws(()=>send('draft',a,{entry:'1'}))
  send('submit',b,{entry:'0.4',attempt:opening},6002)
  send('submit',c,{entry:'3'},6003)
  send('close')
  assert.throws(()=>send('submit',d,{entry:'0.3'}))
  assert(!project(g,'tv').input?.rows)
  assert.deepEqual(project(g,'host').input?.rows?.map(r=>r.correct),[true,true,false,undefined])
  send('score')
  assert.deepEqual(g.players.map(p=>p.score),[400,200,0,0])
  assert.throws(()=>send('score'))
})

test('timer boundary rejects a late response before callback and never advances to scoring',()=>{
  const {g,send,a,b}=game('written',{autoClose:true,writtenSeconds:5})
  send('reveal')
  send('submit',a,{entry:'Y'},5000)
  assert.throws(()=>send('submit',b,{entry:'Yes'},5001))
  assert(expire(g,5001))
  assert(!expire(g,6000))
  assert.equal(g.phase,'review')
  assert.equal(g.players[0].score,200)
  send('flip','host',{tile:a});send('score')
  assert.equal(g.players[0].score,200)
})

test('rankings reject missing, repeated and foreign IDs and use opaque choices with no timer',()=>{
  const {g,a,b,c,send,view}=game('ranking',{rankingSeconds:0,autoClose:true,format:'sequence'})
  send('reveal')
  assert(!g.deadline&&!expire(g,999999))
  const items=view(a).input!.mine!.choices!
  const ids=['First','Second','Last'].map(label=>items.find(x=>x.label===label)!.id)
  assert(ids.every(id=>id.length===36))
  assert(!JSON.stringify(view(a)).includes('solution'))
  assert(!view(a).prompt)
  for(const entry of [ids.slice(0,2),[ids[0],ids[0],ids[1]],[...ids.slice(1),'X'],'First'])
    assert.throws(()=>send('submit',a,{entry}))
  send('submit',a,{entry:ids})
  send('submit',b,{entry:[...ids].reverse()})
  send('draft',c,{entry:ids})
  send('close');send('score')
  assert.deepEqual(g.players.map(p=>p.score),[400,0,0,0])
})

test('captain handoff preserves drafts, locked entries, and shared score',()=>{
  const {g,a,c,send,view}=game('written',{teams:true})
  send('reveal')
  assert.throws(()=>send('submit',c,{entry:'Yes'}))
  send('draft',a,{entry:'Yes'})
  send('captain','host',{tile:c})
  assert.equal(view(c).input?.mine?.value,'Yes')
  assert(!view(a).input?.mine?.value)
  send('submit',c,{entry:'Yes'})
  send('captain','host',{tile:a})
  assert(view(a).input?.mine?.locked)
  assert.throws(()=>send('submit',a,{entry:'No'}))
  send('close');send('score')
  assert.deepEqual(g.players.map(p=>p.score),[400,0,400,0])
})

test('hidden wager allows only the selecting team and keeps stakes private until judged',()=>{
  const {g,a,b,c,send,view}=game('written',{teams:true,wager:true})
  send('reveal','host',{tile:'Reef'})
  assert(!view(b).input?.mine&&!project(g,'tv').prompt)
  assert.throws(()=>send('submit',c,{entry:'50'}))
  assert.throws(()=>send('submit',a,{entry:'201'}))
  assert.throws(()=>send('submit',a,{entry:'1.2'}))
  send('submit',a,{entry:'183'})
  send('close')
  assert.equal(project(g,'tv').input?.rows,undefined)
  assert.equal(project(g,'phone',b).input?.publicRow,undefined)
  send('reveal')
  assert.equal(project(g,'tv').prompt,'Secret')
  send('judgeNo')
  assert.deepEqual(g.players.map(p=>p.score),[-183,0,-183,0])
  send('undo');send('judgeYes')
  assert.deepEqual(g.players.map(p=>p.score),[183,0,183,0])
})

test('final locks zero scores, reveals one entry at a time and restores an individual ruling',()=>{
  const {g,send,a,b}=game('written',{final:true})
  send('reveal');send('close');send('score');send('advance')
  assert(!project(g,'tv').active)
  send('reveal')
  assert.equal(project(g,'tv').active?.category,'Final category')
  assert(!project(g,'tv').prompt)
  assert.throws(()=>send('submit',b,{entry:'1'}))
  assert.throws(()=>send('submit',a,{entry:'201'}))
  send('submit',a,{entry:'129'});send('close');send('reveal')
  send('submit',a,{entry:'End'});send('submit',b,{entry:'Pacific'})
  send('close')
  assert(!JSON.stringify(project(g,'tv')).includes('Pacific'))
  send('expose','host',{tile:a})
  assert.equal(project(g,'tv').input?.publicRow?.text,'End')
  assert.throws(()=>send('expose','host',{tile:b}))
  send('judgeYes')
  assert.equal(g.players[0].score,329)
  send('undo')
  assert.equal(g.players[0].score,200)
  send('judgeNo')
  assert.equal(g.players[0].score,71)
  assert.throws(()=>send('expose','host',{tile:a}))
})
