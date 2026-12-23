import { useLayoutEffect,useRef,useState } from 'react'
import type { View, Clip, Position } from '@shared/lagoon'

export function Preview({clip}:{clip?:Clip}){
  if(!clip)return null
  return clip.type==='image'?<img src={clip.url} alt="Clue media"/>:clip.type==='video'?
    <video src={clip.url} controls playsInline/>:<audio src={clip.url} controls/>
}

type Props={v:View;report:(event:'progress'|'position'|'ended',value?:Position)=>void}
export default function Playback(props:Props){
  // A TV can reconnect during discussion, when the server omits all clue URLs.
  const [loaded,setLoaded]=useState(false)
  const show=!!(props.v.voice||props.v.media)
  useLayoutEffect(()=>{if(show)setLoaded(true)},[show])
  return loaded||show?<Tracks {...props}/>:null
}
function Tracks({v,report}:Props){
  const answering=v.phase==='answering'
  const [media]=useState(v.media)
  const [voice]=useState(v.voice)
  const [initial]=useState(v.position)
  const [spoken,finish]=useState(!voice||!!initial?.voiceDone)
  const [notice,message]=useState('')
  const main=useRef<HTMLMediaElement|null>(null)
  const narration=useRef<HTMLAudioElement>(null)
  const playing=()=>spoken?main.current:narration.current
  const start=()=>{
    const el=playing()
    if(!el||el.ended)return
    el.play().then(()=>message('')).catch(e=>{
      if(e.name!=='AbortError'&&el.isConnected)message(e.name==='NotAllowedError'?'Play media':'Media unavailable')
    })
  }
  useLayoutEffect(()=>{
    const a=main.current,b=narration.current
    if(answering){
      a?.pause();b?.pause()
      if(v.position){
        if(a&&a.readyState)a.currentTime=v.position.main
        if(b&&b.readyState)b.currentTime=v.position.voice
        finish(!voice||!!v.position.voiceDone)
      }else if(a||b)report('position',{main:a?.currentTime??0,voice:b?.currentTime??0,voiceDone:spoken})
    }else start()
    return ()=>{a?.pause();b?.pause()}
  },[answering,spoken])
  useLayoutEffect(()=>{
    if(answering)return
    const id=setInterval(()=>{
      const track=playing()
      if(track&&!track.paused&&track.readyState>=2)report('progress',{main:main.current?.currentTime??0,voice:narration.current?.currentTime??0,voiceDone:spoken})
    },1250)
    return ()=>clearInterval(id)
  },[answering,spoken,v.attempt])
  function restore(el:HTMLMediaElement,time=0){
    if(time>0)el.currentTime=Math.min(time,el.duration)
  }
  if(!media&&!voice)return null
  return <div className="lg-playback" hidden={answering}>
    {voice&&<audio ref={narration} src={voice.url} onLoadedMetadata={e=>restore(e.currentTarget,initial?.voice)}
      onError={()=>message('Recording unavailable')} onEnded={e=>{
        if(answering||!e.currentTarget.ended||!e.currentTarget.isConnected)return
        finish(true)
        if(v.phase==='reading'&&v.afterRecording)report('ended')
      }}/>}
    {media?.type==='image'?<img alt="Clue media" src={media.url} onError={()=>message('Image unavailable')}/>:
      media&&<video playsInline disablePictureInPicture ref={el=>{main.current=el}} src={media.url}
        hidden={media.type==='audio'||!spoken} onLoadedMetadata={e=>restore(e.currentTarget,initial?.main)}
        onError={()=>message('Media unavailable')}/>}
    {notice&&<button onClick={start}>{notice}</button>}
  </div>
}
