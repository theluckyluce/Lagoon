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
const data=fs.mkdtempSync(path.join(parent,'entries-'))
const url='http://127.0.0.1:43772'
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
const see=(p,text)=>p.getByText(text,{exact:true}).first().waitFor()
const snap=(p,name)=>p.screenshot({path:path.join(data,name+'.png'),fullPage:true})

let server,browser,host
async function start(){
  server=spawn(process.execPath,['dist/index.js','--loopback'],{
    cwd:path.join(root,'app/backend'),env:{...process.env,PORT:'43772',DATA_DIR:data,NODE_ENV:'development'},
    stdio:['ignore','pipe','inherit'],windowsHide:true})
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server stopped')})])
}
async function stop(){
  if(server?.exitCode===null&&server.kill())await once(server,'exit')
}
async function run(){
  console.log(data)
  await start()
  browser=await chromium.launch({args:['--disable-gpu']})
  const h=host=await browser.newPage({viewport:{width:1366,height:900}})
  h.setDefaultTimeout(8000)

  const hit=name=>click(h,name)
  const on=label=>h.locator('.lg-line').filter({hasText:label}).getByRole('button',{name:'On',exact:true}).click()
  const errors=[]
  h.on('pageerror',e=>errors.push(e.message))
  const rounds=['a','custom'].map(role=>{
    const questions=(role==='a'?[{kind:'buzzer',isDailyDouble:true,response:'Green'}]:[
      {kind:'guess',unit:'km',response:'0.3'},{kind:'written',response:'Sun\nSol'},{kind:'ranking',response:'',items:['Red','Blue','Gold']}
    ]).map((q,i)=>({...q,id:role+i,value:100+i*100,clue:'Secret prompt '+role+i}))
    return {role,id:role,pointValues:questions.map(q=>q.value),categories:[{name:'Colors',id:role,questions}]}
  })
  const created=await h.request.post(url+'/api/boards',{data:{name:'Colors',rounds,finalJeopardy:{category:'Ocean',clue:'Secret prompt final',response:'Atlantic'}}})
  assert(created.ok(),await created.text())
  for(const sequence of [false,true]){
    const frames=[]
    async function page(mobile=false){
      const p=await browser.newPage(mobile?{isMobile:true,hasTouch:true,viewport:{width:390,height:844}}:{viewport:{width:1280,height:720}})
      p.on('pageerror',e=>errors.push(e.message))
      p.setDefaultTimeout(8500)
      if(mobile)p.on('websocket',s=>s.on('framereceived',m=>frames.push(String(m.payload))))
      return p
    }
    await h.goto(url)
    await hit('Board library');await hit('Use board');await hit('1 board')
    if(sequence)await hit('Sequence')
    await hit('Timers')
    await h.getByLabel('Closest Guess',{exact:true}).selectOption('5')
    if(sequence)await hit('Auto-close')
    await hit('Scoring');await on('Hidden wagers');await on('Final wager')
    await hit('Create room →')
    const tv=await page()
    const card=text=>tv.locator('.lg-card').filter({hasText:text}).waitFor()
    await tv.goto(url+await h.getByText('Open TV ↗').getAttribute('href'))
    const join=async name=>{
      const p=await page(true)
      await p.goto(h.url().replace('/host/','/phone/'))
      await p.getByPlaceholder('Your name').fill(name);await click(p,'Join room');await see(p,name)
      return p
    }
    const a=await join('Ana'),b=await join('Bo')
    const answer=async(p,value)=>{await p.getByLabel('Your answer').fill(value);await click(p,'Submit answer');await see(p,'Answer locked')}
    const bet=async(p,value)=>{await p.getByLabel('Wager').fill(value);await click(p,'Lock wager');await see(p,'Wager locked')}
    await see(tv,'Colors')
    assert.equal(await tv.title(),'Colors · Lagoon')
    assert.equal(await a.title(),'Colors · Lagoon')
    await hit('Start game');await hit('$100')
    await h.locator('select').selectOption({label:'Ana'})
    await hit('Collect wager');await bet(a,'75')
    assert(!(await tv.locator('body').innerText()).includes('75'))
    assert(!(await tv.locator('body').innerText()).includes('Secret prompt'))
    await hit('Close wagers');await hit('Show wager clue');await card('Secret prompt a0')
    await hit('Correct');await see(a,'$75');await hit('Show standings');await hit('Next round')
    const pick=async n=>hit(sequence?'Preview':'$'+n)
    if(sequence)await card('Colors · $100')
    await pick(100)
    if(sequence){
      await card('Colors · $100')
      assert(!(await tv.locator('body').innerText()).includes('Secret prompt'))
    }
    await hit('Announce type on TV');await card('Closest Guess')
    await hit('Show question');await card('Secret prompt custom0')
    await answer(a,'0.2')
    if(!sequence){
      await b.getByLabel('Your answer').fill('0.4')
      await b.waitForTimeout(400);await b.reload()
      await b.getByLabel('Your answer').waitFor()
      assert.equal(await b.getByLabel('Your answer').inputValue(),'0.4')
      await see(b,'Time’s up · Waiting for host');await click(b,'Submit answer')
      await see(h,'2 of 2 locked');await hit('Close answers')
    }else{
      await answer(b,'0.4');await see(h,'Review answers')
    }
    await see(h,'Review answers')
    assert.equal(await h.getByRole('button',{name:'Accepted',exact:true}).count(),2)
    await hit('Apply scores');await see(a,'$175');await see(b,'$100')
    await hit('Undo ruling');await see(a,'$75');await hit('Apply scores')
    await hit('Back to board');await pick(200);await hit('Show question')
    await answer(a,'Solar');await answer(b,'Sol');await hit('Close answers')
    await hit('Rejected');await h.getByRole('button',{name:'Accepted',exact:true}).nth(1).waitFor()
    await snap(h,'review')
    await hit('Apply scores');await see(a,'$375');await see(b,'$300')
    await hit('Back to board');await pick(300);await hit('Show question')
    await see(a,'Rankings')
    await snap(a,'ranking')
    for(const p of [a,b]){
      for(const [index,name] of ['Red','Blue','Gold'].entries()){
        const rows=p.locator('.lg-entry .lg-line span')
        const order=await rows.allTextContents()
        for(let i=order.findIndex(s=>s.includes(name));i>index;i--)await click(p,'Move '+name+' up')
      }
      await click(p,'Submit answer');await see(p,'Answer locked')
    }
    await hit('Close answers');await hit('Apply scores');await see(a,'$675');await see(b,'$600')
    await hit('Show standings');await hit('Next round');await hit('Reveal category & collect wagers')
    await bet(a,'150');await bet(b,'125')
    await hit('Close wagers');await hit('Show final question');await card('Secret prompt final')
    await answer(a,'Atlantic');await a.reload();await see(a,'Answer locked');await answer(b,'Pacific');await hit('Close answers')
    assert(!/Pacific|Atlantic/.test(await tv.locator('body').innerText()))
    await hit('Reveal Bo');await card('Pacific');await hit('Wrong');await see(b,'$475')
    await hit('Reveal Ana');await card('Atlantic');await hit('Correct');await see(a,'$825')
    await hit('Finish game');await see(tv,'Winner')
    assert(!frames.join('').includes('Secret prompt'))
    assert.deepEqual(errors,[])
    console.log('PASS',sequence?'sequence auto-close':'grid wait for host','both wagers, tie, draft, override, rankings and reveal')
    await Promise.all([tv,a,b].map(p=>p.close()))
  }
}
run().catch(async e=>{console.error(e);for(const c of browser?.contexts()??[])for(const p of c.pages())console.log((await p.locator('body').innerText()).slice(-450));process.exitCode=1}).finally(async()=>{await stop();await browser?.close()})
