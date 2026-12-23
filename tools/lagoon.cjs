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
const data=fs.mkdtempSync(path.join(parent,'lagoon-'))
const url='http://127.0.0.1:43768'
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
const see=(p,text)=>p.getByText(text,{exact:true}).first().waitFor()
const snap=(p,name)=>p.screenshot({path:path.join(data,name+'.png'),fullPage:true})
async function run(browser,regular){
  const host=await browser.newPage({viewport:{width:1366,height:900}})
  host.setDefaultTimeout(9000)
  const tv=await browser.newPage({viewport:{width:1280,height:720}})
  tv.setDefaultTimeout(9000)
  const pages=[host,tv]
  const errors=[]
  for(const p of pages)p.on('pageerror',e=>errors.push(e.message))
  await host.goto(url)
  await click(host,regular===1?'1 board':'2 boards')
  if(regular===1)await click(host,'Sequence')
  await host.getByLabel('Answer timer').selectOption('5')
  if(regular)await host.getByLabel('Sample size').selectOption('short')
  if(regular){
    await click(host,'Hosting')
    await host.getByLabel('Next selector').selectOption('Last correct')
    await click(host,'Presentation')
    await click(host,'25%')
    if(regular===2){
      for(const label of ['Standings between rounds','Sound effects'])
        await host.locator('.lg-line').filter({hasText:label}).getByRole('button',{name:'Off',exact:true}).click()
    }
  }
  await snap(host,'setup')
  await click(host,'Create room →')
  const link=await host.getByText('Open TV ↗').getAttribute('href')
  await tv.addInitScript(()=>{
    window.levels=[]
    const ramp=AudioParam.prototype.linearRampToValueAtTime
    AudioParam.prototype.linearRampToValueAtTime=function(value,time){
      window.levels.push(value)
      return ramp.call(this,value,time)
    }
  })
  await tv.goto(url+link)
  const qr=PNG.sync.read(await tv.locator('svg').screenshot())
  const join=jsQR(new Uint8ClampedArray(qr.data),qr.width,qr.height).data
  assert(join.startsWith(url+'/play/phone/'))
  const phoneData=[]
  for(const name of ['Bea','Alex']){
    const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
    p.setDefaultTimeout(9000)
    pages.push(p)
    p.on('pageerror',e=>errors.push(e.message))
    p.on('websocket',s=>s.on('framereceived',f=>phoneData.push(String(f.payload))))
    await p.goto(join)
    await p.getByPlaceholder('Your name').fill(name)
    await click(p,'Join room')
    await see(p,name)
  }
  const [, ,a,b]=pages
  await see(tv,'2 players joined')
  await snap(tv,'lobby')
  if(await tv.getByRole('button',{name:'Enable sounds'}).isVisible())await click(tv,'Enable sounds')
  await click(host,'Start game')
  if(!regular){
    await tv.getByRole('button',{name:'Cars $300'}).waitFor()
    assert.equal(await tv.locator('.lg-grid button').count(),25)
    assert(await tv.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1))
    await snap(tv,'board')
    await click(host,'Cars $300')
    await see(host,'Wankel rotary engine')
    await snap(host,'preview')
    await click(host,'Show clue & open buzzers')
    await Promise.all([a,b].map(p=>p.getByRole('button',{name:'Buzz',exact:true}).tap()))
    await see(tv,'First to buzz')
    await see(host,'Correct')
    await click(host,'Correct')
    await click(host,'Back to board')
    await tv.locator('.lg-grid .spent').waitFor()
    assert.deepEqual((await tv.locator('.lg-scores b').allTextContents()).sort(),['$0','$300'])
    assert.equal(await host.locator('.lg-grid .spent').count(),1)
    assert.deepEqual(errors,[])
    console.log('PASS 25 tiles and simultaneous taps')
    return
  }
  await click(host,'$300')
  await see(host,'Wankel rotary engine')
  assert(!(await tv.locator('body').innerText()).includes('MAZDA'))
  await click(host,'Show clue & open buzzers')
  await see(tv,'Which type of engine powers the Mazda RX-8?')
  await snap(tv,'clue')
  await snap(a,'phone')
  await a.getByRole('button',{name:'Buzz',exact:true}).tap()
  await see(host,'Bea is answering')
  await see(tv,'First to buzz')
  assert.equal(await tv.getByText(/Mazda/i).count(),0)
  await see(host,'Time’s up · Waiting for host')
  await snap(host,'judge')
  if(regular===1){
    await tv.waitForFunction(()=>window.levels.length>=5)
    assert.deepEqual(await tv.evaluate(()=>window.levels),[.17,.04,.04,.04,.04])
  }else assert.deepEqual(await tv.evaluate(()=>window.levels),[])
  await click(host,'Wrong')
  await see(a,'Out')
  await see(tv,'Which type of engine powers the Mazda RX-8?')
  await b.getByRole('button',{name:'Buzz',exact:true}).tap()
  await see(host,'Alex is answering')
  await click(host,'Correct')
  await see(b,'$300')
  await click(host,'Undo ruling')
  await see(host,'Ruling undone')
  await see(host,'Alex is answering')
  await see(b,'$0')
  await b.reload()
  await see(b,'You’re up')
  await click(host,'Correct')
  await see(b,'$300')
  await see(a,'−$300')
  if(regular===1){
    await click(host,'Show standings')
    await see(tv,'Standings')
    assert.deepEqual(await tv.locator('.lg-standings span').allTextContents(),['Alex','Bea'])
    await snap(tv,'standings')
  }
  await click(host,'Next round')
  if(regular===2){
    for(const page of [host,tv,b])await see(page,'Alex chooses')
    await click(host,'$600')
    await click(host,'Show clue & open buzzers')
    await click(host,'Close without points')
    await click(host,'Next round')
  }
  await see(host,'Round 0'+(regular+1)+' · Custom')
  await click(host,regular===1?'Preview':'$900')
  await click(host,'Show clue & open buzzers')
  await see(tv,'Which country is home to Volvo?')
  await click(host,'Close without points')
  await click(host,'Finish game')
  await see(tv,'Winner')
  await snap(tv,'results')
  assert(!phoneData.join('').match(/Mazda|Wankel|Volvo|Sweden|tvKey|hostKey/i))
  assert.deepEqual(errors,[])
  console.log('PASS',regular,'regular board(s), two phones, host, TV')
  for(const p of pages)await p.close()
}
async function main(){
  console.log(data)
  const server=spawn(process.execPath,['dist/index.js','--loopback'],{
    cwd:path.join(root,'app/backend'),env:{...process.env,PORT:'43768',DATA_DIR:data,NODE_ENV:'development'},
    stdio:['ignore','pipe','inherit'],windowsHide:true})
  let browser
  try{
    await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server stopped')})])
    browser=await chromium.launch({args:['--disable-gpu']})

    await run(browser,1)
    await run(browser,2)
    await run(browser,0)
  }finally{
    if(server.exitCode===null&&server.kill())await once(server,'exit')
    await browser?.close()
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
