import { useEffect, useRef, useState } from 'react'
import type { View } from '@shared/lagoon'

// Keep synthesized TV cues separate from the media elements and their volume.
function tone(ctx:AudioContext, hz:number, level:number, duration:number) {
  if(ctx.state!=='running'||!level)return
  const start=ctx.currentTime
  const note=ctx.createOscillator()
  const gain=ctx.createGain()
  note.frequency.value=hz
  gain.gain.setValueAtTime(0,start)
  gain.gain.linearRampToValueAtTime(level,start+.008)
  gain.gain.exponentialRampToValueAtTime(.0001,start+duration)
  note.connect(gain).connect(ctx.destination)
  note.start(start)
  note.stop(start+duration)
}

export default function Effects({v}:{v:View}) {
  const audio=useRef<AudioContext>()
  const [blocked,setBlocked]=useState(false)
  const enabled=!!v.effects
  const volume=v.effects?.volume
  const previous=useRef(v.phase)
  const lastTick=useRef('')
  useEffect(()=>{
    if(!enabled||!window.AudioContext)return
    const ctx=new AudioContext()
    audio.current=ctx
    const sync=()=>setBlocked(ctx.state!=='running')
    ctx.onstatechange=sync
    sync()
    return ()=>{
      ctx.onstatechange=null
      audio.current=undefined
      void ctx.close()
    }
  },[enabled])
  useEffect(()=>{
    const ctx=audio.current
    if(ctx&&previous.current==='open'&&v.phase==='answering')tone(ctx,440,.17,.22)
    previous.current=v.phase
  },[v.phase])
  useEffect(()=>{
    const ctx=audio.current
    if(!ctx||!volume||!v.deadline||v.deadline<=v.now)return
    const remaining=v.deadline-v.now
    const timers=[3,2,1,0].filter(s=>s*1000<=remaining).map(s=>{
      const delay=remaining-s*1000
      const due=performance.now()+delay
      return window.setTimeout(()=>{
        const key=v.deadline+'-'+s
        if(lastTick.current===key||performance.now()-due>300)return
        lastTick.current=key
        tone(ctx,s?740:494,.16*volume/100,s ? .11 : .32)
      },delay)
    })
    return ()=>timers.forEach(id=>clearTimeout(id))
  },[v.deadline,v.now,volume])
  return enabled&&blocked?<button className="lg-enable" onClick={()=>void audio.current?.resume()}>Enable sounds</button>:null
}
