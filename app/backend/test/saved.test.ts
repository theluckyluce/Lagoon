import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtemp,mkdir,readFile,writeFile,rm,symlink} from 'node:fs/promises'
import path from 'node:path'
import {tmpdir} from 'node:os'
import {createGame} from '../src/lagoon/game.js'
import {classic} from '../src/shared/lagoon.js'
import {changeRoom,describeRoom,readRoom,removeArchived,type Room} from '../src/lagoon/saved.js'

async function fixture(t:TestContext){
  const folder=await mkdtemp(path.join(tmpdir(),'lagoon-save-'))
  t.after(()=>rm(folder,{recursive:true,force:true}))
  const clips=path.join(folder,'clips')
  await mkdir(clips)
  const name=randomUUID()+'.png'
  const clip=path.join(clips,name)
  await writeFile(clip,'image')
  const room:Room={...createGame('ABCDE',classic,true),owner:'alice',archived:true}
  const url='/api/lagoon/media/ABCDE/'+name
  room.boards.a[0].source={id:'a',clue:'Test',response:'Secret',value:100,mediaUrl:url,responseMediaUrl:url}
  const save=(g:Room)=>writeFile(path.join(folder,g.code+'.json'),JSON.stringify({version:1,game:g}))
  await save(room)
  return {folder,room,name,clip,save}
}
test('saved room summaries are owner-only, count repeated clips once and omit answers and keys',async t=>{
  const {folder,room}=await fixture(t)
  assert.equal(await describeRoom(folder,room.code,'bob',1),undefined)
  const summary=await describeRoom(folder,room.code,'alice',0)
  assert.equal(summary?.mediaBytes,5)
  assert(summary?.archived&&summary.bytes>0)
  for(const secret of ['Secret',room.hostKey,room.tvKey])assert(!JSON.stringify(summary).includes(secret))
  assert(!changeRoom.safeParse({revision:0,action:'rename',title:'  '}).success)
  assert(!changeRoom.safeParse({action:'delete',confirm:'ABCDE'}).success)
})
test('delete removes only the exclusive pinned copy and ignores unrelated files',async t=>{
  const {room,folder,clip}=await fixture(t)
  const keep=path.join(folder,'clips',randomUUID()+'.png')
  await writeFile(keep,'keep')
  await assert.rejects(removeArchived(folder,{...room,archived:false}))
  assert.deepEqual(await removeArchived(folder,room),{freed:5,retained:0})
  await assert.rejects(readFile(clip),{code:'ENOENT'})
  await assert.rejects(readRoom(folder,room.code),{code:'ENOENT'})
  assert.equal(await readFile(keep,'utf8'),'keep')
})
test('a different owner’s archived room protects shared media',async t=>{
  const {folder,room,save,clip,name}=await fixture(t)
  const other=structuredClone(room)
  other.code='FGHJK'
  other.owner='bob'
  other.boards.a[0].source!.mediaUrl='/api/lagoon/media/FGHJK/'+name
  delete other.boards.a[0].source!.responseMediaUrl
  await save(other)
  assert.equal((await removeArchived(folder,room)).freed,0)
  assert.equal(await readFile(clip,'utf8'),'image')
  assert.equal((await readRoom(folder,other.code)).game.owner,'bob')
})
test('unreadable sibling blocks cleanup before deleting the save',async t=>{
  const {folder,room,clip}=await fixture(t)
  await writeFile(path.join(folder,'FGHJK.json'),'{')
  await assert.rejects(removeArchived(folder,room))
  assert.equal((await readRoom(folder,room.code)).game.code,room.code)
  assert.equal(await readFile(clip,'utf8'),'image')
})
test('cleanup rejects invalid references and linked clip directories',async t=>{
  const {folder,room,clip}=await fixture(t)
  const original=room.boards.a[0].source!.mediaUrl!
  for(const url of ['/media/original.png',original.replace('ABCDE','FGHJK'),original.replace('ABCDE/','ABCDE/../')]){
    room.boards.a[0].source!.mediaUrl=url
    await assert.rejects(removeArchived(folder,room))
  }
  room.boards.a[0].source!.mediaUrl=original
  const nested=path.join(folder,'nested')
  await mkdir(nested)
  await symlink(path.dirname(clip),path.join(nested,'clips'),'junction')
  await assert.rejects(removeArchived(nested,room),/Invalid media directory/)
  assert.equal(await readFile(clip,'utf8'),'image')
})
