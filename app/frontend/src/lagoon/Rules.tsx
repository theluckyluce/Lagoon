import { useState } from 'react'
import type { Settings } from '@shared/lagoon'
type Flag = {[K in keyof Settings]: Settings[K] extends boolean?K:never}[keyof Settings]
export default function Rules({r,set}:{r:Settings;set:(s:Settings)=>void}){
  const [tab,choose]=useState('Basic')
  const change=<K extends keyof Settings>(key:K,value:Settings[K])=>set({...r,[key]:value})
  function options<K extends keyof Settings>(key:K,title:string,values:[Settings[K],string][],disabled=false){
    return <div className="lg-line" key={key}><b>{title}</b><div className="lg-options">{values.map(([value,label])=>
      <button key={label} disabled={disabled} aria-pressed={r[key]===value} onClick={()=>change(key,value)}>{label}</button>)}</div></div>
  }
  const flag=(key:Flag,title:string,disabled=false,on='On',off='Off')=>options(key,title,[[false,off],[true,on]],disabled)
  function duration(key:'seconds'|'teamSeconds'|'guessSeconds'|'writtenSeconds'|'rankingSeconds',title:string){
    return <label className="lg-line"><b>{title}</b><select aria-label={title} value={r[key]} onChange={e=>change(key,+e.target.value)}>
      {[0,5,10,15,20,25,30,45,60,90,120].map(t=><option key={t} value={t}>{t?t+' sec':'Off'}</option>)}</select></label>
  }
  return <section className="lg-panel">
    <small>Game rules</small>
    <div className="lg-tools">{['Basic','Scoring','Buzzers','Timers','Presentation','Hosting'].map(t=><button key={t} aria-pressed={t===tab} onClick={()=>choose(t)}>{t}</button>)}</div>
    {tab==='Basic'?<>
      {flag('teams','Players',false,'Teams','Individual')}
      {options('regular','Regular boards',[[1,'1 board'],[2,'2 boards']])}
      {options('format','Custom round',[['board','Board'],['sequence','Sequence']])}
      {flag('manualOpen','Open buzzers',false,'Host opens','With clue')}
      {options('penalty','Wrong answer',[['full','Full loss'],['half','Half loss'],['none','No loss']])}
      {flag('retry','After a miss',false,'Reopen buzzers','End clue')}
      {options('lockout','Early lockout',[[0,'Off'],[250,'250 ms'],[500,'500 ms'],[1000,'1 sec']])}
      {r.teams?duration('teamSeconds','Team discussion'):duration('seconds','Answer timer')}
    </>:tab==='Scoring'?<>
      {options('penalty','Deduction',[['full','Full value'],['half','Half'],['none','None']])}
      {flag('negative','Negative scores',r.penalty==='none')}
      {flag('wager','Hidden wagers')}
      {flag('final','Final wager')}
      <p>Mark hidden wagers on buzzer clues in the editor. The final wager uses a separate question.</p>
    </>:tab==='Buzzers'?<>
      {flag('repeat','Retry after another miss',!r.retry)}
      {flag('teamBlock','Lock out the whole team',!r.teams||!r.retry)}
      {flag('practice','Practice in lobby')}
      {flag('reactions','Show reaction times')}
      <p>Repeat attempts require reopening. Team lockout applies in team mode.</p>
    </>:tab==='Timers'?<>
      {flag('autoClose','At zero',false,'Auto-close','Wait for host')}
      {duration('seconds','Individual buzz')}{duration('teamSeconds','Team discussion')}
      {duration('guessSeconds','Closest Guess')}{duration('writtenSeconds','Everyone Answers')}{duration('rankingSeconds','Rankings')}
      <p>{r.autoClose?'Submissions lock at zero.':'Submissions stay open until the host closes them.'} The host always judges verbal answers. Off removes the countdown.</p>
    </>:tab==='Presentation'?<>
      {flag('scoreboard','TV scoreboard')}{flag('sound','Sound effects')}
      {options('volume','Countdown volume',[[25,'25%'],[50,'50%'],[75,'75%'],[100,'100%']],!r.sound)}
      {flag('autoReveal','Automatic answer reveal')}{flag('standings','Standings between rounds')}
    </>:<>
      {flag('late','Allow late arrivals')}{flag('shuffle','Random team assignment',!r.teams)}
      <label className="lg-line"><b>Next selector</b><select value={r.picker} onChange={e=>change('picker',e.target.value as Settings['picker'])}>
        {['Host','Last correct','Lowest score','Take turns'].map(s=><option key={s}>{s}</option>)}</select></label>
      {flag('adjustments','Score corrections')}
    </>}
  </section>
}
