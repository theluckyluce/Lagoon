// Offline copies only. Never merge into or remove an existing directory.
const fs=require('node:fs/promises')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {createReadStream}=require('node:fs')
const defaultData=path.resolve(__dirname,'../app/backend/data')
async function inventory(root){
  const files=[]
  async function visit(relative){
    const folder=path.join(root,relative)
    for(const dirent of await fs.readdir(folder,{withFileTypes:true})){
      const name=path.join(relative,dirent.name)
      if(dirent.isDirectory())await visit(name)
      else if(dirent.isFile()){
        const hash=createHash('sha256')
        for await(const part of createReadStream(path.join(root,name)))hash.update(part)
        files.push([name.split(path.sep).join('/'),hash.digest('hex')])
      }else throw Error('Unsupported file or link in '+name)
    }
  }
  await visit('')
  return JSON.stringify(files.sort(([a],[b])=>a<b?-1:a>b?1:0))
}
async function archive(mode,folder,data=defaultData){
  if(!['backup','restore'].includes(mode)||!folder)throw Error('Use backup or restore followed by a backup folder and optional data path.')
  const backup=path.resolve(folder),live=path.resolve(data)
  const src=mode==='backup'?live:path.join(backup,'data')
  const dest=mode==='backup'?path.join(backup,'data'):live
  if(!path.relative(src,dest).startsWith('..')&&!path.isAbsolute(path.relative(src,dest)))throw Error('Choose a separate backup folder.')
  const manifest=path.join(backup,'files.json')
  const expected=await inventory(src)
  if(mode==='restore'&&expected!==await fs.readFile(manifest,'utf8'))throw Error('Backup verification failed. Nothing restored.')
  await fs.mkdir(mode==='backup'?backup:live,{mode:0o700})
  if(mode==='backup')await fs.mkdir(dest,{mode:0o700})
  for(const entry of await fs.readdir(src)){
    await fs.cp(path.join(src,entry),path.join(dest,entry),{recursive:true,force:false,errorOnExist:true})
  }
  if(await inventory(dest)!==expected)throw Error('Copy verification failed. Keep the original data.')
  if(mode==='backup')await fs.writeFile(manifest,expected,{flag:'wx'})
  console.log(mode+' verified',JSON.parse(expected).length,'files')
}
module.exports=archive
if(require.main===module)archive(...process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1})
