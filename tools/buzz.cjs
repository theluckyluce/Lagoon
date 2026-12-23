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
const data=fs.mkdtempSync(path.join(parent,'buzz-'))
const url='http://127.0.0.1:43771'
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
const see=(p,text)=>p.getByText(text,{exact:true}).first().waitFor()
const snap=(p,name)=>p.screenshot({path:path.join(data,name+'.png'),fullPage:true})

const trace=[],errors=[],timings=[]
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
async function run(){
  console.log(data)
  server=spawn(process.execPath,['dist/index.js','--loopback'],{
    cwd:path.join(root,'app/backend'),env:{...process.env,PORT:'43771',DATA_DIR:data,NODE_ENV:'development',LAGOON_TIMING:'1'},
    stdio:['ignore','pipe','inherit'],windowsHide:true})
  server.stdout.on('data',buf=>trace.push(buf.toString()))
  await once(server.stdout,'data')
  browser=await chromium.launch({args:['--disable-gpu','--autoplay-policy=no-user-gesture-required']})
  async function page(mobile=false){
    const p=await browser.newPage(mobile?{isMobile:true,hasTouch:true,viewport:{width:390,height:844}}:{viewport:{width:1280,height:720}})
    p.setDefaultTimeout(7500)
    p.on('pageerror',err=>errors.push(err.message))
    return p
  }
  h=await page();tv=await page()
  const hit=name=>click(h,name)
  await h.goto(url)
  const video=await h.evaluate(async()=>{
    const c=document.createElement('canvas');c.width=320;c.height=180
    const ctx=c.getContext('2d'),stream=c.captureStream(12)
    const chunks=[],rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'})
    rec.ondataavailable=e=>chunks.push(e.data)
    const done=new Promise(r=>rec.onstop=r)
    rec.start()
    for(let i=0;i<72;i++){
      ctx.fillStyle='#105b60';ctx.fillRect(0,0,320,180);ctx.fillStyle='#fff6db';ctx.fillRect(i*4,80,24,24)
      await new Promise(r=>setTimeout(r,85))
    }
    rec.stop();await done
    return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()))
  })
  async function upload(name,mimeType,buffer){
    const res=await h.request.post(url+'/api/media/upload',{multipart:{file:{name,mimeType,buffer}}})
    assert(res.ok(),await res.text())
    return (await res.json()).url
  }
  const movie=await upload('clip.webm','video/webm',Buffer.from(video))
  const song=await upload('track.wav','audio/wav',wav(12))
  const voice=await upload('intro.wav','audio/wav',wav(2))
  const image=await upload('test.png','image/png',PNG.sync.write(new PNG({width:100,height:100})))
  const clips=[{mediaType:'video',mediaUrl:movie},{mediaType:'audio',mediaUrl:song},{mediaType:'image',mediaUrl:image,clueAudioUrl:voice,openBuzzersAfterAudio:true}]
  const rounds=['a','b','custom'].map(role=>({id:role,role,pointValues:[100,200,300],categories:[{name:'Audio',id:role,questions:clips.map((m,i)=>({...m,id:role+i,value:100+i*100,clue:'Secret prompt '+i,response:'Answer '+i}))}]}))
  const res=await h.request.post(url+'/api/boards',{data:{name:'Playback',rounds}})
  assert(res.ok(),await res.text())
  await h.reload()
  await hit('Board library');await hit('Use board');await hit('Teams');await hit('Create room →')
  const link=await h.getByText('Open TV ↗').getAttribute('href')
  await tv.goto(url+link)
  const watch=()=>tv.evaluate(()=>{
    window.updates=JSON.parse(sessionStorage.getItem('updates')??'[]')
    new MutationObserver(()=>{
      if(document.querySelector('.lg-card b')&&document.querySelector('.lg-card').textContent.includes('First to buzz')){
        const el=document.querySelector('.lg-card b')
        if(el!==window.prev){window.prev=el;window.updates.push(Date.now());sessionStorage.setItem('updates',JSON.stringify(window.updates))}
      }
    }).observe(document.body,{childList:true,subtree:true})
  })
  await watch()
  const frames=[]
  const phones=await Promise.all(Array.from({length:10},async(_,i)=>{
    const p=await page(true)
    p.on('websocket',s=>s.on('framereceived',f=>frames.push(String(f.payload))))
    await p.goto(h.url().replace('/host/','/phone/'))
    await p.getByPlaceholder('Your name').fill('P'+i)
    await click(p,'Join room');await see(p,'P'+i)
    return p
  }))
  await see(h,'10 players joined');await see(tv,'10 players joined')
  await snap(tv,'team-lobby')
  assert(await tv.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1))
  await hit('Start game')
  async function race(group){
    await Promise.all(group.map(p=>see(p,'Buzz')))
    const target=Date.now()+150
    await Promise.all(group.map(p=>p.evaluate(t=>new Promise(resolve=>setTimeout(()=>{
      document.querySelector('.lg-disc').click();resolve()
    },Math.max(0,t-Date.now()))),target)))
    await see(tv,'First to buzz');await see(h,'Correct')
    const who=await tv.locator('.lg-card b').textContent()
    const blocked=await Promise.all(phones.map(p=>p.locator('.lg-disc').textContent()))
    assert.equal(blocked.filter(v=>v==='Discuss').length,5)
    assert(blocked[Number(who.slice(1))]==='Discuss')
    return who
  }
  for(let i=0;i<3;i++){
    await hit('$'+(100+i*100));await hit(i===2?'Show clue':'Show clue & open buzzers')
    await see(tv,'Secret prompt '+i)
    if(i===2){
      await see(h,'Open buzzers')
      await phones[0].locator('.lg-disc').click()
      await see(phones[0],'Early')
      await hit('Replay media')
      await see(h,'Buzzers open')
      await tv.locator('.lg-playback img').waitFor()
    }else{
      await tv.waitForFunction(()=>document.querySelector('.lg-playback video')?.currentTime>.45)
      await tv.evaluate(()=>window.player=document.querySelector('.lg-playback video'))
    }
    const winner=await race(phones)
    assert.equal(await tv.getByText('Secret prompt '+i).count(),0)
    if(i===2)assert(!(await tv.locator('.lg-playback img').isVisible()))
    else{
      assert(await tv.evaluate(()=>window.player.paused&&window.player.currentTime>.45))
      assert(!(await tv.locator('.lg-playback video').isVisible()))
    }
    const position=await tv.evaluate(()=>window.player?.currentTime)
    if(i===1){
      await tv.reload();await see(tv,'First to buzz')
      await watch()
      assert.equal(await tv.locator('.lg-playback video').count(),0)
    }
    await hit('Wrong')
    await see(tv,'Secret prompt '+i)
    if(i===2)assert(await tv.locator('.lg-playback img').isVisible())
    else if(i===1)await tv.waitForFunction(pos=>{
      const el=document.querySelector('.lg-playback video')
      return el&&!el.paused&&el.currentTime>pos
    },position)
    else await tv.waitForFunction(pos=>window.player===document.querySelector('.lg-playback video')&&!window.player.paused&&window.player.currentTime>pos,position)
    if(i===1)assert(await tv.evaluate(()=>document.querySelector('.lg-playback video').played.start(0)>.3))
    const state=await Promise.all(phones.map(p=>p.locator('.lg-disc').textContent()))
    assert.equal(state.filter(v=>v==='Out').length,5)
    const retry=phones.filter((p,j)=>state[j]==='Buzz')
    assert.equal(retry.length,5)
    const next=await race(retry)
    assert.notEqual(winner,next)
    await hit('Wrong');await see(h,'No eligible players left.')
    await hit('Reveal answer');await tv.locator('.lg-card').filter({hasText:'Answer '+i}).waitFor()
    if(i<2)await hit('Back to board')
    console.log('PASS',clips[i].mediaType,winner,next)
  }
  await h.getByText('Adjust scores',{exact:true}).click()
  await h.getByLabel('Score change').fill('75');await hit('Apply change')
  await see(tv,'−$525')
  const raw=trace.join('').split(/\r?\n/)
  const wins=raw.filter(l=>l.startsWith('WIN ')), taps=raw.filter(l=>l.startsWith('TAP '))
  const displays=await tv.evaluate(()=>window.updates)
  assert.equal(wins.length,6);assert.equal(displays.length,6)
  for(const [i,w] of wins.entries()){
    const [,,attempt,receipt,selected]=w.split(' ')
    const received=taps.filter(t=>t.split(' ')[2]===attempt).map(t=>Number(t.split(' ')[3]))
    assert.equal(received.length,i%2?5:10)
    assert.equal(+receipt,Math.min(...received))
    timings.push({received,selected:+selected,display:displays[i],elapsed:displays[i]-receipt})
  }
  fs.writeFileSync(path.join(data,'timing.json'),JSON.stringify(timings,null,2))
  console.log('Local receipt to TV DOM update (ms)',timings.map(t=>t.elapsed))
  assert(!frames.join('').match(/Secret prompt|Answer [0-2]|\/media\//))
  assert.deepEqual(errors,[])
}
run().catch(async e=>{console.error(e);console.log(trace.join('').slice(-450));for(const p of [h,tv])if(p)console.log((await p.locator('body').innerText()).slice(-400));process.exitCode=1}).finally(async()=>{
  if(server?.exitCode===null&&server.kill())await once(server,'exit')
  await browser?.close()
})
