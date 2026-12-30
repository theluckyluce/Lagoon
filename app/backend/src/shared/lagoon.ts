export type Format = 'board' | 'sequence'
export type Rules = { regular: 1 | 2; format: Format; seconds: number; final: boolean } & Partial<Options>
export type Options = {
  teams:boolean; penalty:'full'|'half'|'none'; retry:boolean; manualOpen:boolean; lockout:number
  negative:boolean; wager:boolean; repeat:boolean; teamBlock:boolean; reactions:boolean; practice:boolean
  scoreboard:boolean; sound:boolean; volume:number; autoReveal:boolean; standings:boolean
  late:boolean; shuffle:boolean; picker:'Host'|'Last correct'|'Lowest score'|'Take turns'; adjustments:boolean
  autoClose:boolean; teamSeconds:number; guessSeconds:number; writtenSeconds:number; rankingSeconds:number
}
export type Settings = Rules & Options
export const classic:Settings = {
  regular:2, format:'board', seconds:10, final:false, teams:false, penalty:'full',retry:true,manualOpen:false,lockout:250,
  negative:true,wager:false,repeat:false,teamBlock:true,reactions:false,practice:true,scoreboard:true,
  sound:true,volume:50,autoReveal:false,standings:true,late:false,shuffle:false,picker:'Host',adjustments:true,
  autoClose:false,teamSeconds:15,guessSeconds:20,writtenSeconds:30,rankingSeconds:30
}
export type Preset = {id:string;name:string;rules:Settings}
export const builtins:Preset[] = [
  {id:'classic',name:'Classic',rules:classic},
  {id:'casual',name:'Casual',rules:{...classic,seconds:0,negative:false,penalty:'none',lockout:0,late:true}},
  {id:'competitive',name:'Competitive',rules:{...classic,seconds:5,lockout:500,reactions:true,practice:false,picker:'Last correct',adjustments:false}}
]
export type RoundId = 'a' | 'b' | 'custom' | 'final'
export type Slot = { id: RoundId; number: number; format: Format | 'final' }

export function schedule(rules: Rules): Slot[] {
  const ids: RoundId[] = ['a']
  if (rules.regular === 2) ids.push('b')
  ids.push('custom')
  if (rules.final) ids.push('final')
  return ids.map((id, i) => ({
    id, number: i + 1,
    format: id === 'custom' ? rules.format : id === 'final' ? 'final' : 'board'
  }))
}

export type Phase = 'standings'|'stakes'|'ready'|'collect'|'review'|'verbal'|'lobby' | 'board' | 'preview' | 'reading' | 'open' | 'answering' | 'resolved' | 'finished'
export type Role = 'host' | 'tv' | 'phone'
export type Player = { id: string; name: string; score: number; team?:string; captain?:boolean }
export type Tile = { id: string; category: string; value: number }
export type Clip = {type:string;url:string}
export type Position = {main:number;voice:number;voiceDone?:boolean}
export type Entry=string|string[]
export type Mechanic='guess'|'written'|'ranking'|'hidden'|'final'
export type Choice={id:string;label:string}
export type ResultRow={id:string;name:string;text?:string;correct?:boolean;stake?:number;scored?:boolean;delta?:number}
export type RoundInput={
  mode:Mechanic; count:number; total:number; unit?:string; selected?:string; autoClose?:boolean
  mine?:{allowed:boolean;locked:boolean;value?:Entry;max?:number;choices?:Choice[]}
  rows?:ResultRow[]; publicRow?:ResultRow; results?:ResultRow[]
}
export type HistoryItem={at:number;round:string;clue:string;name:string;delta:number;score:number;action:Action}
export const themes=['Lagoon','Atlantic','Violet','Mulberry'] as const
export type Theme=typeof themes[number]
export type View = {
  theme?:Theme
  selector?:string; upcoming?:Pick<Tile,'category'|'value'>
  effects?:{volume:number}
  storageError?:boolean; paused?:boolean; frozen?:number; history?:HistoryItem[]
  input?:RoundInput; disclosed?:string
  title?:string; teams?:boolean; practice?:boolean; practiced?:string[]; kind?:string; settings?:Rules
  media?:Clip; voice?:Clip; solution?:Clip; scoreboard?:boolean
  playback?:number; position?:Position; afterRecording?:boolean; revealed?:boolean
  reaction?:number; lockedUntil?:number; early?:boolean; correction?:string
  code: string; revision: number; players: Player[]; phase: Phase; slot: Slot
  rounds: number; attempt: number; board: Tile[]; played: string[]; active?: Tile
  player?: string; winner?: string; excluded: string[]; deadline?: number
  now: number; prompt?: string; answer?: string; canUndo?: boolean; tvKey?: string
  last?: string; remaining: number
}
export type Action = 'resume'|'progress'|'announce'|'draft'|'submit'|'close'|'flip'|'score'|'expose'|'judgeYes'|'judgeNo'|'correctScore'|'showAnswer'|'replay'|'early'|'position'|'ended'|'assign'|'captain'|'shuffle'|'practice'|'open'|'start' | 'pick' | 'cancel' | 'reveal' | 'buzz' | 'right' |
  'wrong' | 'pass' | 'undo' | 'continue' | 'advance'
export type Command = { id: string; attempt: number; action: Action; tile?: string; entry?:Entry; amount?:number; playback?:number; position?:Position }
export type SavedRoom = {
  damaged?:boolean
  code:string; title:string; phase:Phase; at:number; revision:number; archived:boolean
  connected:number; players:number; bytes:number; mediaBytes:number; missing:number
}
export type Presence = {code:string; tv:boolean; online:string[]}
export type Reply = { error?: string; code?: string; key?: string }
