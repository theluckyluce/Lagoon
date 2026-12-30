// Run only with a trusted package produced by Build-Portable.ps1 on Windows.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { spawn, spawnSync, execFileSync } = require('node:child_process')
const { setTimeout: delay } = require('node:timers/promises')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')
const { PNG } = require('../app/frontend/node_modules/pngjs')
const parent = path.resolve(__dirname, '../.baseline')
fs.mkdirSync(parent, {recursive:true})
const temp = fs.mkdtempSync(path.join(parent, 'USB travel test '))
const home = path.join(temp, 'Lagoon Portable')
const system = path.join(home, 'System')
const node = path.join(system, 'node.exe')
const sys = path.join(process.env.SystemRoot, 'System32')
const subst = path.join(sys, 'subst.exe')
const cmd = path.join(sys, 'cmd.exe')
const trap = path.join(temp, 'do not write here')
// Simulate a host PC with no Node, npm or compatible environment settings.
const env = {SystemRoot:process.env.SystemRoot, TEMP:temp, TMP:temp, PATH:sys, ComSpec:cmd,
  LAGOON_DATA:trap, DATA_DIR:trap, PORT:'12345', PROXY_AUTH_TOKEN:'wrong', HOST_PASSCODE:'wrong',
  LAGOON_NO_BROWSER:'1', LAGOON_NO_PAUSE:'1'}
