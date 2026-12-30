import { Router } from 'express'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { z } from 'zod'
import type { Board, LibraryCategory } from '../shared/types.js'
import { questionError } from '../shared/author.js'
import { getHostUser } from '../middleware/adminAuth.js'
import { BoardBackupError, exportBoardBackup, LIBRARY_ID } from '../storage/boardBackup.js'

const media=z.enum(['image','video','audio','youtube']).optional()
const url=z.string().max(4096).optional()
const question=z.object({
  clue:z.string(),response:z.string(),kind:z.enum(['buzzer','written','ranking','guess']).optional(),
  unit:z.string().optional(),items:z.array(z.string()).optional(),isDailyDouble:z.boolean().optional(),
  mediaUrl:url,mediaType:media,clueAudioUrl:url,openBuzzersAfterAudio:z.boolean().optional(),
  responseMediaUrl:url,responseMediaType:media
})
const category=z.object({name:z.string().trim().min(1).max(160),questions:z.array(question).min(1).max(6)})
function record(raw:unknown,id:string=randomUUID()):LibraryCategory {
  const result=category.safeParse(raw)
  if(!result.success)throw new BoardBackupError('Use a name up to 160 characters and 1–6 questions.')
  const questions=result.data.questions.map((q,i)=>{
    const item={...q,id:randomUUID(),value:100*(i+1)}
    const issue=questionError(item)
    if(issue)throw new BoardBackupError(issue)
    return item
  })
  return {id,name:result.data.name,questions,revision:randomUUID()}
}

// The read / revision check / rename runs in one turn of the local server.
function library(owner:string) {
  const folder=path.resolve(process.env.DATA_DIR??'./data','categories')
  const file=path.join(folder,createHash('sha256').update(owner).digest('hex')+'.json')
  const list:LibraryCategory[]=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):[]
  function save() {
    mkdirSync(folder,{recursive:true})
    writeFileSync(file+'.tmp',JSON.stringify(list),{mode:0o600,flush:true})
    renameSync(file+'.tmp',file)
  }
  return {list,save}
}
export async function importCategories(board:Board,owner:string) {
  if(board.id!==LIBRARY_ID||!board.rounds.length||board.finalJeopardy||board.rounds.some(r=>r.categories.length!==1))
    throw new BoardBackupError('Choose a Lagoon category library ZIP.')
  const {list,save}=library(owner)
  const names=new Set(list.map(c=>c.name.toLowerCase()))
  for(const round of board.rounds){
    const c=record(round.categories[0])
    const base=c.name
    for(let i=2;names.has(c.name.toLowerCase());i++){
      const suffix=' ('+i+')'
      c.name=base.slice(0,160-suffix.length)+suffix
    }
    names.add(c.name.toLowerCase())
    list.push(c)
  }
  save()
  return board
}

export const categories=Router()
categories.use((req,res,next)=>{res.set('Cache-Control','no-store');next()})
categories.get('/export',async(req,res,next)=>{
  try{
    const owner=getHostUser(req.headers,req.header('X-Host-Passcode'))!.id
    const {list}=library(owner)
    if(!list.length)return res.status(400).json({error:'Save a category first.'})
    const rounds=list.map(({revision,...c})=>({id:c.id,categories:[c],pointValues:c.questions.map(q=>q.value)}))
    const zip=await exportBoardBackup({id:LIBRARY_ID,name:'Lagoon categories',createdAt:'',updatedAt:'',rounds},owner)
    res.attachment('Lagoon-categories.zip')
    await pipeline(zip,res)
  }catch(error){
    if(error instanceof BoardBackupError)return res.status(422).json({error:error.message})
    next(error)
  }
})
categories.all(['/','/:id'],(req,res,next)=>{
  if(req.params.id==='import')return next()
  try{
    const {list,save}=library(getHostUser(req.headers,req.header('X-Host-Passcode'))!.id)
    const id=req.params.id
    if(req.method==='GET'&&!id)return res.json(list)
    const index=list.findIndex(c=>c.id===id)
    if(id&&(index<0||list[index].revision!==req.header('X-Board-Version')))
      return res.status(409).json({error:'This category changed elsewhere. Reopen it to see the latest copy.'})
    if(id&&req.method==='DELETE')list.splice(index,1)
    else if((id&&req.method==='PUT')||(!id&&req.method==='POST')){
      const c=record(req.body,id)
      if(list.some(t=>t.id!==id&&c.name.toLowerCase()===t.name.toLowerCase()))
        return res.status(409).json({error:'That name is already in your library. Use a new name or update the saved category.'})
      list[index<0?list.length:index]=c
    }else return res.sendStatus(405)
    save()
    return res.json(list)
  }catch(error){
    if(error instanceof BoardBackupError)return res.status(422).json({error:error.message})
    next(error)
  }
})
