import type {TrackSkill} from '../../supabase/functions/flowt-api/track-skills'
import type {SalesMode,SalesTier} from './catalog'
import {scope,identity} from './account-session'
import {displayCopy} from './display-copy'
export type Track = 'train' | 'flow'
export type Accent = 'us' | 'uk' | 'au'
export type Settings = { accent: Accent; reminder: boolean; time: string; dismissedOn: string; notifiedOn: string; record: boolean; readAloud: boolean }
export type Turn = { speaker: 'user' | 'coach'; text: string; startMs?: number; endMs?: number }
export type VoiceActivity = { markers?:number[]; retryTurns?:number[]; lostMs?:number; speakingMs: number; listeningMs: number; pausesMs: number[]; responseLatenciesMs?: number[] }
export type VoiceSnapshot = { turns: Turn[]; activity: VoiceActivity }
export type Skill = { name: string; value: number; evidence?: string[]; issue?: string; impact?: string; correction?: string; nextDrill?: string }
export type Analytics = { words: number; fillers: number; fillerRate: number; repeatedWords: { word: string; count: number }[]; speakingSeconds?: number; listeningSeconds?: number; wordsPerMinute?: number; elapsedPace?: number; pauses?: { count: number; perMinute: number; averageSeconds: number; longestSeconds: number }; targetAccuracy?: { matched: number; total: number }; responseLatency?: { medianMs: number; samples: number }; source: 'transcript' | 'mic-estimate' | 'recording-estimate' | 'recording-verified' }
export type GoalCheck={turn?:number;label:string;status:"achieved"|"developing"|"unobserved";quote?:string;note?:string}
export type CoachingReview = { suggestion:string; why?:string; example:string; quote:string; response?:{verdict:"applied"|"needs-practice"; note:string; quote:string; suggestion:string} }
export type CoachingTakeReview={first:number;last:number;prompt:number;cue?:number;ratings?:{skill:TrackSkill;value:number;quote:string}[];quote?:string;note?:string;advice?:string;verdict?:"applied"|"partly-applied"|"needs-practice"}
export type Assessment = {
  transcriptEvidence?:{source:string;text:string;words:{text:string;startMs:number;endMs:number}[];confidence:null;agreesWithLiveCaptions:boolean}
  coachingTakes?:CoachingTakeReview[]
  coachedFrom?:string
  coaching?:CoachingReview
  attempts?:{first:number;last:number;value:number;note:string;quote:string}[]
  language?:{turn:number;kind:'word'|'phrase'|'sentence';intent:string;target:string;quote:string;hint:string;meaning?:string;use:boolean}[]
 sections?:{index:number;first:number;last:number;seconds:number;at:number;value:number;note:string;correction:string}[]; behaviours?:(Omit<GoalCheck,"label"> & {id:string})[]; goals?:GoalCheck[]; breakdown?:{task:string[],exercise:number,communication:number|null,weight:number}; source: 'gemini'; status: 'scored' | 'insufficient_evidence' | 'failed'; overall: number | null; skills: Skill[]; coverage?:{fillersVerified?:boolean;verifiedPauses?:[number,number][];baseline?:boolean;assisted?:boolean;eligible?:boolean;uncertain?:boolean;needsRecording:string[];reviewTimes?:number[];events?:{word:string;second:number}[];repaired?:number}; notAssessed?: string[]; criteria?: string; feedback: string; exercise: string; repeated?: string[]; alternatives?: string[]; quote?: string; model?: string; audioAnalyzed?: boolean; analytics?: Analytics; rubricVersion?: string }
export type SessionConfig = { variant?:number;recall?:string;recallCue?:string; track: Track; itemId: string; title: string; subtitle: string; other: string; prompts: string[]; context: string; mode?: SalesMode; salesTier?: SalesTier; callKind?: "cold"|"sales"; scenarioId?: string; scenarioVersion?: string; benchmark?: boolean; level?: 'beginner' | 'intermediate' | 'advanced' }
export type Result = { id: string; config: SessionConfig; finishedAt: number; duration: number; turns: number; transcript: Turn[]; score: Assessment; recording: boolean }
export type Workspace = { sessions: Result[]; used: Record<string, string>; settings: Settings }
export type Connection = { workspace: Workspace; geminiConfigured: boolean; liveModel: string; assessModel: string }
export type LiveSetup = { id: string; token: string; setup: Record<string, unknown> }

