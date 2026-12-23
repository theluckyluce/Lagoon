// Run on a Docker host with Linux containers. No production data paths or volumes are used.
const {execFileSync}=require('node:child_process')
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const assert=require('node:assert/strict')
const prefix='lagoon-test-'+randomUUID()
const image=prefix+':local'
const env={...process.env,HOST_PASSCODE:randomUUID()}
const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',env,windowsHide:true,stdio:['ignore','pipe','inherit']}).trim()
const created=[]
let container
function stop(){
  if(container){docker('container','rm','-f',container);container=undefined}
}
async function launch(volume){
  container=docker('run','-d','-p','127.0.0.1::3001','-e','HOST_PASSCODE','-v',volume+':/app/data',image)
  const base='http://'+docker('port',container,'3001/tcp').split('\n')[0]
  for(let n=0;n<60;n++){
    if(await fetch(base+'/api/health').then(r=>r.ok,()=>false))return base
    await new Promise(resolve=>setTimeout(resolve,300))
  }
  throw Error('Container failed its health check.')
}
async function run(){
  docker('version')
  docker('build','--tag',image,path.resolve(__dirname,'../app'))
  try{
    for(const suffix of ['source','backup','restored']){
      const volume=prefix+'-'+suffix
      assert.equal(docker('volume','create',volume),volume)
      created.push(volume)
    }
    const [src,backup,target]=created
    const base=await launch(src)
    const headers={'X-Host-Passcode':env.HOST_PASSCODE,'Content-Type':'application/json'}
    const response=await fetch(base+'/api/boards',{method:'POST',headers,body:JSON.stringify({name:'Volume test'})})
    assert.equal(response.status,201)
    const board=await response.json()
    stop()
    // Store the archive separately and extract into a new volume.
    const transfer=(data,mode)=>docker('run','--rm','--user','0:0','-v',data+':/app/data','-v',backup+':/backup',
      image,'tar',mode,'/backup/game.tar','-C','/app/data',...(mode==='-cf'?['.']:[]))
    transfer(src,'-cf')
    transfer(target,'-xf')
    const restored=await launch(target)
    assert.equal((await fetch(restored+'/api/boards')).status,401)
    const copy=await (await fetch(restored+'/api/boards/'+board.id,{headers})).json()
    assert.deepEqual(copy,board)
    console.log('PASS production container, host authentication and volume restore')
  }finally{
    stop()
    for(const volume of created)docker('volume','rm',volume)
    docker('image','rm',image)
  }
}
run().catch(error=>{console.error(error.message);process.exitCode=1})