const args = name => ['/d','/c',name + '.bat']
function batch(name, cwd=home, input='') {
  return spawnSync(cmd,args(name),{cwd,env,input,windowsHide:true,encoding:'utf8',timeout:20000})
}
let running
async function start(cwd, name) {
  const child = spawn(cmd,args(name),{cwd,env,windowsHide:true})
  const state = running = {child, log:'', selected:false}
  child.stdout.on('data', chunk => {state.log+=chunk})
  child.stderr.on('data', chunk => {state.log+=chunk})
  child.stdin.on('error', () => {})
  for (let n=0;n<400;n++) {
    if (child.exitCode!==null) break
    if (!state.selected && state.log.includes('Network number?')) {
      state.selected=true
      child.stdin.write('1\n')
    }
    if (state.log.includes('press Enter to stop and back up.')) {
      const url = new URL(state.log.match(/Host page: (\S+)/)[1]).origin
      const pass = state.log.match(/for this launch\s+(\S+)/)?.[1]
      assert.equal(new URL(url).port,'43781')
      return {url, pass}
    }
    await delay(50)
  }
  throw Error('Portable startup failed: '+state.log.replace(/Private host passcode.*/g,'[private]'))
}
async function stop(backup=false) {
  const {child,log} = running
  child.stdin.end(backup?'B\n':'\n')
  for (let n=0;n<400 && child.exitCode===null;n++) await delay(50)
  if (child.exitCode===null) {
    execFileSync(path.join(sys,'taskkill.exe'),['/PID',String(child.pid),'/T','/F'],{windowsHide:true})
    running=undefined
    throw Error('Portable shutdown timed out')
  }
  const output=running.log.slice(log.length)
  running=undefined
  assert.equal(child.exitCode,0,output)
  assert.match(output,/Lagoon stopped/)
  if(backup)assert.match(output,/backup verified/)
}
async function verify() {
  const zip = path.resolve(process.argv[2])
  const hash = createHash('sha256').update(fs.readFileSync(zip)).digest('hex')
  assert.equal(hash,fs.readFileSync(zip+'.sha256','utf8').trim().split(/\s+/)[0])
  execFileSync(path.join(sys,'tar.exe'),['-xf',zip,'-C',temp],{windowsHide:true})
  for(const name of ['Data','Backups'])assert.deepEqual(fs.readdirSync(path.join(home,name)),[])
  assert(!fs.existsSync(path.join(system,'node_modules/typescript')))
  assert(!fs.existsSync(path.join(system,'node_modules/vite')))
  assert(fs.existsSync(path.join(system,'Notices','Lagoon-MIT.txt')))
  assert.equal(execFileSync(node,['-p','process.arch'],{env,encoding:'utf8'}).trim(),'x64')
  const {networks} = require(path.join(system,'portable.cjs'))
  const iface = address => ({family:'IPv4',address})
  assert.deepEqual(networks({test:['127.0.0.1','169.254.1.1','172.32.0.2','10.1.2.3','192.168.9.9','172.31.0.5'].map(iface)})
    .map(i=>i.address),['10.1.2.3','192.168.9.9','172.31.0.5'])
  const early = batch('Start Practice',home,'\n')
  assert.equal(early.status,0,early.stderr)
  assert.match(early.stdout,/Lagoon stopped/)
  console.log('PASS package checksum, empty data, no system Node, network filtering and early stop')

  const {url,pass} = await start(home,'Start Practice')
  assert(!pass && url==='http://127.0.0.1:43781')
  const blocked=batch('Backup Games')
  assert.equal(blocked.status,1)
  assert.match(blocked.stderr,/already running/)
  const browser = await chromium.launch({args:['--disable-gpu']})
  try {
    const {classic}=await import(pathToFileURL(path.join(system,'dist/shared/lagoon.js')))
    const host=await browser.newPage()
    host.setDefaultTimeout(12000)
    const errors=[]
    host.on('pageerror',e=>errors.push(e.message))
    await host.route('**/*',route=>new URL(route.request().url()).origin===url?route.continue():route.abort())
    const preset=await host.request.post(url+'/api/lagoon/presets',{data:{name:'Road trip',rules:classic}})
    assert(preset.ok())
    const up=await host.request.post(url+'/api/media/upload',{multipart:{file:{
      name:'test.png',mimeType:'image/png',buffer:PNG.sync.write(new PNG({width:8,height:8}))}}})
    assert(up.ok())
    const mediaUrl=(await up.json()).url
    const rounds=['a','custom'].map(role=>({id:role,role,pointValues:[200],categories:[{
      name:'Travel',id:role,questions:[{id:role,value:200,clue:'Test',response:'Secret',mediaUrl,mediaType:'image'}]
    }]}))
    const board=await host.request.post(url+'/api/boards',{data:{name:'USB game',rounds}})
    assert(board.ok())
    const category=await host.request.post(url+'/api/boards/categories',{data:rounds[0].categories[0]})
    assert(category.ok())
    const library=await host.request.get(url+'/api/boards/categories/export')
    assert(library.ok())
    const imported=await host.request.post(url+'/api/boards/categories/import',{multipart:{file:{
      name:'categories.zip',mimeType:'application/zip',buffer:await library.body()}}})
    assert(imported.ok())
    const click=name=>host.getByRole('button',{name,exact:true}).click()
    await host.goto(url)
    await click('Board library'); await click('Use board'); await click('1 board')
    await click('Create room →')
    await host.getByText('Open TV ↗').waitFor()
    const phone=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}})
    await phone.goto(host.url().replace('/host/','/phone/'))
    await phone.getByPlaceholder('Your name').fill('Pat')
    await phone.getByRole('button',{name:'Join room'}).click()
    await host.getByText('1 of 1 players online').waitFor()
    await click('Start game'); await click('$200'); await click('Show clue & open buzzers')
    await phone.getByRole('button',{name:'Buzz',exact:true}).tap()
    await click('Correct')
    await host.getByText('Latest score change').waitFor()
    assert.deepEqual(errors,[])
    await stop(true) // connected clients must not prevent a clean shutdown
  } finally { await browser.close() }
  assert(!fs.existsSync(trap))
  const result=batch('Backup Games')
  assert.equal(result.status,0,result.stderr)
  assert.match(result.stdout,/backup verified/)
  const backups=path.join(home,'Backups')
  const copies=fs.readdirSync(backups).sort()
  assert.equal(copies.length,2)
  const restored=path.join(temp,'Restored games')
  const restore=()=>spawnSync(node,['archive.cjs','restore',path.join(backups,copies[0]),restored],
    {cwd:system,env,encoding:'utf8',windowsHide:true})
  assert.equal(restore().status,0)
  assert.equal(restore().status,1)
  const files=fs.readdirSync(path.join(restored,'lagoon')).filter(f=>f.endsWith('.json'))
  assert.equal(files.length,1)
  const game=JSON.parse(fs.readFileSync(path.join(restored,'lagoon',files[0]))).game
  assert.equal(game.players[0].score,200)
  console.log('PASS practice, portable paths, media, scoring, exclusive backup, stop with clients, restore and overwrite refusal')

  const drive='ZYXWVUTSRQPONMLKJIH'.split('').map(l=>l+':').find(d=>!fs.existsSync(d+'\\'))
  assert(drive,'No unused test drive letter')
  execFileSync(subst,[drive,temp],{windowsHide:true})
  try {
    const moved=path.join(drive+'\\','Lagoon Portable')
    const lan=await start(moved,'Start Lagoon')
    assert(lan.pass && lan.pass!=='wrong' && lan.url!==url)
    const rooms='/api/lagoon/rooms'
    assert.equal((await fetch(lan.url+rooms)).status,401)
    const get=async endpoint=>(await fetch(lan.url+endpoint,{headers:{'X-Host-Passcode':lan.pass}})).json()
    assert.equal((await fetch(lan.url+'/api/boards/categories')).status,401)
    assert.equal((await fetch(lan.url+'/api/boards/categories/export')).status,401)
    const categories=await get('/api/boards/categories')
    assert.deepEqual(categories.map(c=>c.name),['Travel','Travel (2)'])
    assert.notEqual(categories[0].questions[0].mediaUrl,categories[1].questions[0].mediaUrl)
    const list=await get(rooms)
    assert.equal(list.length,1)
    assert.equal(list[0].code,game.code)
    assert.equal(list[0].missing,0)
    assert.equal((await get('/api/lagoon/presets'))[0].name,'Road trip')
    assert.equal((await get('/api/boards'))[0].name,'USB game')
    const guest=await fetch(lan.url+'/',{redirect:'manual'})
    assert.equal(guest.headers.get('location'),'/play/join')
    await stop()
    assert(!fs.existsSync(trap))
    console.log('PASS changed drive letter, LAN authentication, guest URL and persisted room, board, category library, preset and media')
  } finally {
    try { if(running)await stop() }
    finally { execFileSync(subst,[drive,'/d'],{windowsHide:true}) }
  }
}
verify().catch(async err=>{
  if(running)await stop().catch(()=>{})
  console.error(err)
  process.exitCode=1
})
