const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const root=path.resolve(__dirname,'..')
const browsers=path.join(root,'research/browsers')
if(fs.existsSync(browsers))process.env.PLAYWRIGHT_BROWSERS_PATH ||= browsers
const {chromium}=require('playwright')
const parent=path.join(root,'.baseline')
fs.mkdirSync(parent,{recursive:true})
const data=fs.mkdtempSync(path.join(parent,'release-'))
const url='http://127.0.0.1:43776'
const errors=[]
let browser,server
async function page(mobile=false){
  const p=await browser.newPage(mobile?{isMobile:true,hasTouch:true,viewport:{width:360,height:740}}:{viewport:{width:1280,height:720}})
  p.setDefaultTimeout(12000)
  p.on('pageerror',e=>errors.push(e.message))
  return p
}
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
const see=(p,text)=>p.getByText(text,{exact:true}).first().waitFor()
async function fits(p,stage){
  const bounds=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight])
  assert(bounds.every(n=>n<=1),stage+' overflow '+bounds)
}
async function run(){
  console.log(data)
  server=spawn(process.execPath,['dist/index.js','--loopback'],{
    cwd:path.join(root,'app/backend'),env:{...process.env,PORT:'43776',DATA_DIR:data,NODE_ENV:'development'},
    stdio:['ignore','pipe','inherit'],windowsHide:true})
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server stopped')})])
  browser=await chromium.launch({args:['--disable-gpu','--autoplay-policy=no-user-gesture-required']})
  const h=await page(),tv=await page()
  const hit=name=>click(h,name)
  const prompt='Across multiple generations, explorers have crossed this enormous expanse of water to connect the coast of South America with the islands of Oceania. It stretches north to the Arctic and south to the Southern Ocean. Name the largest ocean on Earth.'
  const rounds=['a','b','custom'].map(role=>({id:role,role,pointValues:[200],categories:[{
    name:'Oceans and international exploration',id:role,questions:[
      {id:role,value:200,clue:role==='custom'?prompt:'A short clue',response:'Pacific',kind:role==='custom'?'written':'buzzer'}
    ]}]}))
  const board=await h.request.post(url+'/api/boards',{data:{name:'The annual neighbourhood quiz and family championship',rounds}})
  assert(board.ok(),await board.text())
  await h.goto(url);await hit('Board library');await hit('Use board');await hit('Create room →')
  await tv.goto(url+await h.getByText('Open TV ↗').getAttribute('href'))
  const join=h.url().replace('/host/','/phone/')
  const phones=await Promise.all(Array.from({length:10},async(_,i)=>{
    const p=await page(true)
    await p.goto(join)
    const name='ContestantNumber0'+i
    await p.getByPlaceholder('Your name').fill(name);await click(p,'Join room');await see(p,name)
    return p
  }))
  await see(h,'10 of 10 players online');await see(tv,'10 players joined')
  await fits(tv,'Lobby')
  await hit('Start game')
  for(let i=0;i<2;i++){
    await hit('$200');await hit('Show clue & open buzzers')
    await Promise.all(phones.map(p=>p.getByRole('button',{name:'Buzz',exact:true}).tap()))
    await see(tv,'First to buzz');await hit('Correct');await hit('Show standings');await see(tv,'Standings')
    await fits(tv,'Standings')
    await hit('Next round')
    await Promise.all(phones.slice(0,3).map(p=>p.reload()))
    await see(h,'10 of 10 players online')
  }
  await hit('$200');await hit('Show question');await tv.locator('.lg-card').filter({hasText:prompt}).waitFor();await fits(tv,'Long clue')
  assert(await tv.evaluate(()=>{
    const logo=document.querySelector('.lg-brand')
    return logo.clientHeight<parseFloat(getComputedStyle(logo).fontSize)*1.5&&
      [...document.querySelectorAll('.lg-scores span')].every(el=>el.scrollWidth<=el.clientWidth)
  }))
  await tv.screenshot({path:path.join(data,'long.png')})
  await Promise.all(phones.map(async p=>{
    await p.getByLabel('Your answer').fill('Pacific')
    await fits(p,'Phone entry')
  }))
  await Promise.all(phones.map(p=>click(p,'Submit answer')))
  await see(h,'10 of 10 locked')
  await phones[0].reload();await see(phones[0],'Answer locked')
  await hit('Close answers');await hit('Apply scores');await hit('Finish game')
  await tv.locator('.lg-result').waitFor()
  await fits(tv,'Results')
  const scores=await tv.locator('.lg-scores b').allTextContents()
  assert.equal(scores.length,10)
  assert.equal(scores.reduce((sum,s)=>sum+Number(s.slice(1)),0),2400)
  assert.deepEqual(errors,[])
  console.log('PASS ten players, three rounds, long text, competing taps, repeated reconnects and simultaneous entries')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
  await browser?.close()
  if(server?.exitCode===null&&server.kill())await once(server,'exit')
})
