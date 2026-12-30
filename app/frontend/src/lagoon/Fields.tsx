import type { Question } from '@shared/types'
import { kinds } from '@shared/author'
import MediaEditor from '../components/shared/MediaEditor'

export default function Fields({q,patch,custom,media}:{
  q:Question;patch:(fields:Partial<Question>)=>void;custom:boolean;
  media:{disabled:boolean;onUploadingChange:(on:boolean)=>void}
}){
  return <>
      {custom&&<label>Question type<select aria-label="Question type" value={q.kind??'buzzer'} onChange={e=>patch({kind:e.target.value as Question['kind'],isDailyDouble:e.target.value==='buzzer'?q.isDailyDouble:false})}>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
      <label>Question<textarea value={q.clue} onChange={e=>patch({clue:e.target.value})}/></label>
      {q.kind==='ranking'?<label>Correct order · one item per line<textarea rows={5} value={q.items?.join('\n')??''} onChange={e=>patch({items:e.target.value.split('\n')})}/></label>:<>
        <label>{q.kind==='guess'?'Target number':q.kind==='written'?'Accepted answers · one per line':'Answer'}<textarea value={q.response} onChange={e=>patch({response:e.target.value})}/></label>
        {q.kind==='guess'&&<label>Unit<input value={q.unit??''} onChange={e=>patch({unit:e.target.value})}/></label>}
      </>}
      {(!q.kind||q.kind==='buzzer')&&<label><input type="checkbox" checked={!!q.isDailyDouble} onChange={e=>patch({isDailyDouble:e.target.checked})}/> Hidden wager clue</label>}
      <details key={q.id} open={!!(q.mediaUrl||q.clueAudioUrl||q.responseMediaUrl)}><summary>Media & recordings</summary>
        <div className="lg-media">
          <MediaEditor {...media} label="Question media" mediaType={q.mediaType} mediaUrl={q.mediaUrl} onChange={patch}/>
          <MediaEditor {...media} label="Recording" audioOnly mediaType="audio" mediaUrl={q.clueAudioUrl} onChange={m=>patch({clueAudioUrl:m.mediaUrl})}/>
          {q.clueAudioUrl&&<label><input type="checkbox" checked={!!q.openBuzzersAfterAudio} onChange={e=>patch({openBuzzersAfterAudio:e.target.checked})}/> Open after recording</label>}
          <MediaEditor {...media} label="Answer media" mediaType={q.responseMediaType} mediaUrl={q.responseMediaUrl} onChange={m=>patch({responseMediaType:m.mediaType,responseMediaUrl:m.mediaUrl})}/>
        </div></details>
  </>
}
