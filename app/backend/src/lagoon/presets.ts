import { Router } from 'express'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { builtins, type Preset } from '../shared/lagoon.js'
import { getHostUser } from '../middleware/adminAuth.js'
import { requireHostPasscode } from '../middleware/requireHostPasscode.js'

const flag=z.boolean()
const seconds=z.number().int().min(0).max(600)
export const settings=z.object({
  regular:z.union([z.literal(1),z.literal(2)]),format:z.enum(['board','sequence']),seconds,
  teams:flag,penalty:z.enum(['full','half','none']),retry:flag,manualOpen:flag,lockout:z.number().int().min(0).max(5000),
  negative:flag,wager:flag,final:flag,repeat:flag,teamBlock:flag,reactions:flag,practice:flag,
  scoreboard:flag,sound:flag,volume:z.number().int().min(0).max(100),autoReveal:flag,standings:flag,
  late:flag,shuffle:flag,picker:z.enum(['Host','Last correct','Lowest score','Take turns']),adjustments:flag,
  autoClose:flag,teamSeconds:seconds,guessSeconds:seconds,writtenSeconds:seconds,rankingSeconds:seconds
}).strict()
const input=z.object({name:z.string().trim().min(1).max(60),rules:settings})

export function presets(data:string){
  const router=Router()
  router.use(requireHostPasscode)
  router.all(['/', '/:id'],(req,res)=>{
    res.set('Cache-Control','no-store')
    const user=getHostUser(req.headers,req.header('X-Host-Passcode'))!
    const folder=path.resolve(data,'presets')
    const file=path.join(folder,createHash('sha256').update(user.id).digest('hex')+'.json')
    const list:Preset[]=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):[]
    const id=req.params.id
    if(req.method==='GET'&&!id)return res.json(list)
    const index=list.findIndex(p=>p.id===id)
    if(id&&index<0)return res.status(404).json({error:'Preset not found.'})
    if(id&&req.method==='DELETE')list.splice(index,1)
    else if((id&&req.method==='PUT')||(!id&&req.method==='POST')){
      const result=input.safeParse(req.body)
      if(!result.success)return res.status(400).json({error:'Check the preset name and settings.'})
      if([...builtins,...list].some(p=>p.id!==id&&p.name.toLowerCase()===result.data.name.toLowerCase()))
        return res.status(409).json({error:'That preset name is taken.'})
      list[index<0?list.length:index]={...result.data,id:id||randomUUID()}
    }else return res.sendStatus(405)
    mkdirSync(folder,{recursive:true})
    const temp=file+'.tmp'
    writeFileSync(temp,JSON.stringify(list),{mode:0o600,flush:true})
    renameSync(temp,file)
    return res.json(list)
  })
  return router
}
