const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {PNG}=require('../app/frontend/node_modules/pngjs')
const jsQR=require('../app/frontend/node_modules/jsqr')
const root=path.resolve(__dirname,'..')
const browsers=path.join(root,'research/browsers')
if(fs.existsSync(browsers)) process.env.PLAYWRIGHT_BROWSERS_PATH ||= browsers
const {chromium}=require('playwright')
const parent=path.join(root,'.baseline')
fs.mkdirSync(parent,{recursive:true})
const data=fs.mkdtempSync(path.join(parent,'recovery-'))
let url
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
const see=(p,text)=>p.getByText(text,{exact:true}).first().waitFor()
const snap=(p,name)=>p.screenshot({path:path.join(data,name+'.png'),fullPage:true})

const errors=[]
let browser,server,h,tv
function wav(seconds){
  const n=seconds*16000,b=Buffer.alloc(44+n)
  b.write('RIFF');b.writeUInt32LE(36+n,4);b.write('WAVEfmt ',8)
  b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22)
  b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34)
  b.write('data',36);b.writeUInt32LE(n,40)
  for(let i=0;i<n;i+=2)b.writeInt16LE(Math.round(1800*Math.sin(i*.17)),44+i)
  return b
}

const archive=require('./archive.cjs')
const lan=process.argv.includes('--lan')
const pass=require('node:crypto').randomBytes(20).toString('hex')
const headers={'X-Host-Passcode':pass}
const port=lan?43774:43773
let live=path.join(data,'live')
const pause=ms=>new Promise(r=>setTimeout(r,ms))
const hit=name=>click(h,name)
async function start(){
  const env={...process.env,LAGOON_PORT:String(port),LAGOON_DATA:live,HOST_PASSCODE:pass}
  const bat=lan?'Start-Lagoon-Home.bat':'Start-Lagoon.bat'
  server=spawn('cmd.exe',['/d','/c',bat],{cwd:root,env,stdio:['ignore','pipe','inherit'],windowsHide:true})
  let log=''
  server.stdout.on('data',s=>log+=s)
  for(let i=0;i<140;i++){
    if(server.exitCode!==null)break
    if(log.includes('Data:')){
      url=lan?new URL(log.match(/Host\s+(http:\/\/[^\s]+)/)[1]).origin:'http://127.0.0.1:'+port
      const res=await fetch(url+'/api/health')
      assert(res.ok)
      return
    }
    await pause(100)
  }
  throw Error('Windows launcher unavailable '+log.slice(-300))
}
async function stop(){
  if(server&&server.exitCode===null){
    const ended=once(server,'exit')
    // Terminate only the disposable test launcher and its Node child.
    const child=spawn('taskkill.exe',['/PID',String(server.pid),'/T','/F'],{windowsHide:true})
    const fallback=setTimeout(()=>child.kill(),6000)
    const [exit]=await once(child,'exit');clearTimeout(fallback)
    assert.equal(exit,0)
    await ended
  }
}
async function run(){
  console.log(data)
  await start()
  browser=await chromium.launch({args:['--disable-gpu','--autoplay-policy=no-user-gesture-required']})
  const pages=[],phones=[]
  async function page(mobile=false){
    const p=await browser.newPage(mobile?{isMobile:true,hasTouch:true,viewport:{width:390,height:844}}:{viewport:{width:1280,height:720}})
    p.setDefaultTimeout(13000)
    p.on('pageerror',e=>errors.push(e.message))
    await p.route('**/*',route=>{
      if(!route.request().url().startsWith(url+'/')){errors.push('External resource');return route.abort()}
      return route.continue()
    })
    pages.push(p)
    return p
  }
  h=await page();tv=await page()
  const auth=p=>p.on('dialog',d=>d.accept(pass))
  auth(h)
  const media=await h.request.post(url+'/api/media/upload',{headers,multipart:{file:{name:'sound.wav',mimeType:'audio/wav',buffer:wav(60)}}})
  assert(media.ok(),await media.text())
  const audio=(await media.json()).url
  const rounds=['a','b','custom'].map(role=>({id:role,role,pointValues:[200],categories:[{id:role,name:'Music',questions:[
    {id:role,value:200,clue:'Prompt '+role,response:'Ocean',kind:role==='custom'?'written':'buzzer',...(role==='a'?{mediaType:'audio',mediaUrl:audio}:{})}
  ]}]}))
  const board=await h.request.post(url+'/api/boards',{headers,data:{name:'Recovery check',rounds,finalJeopardy:{category:'Final',clue:'Last question',response:'End'}}})
  assert(board.ok(),await board.text())
  for(const endpoint of ['/api/boards','/api/lagoon/rooms','/api/lagoon/presets',audio]){
    assert([401,404].includes((await tv.request.get(url+endpoint)).status()))
  }
  await h.goto(url+'/play/setup');await hit('Board library');await hit('Use board')
  if(!lan)await hit('1 board')
  await hit('Scoring')
  await h.locator('.lg-line').filter({hasText:'Final wager'}).getByRole('button',{name:'On',exact:true}).click()
  await h.getByText('Save as new preset').click()
  await h.getByPlaceholder('Preset name').fill('Rehearsal')
  await hit('Save preset');await see(h,'Update preset')
  await hit('Create room →');await see(h,'Lobby')
  const code=h.url().split('/').pop()
  assert.equal((await tv.request.post(url+'/api/lagoon/rooms/'+code+'/recover')).status(),401)
  const snapshot=()=>JSON.parse(fs.readFileSync(path.join(live,'lagoon',code+'.json'))).game
  await tv.goto(url+await h.getByText('Open TV ↗').getAttribute('href'))
  const qr=PNG.sync.read(await tv.locator('svg').screenshot())
  const join=jsQR(new Uint8ClampedArray(qr.data),qr.width,qr.height).data
  assert.equal(join,url+'/play/phone/'+code)
  for(const name of ['Ana','Bo','Cal','Dee','Eli','Fay']){
    const p=await page(true)
    if(!phones.length){
      await p.goto(url+'/play/join')
      await p.getByLabel('Room code').fill(code.toLowerCase());await click(p,'Continue')
    }else await p.goto(join)
    await p.getByPlaceholder('Your name').fill(name);await click(p,'Join room');await see(p,name)
    phones.push(p)
  }
  await see(tv,'6 players joined')
  await snap(tv,'lobby')
  await hit('Start game');await hit('$200');await hit('Show clue & open buzzers')
  await see(tv,'Prompt a')
  assert(await tv.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1))
  assert((await phones[0].locator('.lg-disc').boundingBox()).height>=44)
  await snap(tv,'question');await snap(phones[0],'phone')
  async function restart(stage,restore=false){
    if(lan)return
    const saved=snapshot()
    await stop()
    if(restore){
      const backup=path.join(data,'copy')
      await archive('backup',backup,live)
      live=path.join(data,'restored')
      await archive('restore',backup,live)
      await assert.rejects(archive('restore',backup,live))
      assert.deepEqual(snapshot(),saved)
    }
    await start()
    await Promise.all(pages.map(p=>see(p,'Game paused')))
    assert.equal(await tv.locator('video,audio').count(),0)
    if(restore){
      await h.evaluate(()=>localStorage.clear())
      await h.goto(url+'/play/setup')
      await h.locator('summary').filter({hasText:'Saved rooms'}).click()
      await h.getByRole('button',{name:new RegExp(code)}).click()
      await see(h,'Game paused')
      assert.equal((await (await h.request.get(url+'/api/lagoon/presets',{headers})).json())[0].name,'Rehearsal')
      assert.equal((await (await h.request.get(url+'/api/boards',{headers})).json())[0].name,'Recovery check')
      assert((await h.request.get(url+audio,{headers})).ok())
    }
    await hit('Resume game')
    await Promise.all(pages.map(p=>p.getByText('Game paused',{exact:true}).waitFor({state:'hidden'})))
    const after=snapshot()
    assert.equal(saved.phase,after.phase)
    assert.deepEqual(saved.players,after.players)
    assert.deepEqual(saved.collection,after.collection)
    if(saved.deadline)assert(Math.abs((after.deadline-after.savedAt)-(saved.deadline-saved.savedAt))<600)
    console.log('PASS restored',stage)
  }
  const [a,b,c]=phones
  await tv.waitForFunction(()=>document.querySelector('.lg-playback video')?.currentTime>2)
  if(!lan){
    assert(snapshot().position.main>0)
    await restart('open media',true)
    await tv.waitForFunction(()=>document.querySelector('.lg-playback video')?.played.length>0)
    assert(await tv.evaluate(()=>document.querySelector('.lg-playback video').played.start(0)>.5))
  }
  await a.getByRole('button',{name:'Buzz',exact:true}).tap()
  await see(h,'Ana is answering')
  await restart('answer timer')
  await hit('Wrong');await see(a,'Out')
  await restart('miss')
  await see(a,'Out');await see(a,'−$200')
  await b.getByRole('button',{name:'Buzz',exact:true}).tap()
  await hit('Correct');await see(b,'$200')
  await restart('scoring')
  await hit('Show standings')
  await see(tv,'Standings')
  await restart('standings')
  await see(tv,'Standings')
  await hit('Next round')
  if(lan){
    await hit('$200');await hit('Show clue & open buzzers')
    await hit('Close without points');await hit('Show standings');await hit('Next round')
  }
  await hit('$200');await hit('Show question')
  await c.getByLabel('Your answer').fill('Ocean')
  await b.getByLabel('Your answer').fill('Ocean')
  await click(b,'Submit answer');await see(b,'Answer locked')
  await pause(450)
  await restart('draft and locked entry')
  assert.equal(await c.getByLabel('Your answer').inputValue(),'Ocean')
  await c.context().setOffline(true);await c.goto('about:blank');await c.context().setOffline(false)
  await c.goto(join);await c.getByLabel('Your answer').waitFor()
  assert.equal(await c.getByLabel('Your answer').inputValue(),'Ocean')
  await click(c,'Submit answer');await see(c,'Answer locked')
  await hit('Close answers');await hit('Apply scores')
  await see(c,'$200');await see(b,'$400')
  await hit('Show standings');await hit('Next round');await hit('Reveal category & collect wagers')
  for(const p of [b,c]){
    await p.getByLabel('Wager').fill('100');await click(p,'Lock wager');await see(p,'Wager locked')
  }
  await restart('locked wagers')
  assert(!(await tv.locator('body').innerText()).includes('Last question'))
  await hit('Close wagers');await hit('Show final question')
  await b.getByLabel('Your answer').fill('End');await click(b,'Submit answer');await see(b,'Answer locked')
  await hit('Close answers')
  for(const name of ['Ana','Bo','Cal','Dee','Eli','Fay']){
    await hit('Reveal '+name);await hit(name==='Bo'?'Correct':'Wrong')
  }
  await hit('Finish game');await see(tv,'Winner')
  assert.deepEqual(snapshot().players.map(p=>p.score),[-200,500,100,0,0,0])
  assert.equal(snapshot().history.length,6)
  await snap(tv,'finished')
  assert.deepEqual(errors,[])
  console.log('PASS',lan?'LAN address':'loopback','QR and code, private controls, six players, phone rejoin, scores',snapshot().players.map(p=>p.score))
}
run().catch(async e=>{console.error(e);for(const p of [h,tv])if(p)console.log((await p.locator('body').innerText()).slice(-500));process.exitCode=1}).finally(async()=>{try{await stop()}finally{await browser?.close()}})
