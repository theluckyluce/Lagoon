// Local acceptance check for the unchanged upstream app.
const path = require('node:path')
const fs = require('node:fs')
const { spawn } = require('node:child_process')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const root = path.resolve(__dirname, '..')
const localBrowsers = path.join(root, 'research/browsers')
if (fs.existsSync(localBrowsers)) process.env.PLAYWRIGHT_BROWSERS_PATH ||= localBrowsers
const { chromium } = require('playwright')
const { PNG } = require('../app/frontend/node_modules/pngjs')
const jsQR = require('../app/frontend/node_modules/jsqr')
const work = path.join(root, '.baseline')
fs.mkdirSync(work, {recursive:true})
const data = fs.mkdtempSync(path.join(work, 'run-'))
const port = 43767
const url = 'http://127.0.0.1:' + port
const api = url + '/api/boards'
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
async function request(endpoint, options) {
  const res = await fetch(endpoint, {...options, signal:AbortSignal.timeout(10000)})
  if (!res.ok) throw Error(res.status + ' ' + await res.text())
  return res
}
async function fixture() {
  const rounds = [{id:'first', name:'Round 1', pointValues:[200,400],
    categories:['Cars','Music'].map((name,i)=>({name,id:'cat'+i,questions:
      [200,400].map((value,j)=>({value,id:'q'+i+j,
        clue:[['Which engine powers the Mazda RX-8?','Which brand makes the Mustang?'],
          ['How many keys does a standard piano have?','Which band recorded Abbey Road?']][i][j],
        response:[['Wankel rotary engine','Ford'],['88','The Beatles']][i][j]}))}))}]
  const board = await (await request(api,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({name:'Friday Night',rounds})})).json()
  const form = new FormData()
  form.append('file', await (await request(api+'/'+board.id+'/backup')).blob(), 'sample.zip')
  const copy = await (await request(api+'/import',{method:'POST',body:form})).json()
  assert.notEqual(copy.id,board.id)
  const content = b => b.rounds.flatMap(r=>r.categories.map(c=>[c.name,c.questions.map(q=>[q.clue,q.response,q.value])]))
  assert.deepEqual(content(copy),content({rounds}))
  console.log('PASS board backup and import')
  return [board,copy]
}
async function game(browser, board, teams) {
  const mode = teams?'teams':'individual'
  const page = async (target, phone=false) => {
    const p = await browser.newPage({viewport:phone?{width:390,height:844}:{width:1440,height:900},isMobile:phone,hasTouch:phone})
    p.setDefaultTimeout(10000)
    await p.route('**/*',r=>new URL(r.request().url()).origin===url?r.continue():r.abort())
    await p.goto(target)
    return p
  }
  const host = await page(url+'/host/'+board.id)
  const click = (p,re)=>p.getByText(re).first().click()
  await host.getByText(/Room code/i).first().waitFor()
  const room = (await host.locator('body').innerText()).match(/Room code\s+([A-Z0-9]+)/i)[1]
  const tv = await page(url+'/board/'+room)
  const image = PNG.sync.read(await tv.locator('section[aria-label="Join game"] svg').first().screenshot())
  const link = jsQR(new Uint8ClampedArray(image.data),image.width,image.height)?.data
  assert.equal(link,url+'/buzz/'+room)
  if(!teams) await click(host,/^Individual$/i)
  else for(const name of ['Coral','Reef']){
    const field = host.getByPlaceholder('Team name')
    await field.fill(name)
    await click(host,/^Add team$/i)
    await host.waitForFunction(()=>document.querySelector('#lobby-team-name')?.value==='')
  }
  const names = teams?['Alex','Bea','Carl','Dina']:['Alex','Bea']
  const phones = await Promise.all(names.map(async name=>{
    const p=await page(link,true)
    await p.getByPlaceholder('Your name').fill(name)
    await click(p,/Join Game/i)
    await p.getByText(name,{exact:true}).first().waitFor()
    return p
  }))
  if(teams) await click(host,/^Auto-assign players$/i)
  await tv.screenshot({path:path.join(data,mode+'-lobby.png')})
  await click(host,/^Start game$/i)
  await click(host,/^\$?200$/)
  await click(host,/^Show Clue/i)
  await tv.getByText(/Which engine powers/i).first().waitFor()
  await click(host,/^Open Buzzers/i)
  const buttons = phones.map(p=>p.getByText(/^BUZZ!$/i).first())
  await Promise.all(buttons.map(b=>b.waitFor()))
  const boxes = await Promise.all(buttons.map(b=>b.boundingBox()))
  await Promise.all(phones.map((p,i)=>p.touchscreen.tap(boxes[i].x+boxes[i].width/2,boxes[i].y+boxes[i].height/2)))
  {
    const accept = host.getByText(/✓ Accept/).first()
    await accept.waitFor()
    await wait(600)
    const won=await Promise.all(phones.map(p=>p.getByText(/You buzzed in/i).isVisible()))
    assert.equal(won.filter(Boolean).length,1)
    const winner=phones[won.indexOf(true)]
    await host.screenshot({path:path.join(data,mode+'-judge.png')})
    await accept.click()
    const score = winner.getByRole('region',{name:'Player scores'})
    await score.getByText(/^200$/).first().waitFor()
    const before=(await score.innerText()).split(/\s+/)
    assert.equal(before.filter(s=>s==='200').length,1)
    if(teams) assert(before.includes('Coral')&&before.includes('Reef'))
    await winner.goto('about:blank')
    await wait(500)
    await winner.goto(link)
    await score.getByText(/^200$/).first().waitFor()
    assert.deepEqual((await score.innerText()).split(/\s+/),before)
    assert.match((await winner.locator('body').innerText()).split(/scoreboard/i)[0],/\b200\b/)
    await winner.screenshot({path:path.join(data,mode+'-rejoin.png')})
  }
  console.log('PASS',mode,'QR, concurrent taps, single winner, score and rejoin')
}
async function main(){
  console.log('Evidence',data)
  const server = spawn(process.execPath,['dist/index.js','--loopback'],{
    cwd:path.join(root,'app/backend'),env:{...process.env,PORT:String(port),DATA_DIR:data,NODE_ENV:'development'},
    stdio:['ignore','pipe','inherit'],windowsHide:true})
  let browser
  try {
    await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('Server startup timeout')),15000)
      server.once('exit',()=>{clearTimeout(timeout);reject(Error('Server stopped'))})
      server.stdout.on('data',chunk=>{if(String(chunk).includes('server running')){clearTimeout(timeout);resolve()}})
    })
    const boards=await fixture()
    browser=await chromium.launch({args:['--disable-gpu']})
    await game(browser,boards[0],false)
    await game(browser,boards[1],true)
  } finally {
    if(server.exitCode===null && server.kill()) await once(server,'exit')
    await browser?.close()
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
