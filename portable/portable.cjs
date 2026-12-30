// Runs in System/ with the bundled node.exe. Never use the host's data paths.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const net = require('node:net')
const { once } = require('node:events')
const { randomBytes, randomUUID } = require('node:crypto')
const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline/promises')
const archive = require('./archive.cjs')

const root = path.dirname(__dirname)
const data = path.join(root, 'Data')
const backups = path.join(root, 'Backups')
const port = 43781
const mode = process.argv[2]

function networks(interfaces = os.networkInterfaces()) {
  return Object.entries(interfaces).flatMap(([name, list]) =>
    (list || []).filter(i => !i.internal && i.family === 'IPv4' && net.isIPv4(i.address) &&
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address))
      .map(i => ({ name, address: i.address })))
}

async function chooseAddress(lines) {
  const options = networks()
  if (!options.length) throw Error('Join a private Wi-Fi or Ethernet network, or use Start Practice.')
  console.log('Choose a trusted network shared with players. Avoid guest isolation and VPN adapters.')
  options.forEach((v, i) => console.log('  ' + (i + 1) + '. ' + v.name + '   ' + v.address))
  if (options.length === 1) return options[0].address
  process.stdout.write('Network number? ')
  const {value:answer} = await lines.next()
  const selected = options[Number(answer) - 1]
  if (!selected) throw Error('Invalid network number. Start again to select an adapter.')
  return selected.address
}

function directory(folder) {
  fs.mkdirSync(folder, {recursive:true})
  if (!fs.lstatSync(folder).isDirectory()) throw Error('Use an ordinary folder, not a linked directory.')
}

function writable() {
  directory(data)
  const probe = path.join(data, '.write-' + randomUUID())
  fs.writeFileSync(probe, 'Lagoon', {flag:'wx', flush:true})
  fs.unlinkSync(probe)
}

async function backup() {
  directory(backups)
  const folder = path.join(backups, 'Lagoon-' + new Date().toISOString().replace(/[:.]/g, '-'))
  await archive('backup', folder, data)
  console.log('Private backup saved in ' + folder)
}

function openBrowser(url) {
  if (process.env.LAGOON_NO_BROWSER === '1') return
  const child = spawn(path.join(process.env.SystemRoot, 'System32', 'rundll32.exe'),
    ['url.dll,FileProtocolHandler', url], {windowsHide:true, stdio:'ignore', detached:true})
  child.on('error', () => console.log('Open the host URL above in your browser.'))
  child.unref()
}

async function main() {
  if (!['play','practice','backup'].includes(mode)) throw Error('Use a launcher in the Lagoon Portable folder.')
  // Windows releases the named pipe even after a crash. Backups and play share the same lock.
  const lock = net.createServer(socket => socket.destroy())
  lock.listen('\\\\.\\pipe\\LagoonPortable-43781')
  try {
    await once(lock, 'listening')
  } catch (err) {
    if (err.code === 'EADDRINUSE') throw Error('Lagoon Portable is already running. Stop it before playing or backing up.')
    throw err
  }
  let rl, server
  try {
    writable()
    if (mode === 'backup') return await backup()
    console.log('Lagoon Portable  |  Windows x64')
    rl = createInterface({input:process.stdin, output:process.stdout})
    // Queue input before startup. A flash drive may take a while to load the server.
    const lines = rl[Symbol.asyncIterator]()
    rl.on('SIGINT', () => rl.close())
    process.on('SIGINT', () => rl.close())
    const lan = mode === 'play'
    const ip = lan ? await chooseAddress(lines) : '127.0.0.1'
    const url = 'http://' + ip + ':' + port
    for (const key of ['PROXY_AUTH_TOKEN','SSO_ISSUER','PUBLIC_BASE_URL','HOST_PASSCODE',
      'JEOPARDY_MCP_URL','JEOPARDY_MCP_HTTP_FILE_DIR','LAGOON_TIMING']) delete process.env[key]
    Object.assign(process.env, {
      DATA_DIR:data, PORT:String(port), LAGOON_HOME_IP:ip,
      NODE_ENV:lan ? 'production' : 'development'
    })
    if (lan) process.env.HOST_PASSCODE = randomBytes(12).toString('base64url')
    process.argv.push(lan ? '--home' : '--loopback')
    const api = await import('./dist/index.js')
    await api.ready
    server = api
    const response = await fetch(url + '/api/health', {signal:AbortSignal.timeout(8000)})
    if (!response.ok || (await response.json()).status !== 'ok') throw Error('Server health check failed.')
    if (lan) {
      console.log('Private host passcode for this launch  ' + process.env.HOST_PASSCODE)
      console.log('Phone connection check: open ' + url + '/play/join on the same network.')
      console.log('If unreachable, check the selected network, device isolation and Windows Firewall.')
    } else console.log('Practice only. Other devices cannot join.')
    console.log('Host page: ' + url + '/play/setup')
    console.log('After play, press Enter to stop safely, or type B and press Enter to stop and back up.')
    openBrowser(url + '/play/setup')
    const {value:answer = ''} = await lines.next()
    console.log('Stopping Lagoon. Wait for writes to finish...')
    server = undefined
    await api.shutdown()
    if (answer.trim().toUpperCase() === 'B') await backup()
    console.log('Lagoon stopped. Close the window and use Windows Eject before unplugging.')
  } finally {
    rl?.close()
    lock.close()
    if (server) await server.shutdown()
  }
}

if (require.main === module) main().catch(err => {
  const hints = {
    EADDRINUSE:'Port 43781 is busy. Close other Lagoon servers and try again.',
    ENOSPC:'The drive is full. Free space before retrying.',
    EROFS:'Use a writable drive.', EACCES:'Check write permission and network access.',
    EPERM:'Check write permission and computer restrictions.'
  }
  console.error('Lagoon Portable: ' + (hints[err.code] || err.message))
  process.exitCode = 1
})
module.exports = { networks }
