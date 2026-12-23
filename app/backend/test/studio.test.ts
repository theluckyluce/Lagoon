import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import express from 'express'
import { classic, type Action } from '../src/shared/lagoon.js'
import { act,createGame,join,project } from '../src/lagoon/game.js'
import { presets } from '../src/lagoon/presets.js'

test('two host identities have independent preset names, reads, changes and deletes',async t=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'studio-'))
  const env={...process.env}
  process.env.DATA_DIR=dir
  process.env.PROXY_AUTH_TOKEN='test-only'
  process.env.SSO_ISSUER='test'
  await writeFile(path.join(dir,'legacy-ownership.json'),JSON.stringify({ownerId:'existing',complete:true}))
  const server=express().use(express.json()).use(presets(dir)).listen(0,'127.0.0.1')
  t.after(async()=>{
    server.close()
    process.env=env
    await rm(dir,{recursive:true,force:true})
  })
  await once(server,'listening')
  const addr=server.address()
  assert(addr&&typeof addr!=='string')
  const request=(user:string,method='GET',id='',rules=classic)=>fetch('http://127.0.0.1:'+addr.port+'/'+id,{
    method,headers:{'content-type':'application/json','x-jeopardy-admin':'test-only','x-auth-request-user':user},
    body:['PUT','POST'].includes(method)?JSON.stringify({name:'Friday',rules}):undefined
  })
  assert.equal((await request('')).status,401)
  const [saved]=await (await request('one','POST')).json()
  assert.deepEqual(saved.rules,classic)
  assert.equal((await request('one','POST')).status,409)
  assert.deepEqual(await (await request('two')).json(),[])
  assert.equal((await request('two','PUT',saved.id)).status,404)
  assert.equal((await request('two','DELETE',saved.id)).status,404)
  assert.equal((await request('two','POST')).status,200)
  assert.equal((await request('one','PUT',saved.id,{...classic,seconds:-5})).status,400)
  assert.deepEqual(await (await request('one')).json(),[saved])
  assert.deepEqual(await (await request('one','DELETE',saved.id)).json(),[])
})

test('practice and captain changes stay in the lobby, late joins respect policy',()=>{
  const g=createGame('ABCDE',{...classic,teams:true},true)
  for(const name of ['Tom','Jess','Ari','Bea'])join(g,name)
  const [a,b,c]=g.players
  function press(action:Action,actor='host',tile?:string){
    return act(g,actor,{action,id:crypto.randomUUID(),attempt:g.attempt,tile})
  }
  press('practice',a.id)
  press('practice',b.id)
  assert.deepEqual(g.practiced,[a.id,b.id])
  assert.throws(()=>press('captain',a.id,c.id))
  press('captain','host',c.id)
  assert(!a.captain&&c.captain)
  press('assign','host',c.id)
  assert(a.captain&&!c.captain)
  press('shuffle')
  assert.equal(g.players.filter(p=>p.captain).length,2)
  press('start')
  assert(!project(g,'host').practiced)
  assert(g.players.every(p=>p.score===0))
  assert.throws(()=>press('practice',a.id))
  assert.throws(()=>join(g,'Late'))
  assert.throws(()=>press('assign','host',a.id))
})

test('team joins during play inherit the score and undo leaves the new roster intact',()=>{
  const g=createGame('ABCDE',{...classic,teams:true,manualOpen:true,late:true,penalty:'half'},true)
  join(g,'One');join(g,'Two')
  const press=(action:Action,actor='host')=>act(g,actor,{action,id:crypto.randomUUID(),attempt:g.attempt,tile:g.boards.a[0].id},1000)
  press('start');press('pick');press('reveal')
  assert.throws(()=>press('buzz',g.players[0].id))
  press('open');press('buzz',g.players[0].id)
  assert.equal(g.deadline,16000)
  press('wrong')
  join(g,'Three')
  assert.equal(g.players[2].score,-150)
  assert(g.excluded.includes(g.players[2].id))
  press('undo')
  assert.equal(g.players.length,3)
  assert(g.players.every(p=>!p.score))
  press('right')
  assert.deepEqual(g.players.map(p=>p.score),[300,0,300])
})