export const defaultSettings: Settings = { accent: 'uk', reminder: false, time: '18:00', dismissedOn: '', notifiedOn: '', record: true, readAloud: true }
export const emptyWorkspace = (): Workspace => ({ sessions: [], used: {}, settings: { ...defaultSettings } })
const endpoint = import.meta.env.VITE_FLOWT_API_URL || 'https://fupjihyuizrovtuipkro.supabase.co/functions/v1/flowt-api'
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || ''
const geminiStorage = 'flowt.gemini-key.v1'+scope
export function getGeminiKey() { try { return localStorage.getItem(geminiStorage) || '' } catch { return '' } }
export function saveGeminiKey(key: string) { if (key) localStorage.setItem(geminiStorage,key); else localStorage.removeItem(geminiStorage) }
async function call<T>(data: Record<string, unknown>, options: { references?:{audio:Blob;style:string}[]; audio?: Blob; demo?:string; signal?: AbortSignal } = {}): Promise<T> {
  const headers: Record<string,string> = { ...(options.demo?{'x-flowt-demo':options.demo}:await identity()), ...(publishableKey ? { apikey:publishableKey } : {}) }
  if (['companyResearch','start','reconnect','finish','reviewAttempts','transcribeNote','recordedPractice'].includes(String(data.action))) { const key = getGeminiKey(); if (!key) throw new Error('Save your API key in Settings first.'); headers['x-flowt-gemini-key'] = key }
  let body: string | FormData
  if(options.audio?.size) { if(data.action==='finish'||data.action==='recordedPractice'){
    const activity=data.activity as VoiceActivity|undefined
    const turns=data.action==='recordedPractice'?[{speaker:'user',text:''} as const]:data.turns as Turn[]
    const analysis=await import('./acoustics').then(m=>m.acousticHints(options.audio!,turns,Number(data.duration),activity?.lostMs)).catch(()=>undefined)
    if(analysis)data={...data,activity:{...activity,...analysis}}
  }
  const form = new FormData(); form.set('payload',JSON.stringify(data)); form.set('audio',options.audio,'mic');for(const clip of options.references||[])form.append('comparison',clip.audio,'take');body=form }
  else { headers['Content-Type']='application/json';body=JSON.stringify(data) }
  let res:Response
  try { res=await fetch(endpoint,{method:'POST',headers,body,signal:options.signal??(data.action==='workspace'?AbortSignal.timeout(12000):data.action==='start'?AbortSignal.timeout(30000):undefined),cache:'no-store',credentials:'omit'}) }
  catch(e) { if(options.signal?.aborted)throw e;throw new Error('Cannot reach Flowt backend. Check your connection and try again.') }
  const value=await res.json().catch(()=>({error:'Flowt backend did not return a valid response.'}))
  if(!res.ok)throw new Error(displayCopy(String(value.error || 'Flowt backend request failed.')))
  return value as T
}
function removalKey(create=false){
  try {
    const key='flowt.audio-owner.v1'+scope
    const value=localStorage.getItem(key)
    if(value||!create)return value
    const generated=crypto.randomUUID()
    localStorage.setItem(key,generated)
    return generated
  } catch{return null}
}
export type CompanyResearch={suggestions?:string;method:'page'|'search';facts:{text:string;sources:{url:string;title:string}[]}[]}
export const cloud = {
  demo:(demo:string)=>call({action:'sync'},{demo}),
  sync:(revision?:string,payload?:Record<string,string>)=>call<{revision:string;payload:Record<string,string>}>({action:'sync',revision,payload}),
  research:(company:string,position:string,url:string,signal:AbortSignal)=>call<CompanyResearch>({action:'companyResearch',company,position,url},{signal}),
  load: () => call<Connection>({action:'workspace'}),
  settings: (settings:Settings) => call({action:'settings',settings}),
  tools: (used:Workspace['used']) => call({action:'tools',used}),
  start: (config:SessionConfig, accent:Accent, brief?:string) => call<LiveSetup>({action:'start',config,accent,brief}),
  reconnect: (id:string,accent:Accent,turns:Turn[],brief?:string) => call<LiveSetup>({action:'reconnect',id,accent,turns,brief}),
  finish: (id:string,duration:number,turns:Turn[],audio?:Blob,activity?:VoiceActivity,recordedAt?:number,recallChecks:string[]=[],coachedFrom?:string) => call<{result:Result;warning?:string}>({action:'finish',id,duration,turns,activity,recordedAt,recallChecks,coachedFrom,removalKey:audio?.size?removalKey(true):undefined},{audio}),
  reviewAttempts:(id:string)=>call<{result:Result}>({action:'reviewAttempts',id}),
  abandon: (id:string) => call({action:'abandon',id}),
  recording: (id:string) => call<{url:string;expiresAt:number;removable:boolean}>({action:'recording',id,removalKey:removalKey()}),
  removeRecording:(id:string)=>call<{removed:boolean}>({action:'removeRecording',id,removalKey:removalKey()}),
  recordedPractice:(audio:Blob,title:string,prompt:string,duration:number,level:string,references:{audio:Blob;style:string}[]=[],variation?:string,coachedFrom?:string)=>call<{result:Result}>({action:'recordedPractice',title,prompt,duration,level,variation,coachedFrom,styles:references.map(c=>c.style)},{audio,references}),
  transcribeNote: (audio:Blob) => call<{text:string}>({action:'transcribeNote'},{audio}),
}

