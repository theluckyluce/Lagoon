const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {randomBytes}=require('node:crypto')
const {PNG}=require('../app/frontend/node_modules/pngjs')
const root=path.resolve(__dirname,'..')
const browsers=path.join(root,'research/browsers')
if(fs.existsSync(browsers))process.env.PLAYWRIGHT_BROWSERS_PATH ||= browsers
const {chromium}=require('playwright')
const parent=path.join(root,'.baseline')
fs.mkdirSync(parent,{recursive:true})
const data=fs.mkdtempSync(path.join(parent,'saved-'))
const url='http://127.0.0.1:43775'
const pass=randomBytes(20).toString('hex')
const headers={'X-Host-Passcode':pass}
const api=url+'/api/lagoon/rooms'
const errors=[]
let browser,server
async function start(){
  server=spawn(process.execPath,['dist/index.js','--loopback'],{
    cwd:path.join(root,'app/backend'),env:{...process.env,PORT:'43775',DATA_DIR:data,HOST_PASSCODE:pass},
    stdio:['ignore','pipe','inherit'],windowsHide:true})
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server stopped')})])
}
async function stop(){
  if(server?.exitCode===null&&server.kill())await once(server,'exit')
}
async function page(){
  const p=await browser.newPage({viewport:{width:1366,height:900}})
  p.setDefaultTimeout(7500)
  p.on('pageerror',e=>errors.push(e.message))
  return p
}
async function run(){
  console.log(data)
  await start()
  browser=await chromium.launch()
  const h=await page(),tv=await page(),phone=await page()
  h.on('dialog',d=>d.accept(pass))
  const button=name=>h.getByRole('button',{name,exact:true})
  const hit=name=>button(name).click()
  const see=text=>h.getByText(text,{exact:true}).first().waitFor()
  const img=PNG.sync.write(new PNG({width:8,height:8}))
  const up=await h.request.post(url+'/api/media/upload',{headers,multipart:{file:{name:'pic.png',mimeType:'image/png',buffer:img}}})
  assert(up.ok(),await up.text())
  const original=(await up.json()).url
  const rounds=['a','custom'].map(role=>({id:role,role,pointValues:[200],categories:[{name:'Quiz',id:role,questions:[
    {id:role,value:200,clue:'Test',response:'Secret',mediaUrl:original,mediaType:'image'}
  ]}]}))
  const board=await h.request.post(url+'/api/boards',{headers,data:{name:'Home quiz',rounds}})
  assert(board.ok(),await board.text())
  await h.goto(url)
  await hit('Board library');await hit('Use board');await hit('1 board')
  await see('Hidden wagers')
  await hit('Create room →');await see('Lobby')
  const host=h.url(),code=host.split('/').pop()
  const list=async()=>await (await h.request.get(api,{headers})).json()
  const manage=(action,revision,confirm)=>h.request.post(api+'/'+code+'/manage',{headers,data:{action,revision,confirm}})
  await tv.goto(url+await h.getByText('Open TV ↗').getAttribute('href'))
  await see('TV connected')
  await phone.goto(host.replace('/host/','/phone/'))
  await phone.getByPlaceholder('Your name').fill('Ana')
  await phone.getByRole('button',{name:'Join room'}).click()
  await see('1 of 1 players online')
  const phoneUrl=phone.url()
  await phone.goto('about:blank');await see('Offline · Ana')
  await phone.goto(phoneUrl);await see('1 of 1 players online')
  await hit('Start game')
  await h.getByText('Adjust scores',{exact:true}).click()
  await h.getByLabel('Score change').fill('100');await hit('Apply change')
  await see('Score adjusted')
  await see('Ana +$100 → $100')
  const [room]=await list()
  assert.equal(room.mediaBytes,img.length)
  assert.equal(room.connected,3)
  assert.equal((await manage('archive',room.revision)).status(),409)
  assert.equal((await phone.request.post(api+'/'+code+'/manage',{data:{action:'archive',revision:room.revision}})).status(),401)
  await tv.close();await phone.close()
  await h.goto(url);await hit('Saved games')
  await see('Home quiz')
  assert.equal((await manage('delete',room.revision,code)).status(),409)
  assert.equal((await manage('archive',room.revision-1)).status(),409)
  await hit('Rename');await h.getByLabel('Saved game name').fill('Game night');await hit('Save name')
  await see('Game night')
  await h.getByLabel('Find a saved game').fill('missing');await see('No matching games.')
  await h.getByLabel('Find a saved game').fill(code)
  await hit('Archive');await hit('Archived (1)')
  await see('Game night')
  assert.equal((await h.request.post(api+'/'+code+'/recover',{headers})).status(),404)
  assert.equal((await manage('delete',(await list())[0].revision,'wrong')).status(),409)
  await h.screenshot({path:path.join(data,'archive.png'),fullPage:true})
  await h.goto('about:blank');await stop();await start()
  await h.goto(host);await h.locator('.lg-error').filter({hasText:'This game is archived.'}).waitFor()
  await h.goto(url);await hit('Saved games');await hit('Archived (1)');await hit('Restore')
  await hit('Games (1)');await hit('Open game');await hit('Resume game')
  await see('$100');await see('Game night')
  for(const last of [false,true]){
    await hit('$200');await hit('Show clue & open buzzers');await hit('Close without points')
    if(!last){await hit('Show standings');await hit('Next round')}
  }
  await hit('Finish game');await see('Winner')
  await h.goto(url);await hit('Saved games');await hit('View results');await see('Winner')
  await h.goto(url);await hit('Saved games');await hit('Archive');await hit('Archived (1)');await hit('Delete')
  assert(await button('Delete permanently').isDisabled())
  await h.getByLabel(/Permanently remove/).fill(code);await hit('Delete permanently')
  await see('No matching games.')
  assert.deepEqual(await list(),[])
  assert.deepEqual(fs.readdirSync(path.join(data,'lagoon','clips')),[])
  assert.deepEqual(await (await h.request.get(url+original,{headers})).body(),img)
  assert.equal((await (await h.request.get(url+'/api/boards',{headers})).json())[0].name,'Home quiz')
  assert.deepEqual(errors,[])
  console.log('PASS connections, score receipt, host access, storage, archive, restart, restore, results and exclusive media deletion')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await stop()})
