const os=require('node:os')
const {randomBytes}=require('node:crypto')
const {createServer}=require('node:http')
const {createInterface}=require('node:readline/promises')
const path=require('node:path')
async function main(){
  const env=process.env
  const addresses=Object.entries(os.networkInterfaces()).flatMap(([name,interfaces])=>interfaces
    .filter(i=>i.family==='IPv4'&&!i.internal&&/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(i.address))
    .map(i=>({name,address:i.address})))
  if(!addresses.length)throw Error('Connect to home Wi-Fi or Ethernet and try again.')
  let address=env.LAGOON_HOME_IP
  if(!address&&addresses.length>1){
    const rl=createInterface({input:process.stdin,output:process.stdout})
    addresses.forEach((v,i)=>console.log(i+1,v.name,v.address))
    const choice=await rl.question('Home network number? ')
    rl.close()
    address=addresses[Number(choice)-1]?.address
  }else address??=addresses[0].address
  if(!addresses.some(i=>i.address===address))throw Error('Choose a listed private address.')
  const port=Number(env.PORT||43770)
  // Reserve the local preview port before opening the same data directory.
  const local=createServer((_req,res)=>{
    res.writeHead(302,{Location:'http://'+address+':'+port+'/play/setup'})
    res.end()
  })
  local.on('error',()=>{console.error('Stop the local Lagoon preview or other service on port '+port+' first.');process.exitCode=1})
  local.listen(port,'127.0.0.1',async()=>{
    env.LAGOON_HOME_IP=address
    env.NODE_ENV='production'
    env.PORT=String(port)
    if(!env.HOST_PASSCODE){
      env.HOST_PASSCODE=randomBytes(9).toString('base64url')
      console.log('Private host passcode for this launch  '+env.HOST_PASSCODE)
    }
    process.argv.push('--home')
    await import(require('node:url').pathToFileURL(path.resolve(__dirname,'../app/backend/dist/index.js')).href)
  })
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
