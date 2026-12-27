export type Track = 'train' | 'flow'
export type Accent = 'us' | 'uk' | 'au'
export type Settings = { accent: Accent; reminder: boolean; time: string; dismissedOn: string; notifiedOn: string; record: boolean; readAloud: boolean }
export type Turn = { speaker: 'user' | 'coach'; text: string }
export type Skill = { name: string; value: number; evidence?: string[] }
export type Assessment = { source: 'gemini'; status: 'scored' | 'insufficient_evidence' | 'failed'; overall: number | null; skills: Skill[]; feedback: string; exercise: string; repeated?: string[]; alternatives?: string[]; quote?: string; model?: string; audioAnalyzed?: boolean }
export type SessionConfig = { track: Track; itemId: string; title: string; subtitle: string; other: string; prompts: string[]; context: string; mode?: 'call' | 'opener' | 'objection'; scenarioId?: string }
export type Result = { id: string; config: SessionConfig; finishedAt: number; duration: number; turns: number; transcript: Turn[]; score: Assessment; recording: boolean }
export type Workspace = { sessions: Result[]; used: Record<string, string>; settings: Settings }
export type Connection = { workspace: Workspace; geminiConfigured: boolean; liveModel: string; assessModel: string }
export type LiveSetup = { id: string; token: string; setup: Record<string, unknown> }

export const defaultSettings: Settings = { accent: 'uk', reminder: false, time: '18:00', dismissedOn: '', notifiedOn: '', record: true, readAloud: true }
export const emptyWorkspace = (): Workspace => ({ sessions: [], used: {}, settings: { ...defaultSettings } })
const endpoint = import.meta.env.VITE_FLOWT_API_URL || 'https://fupjihyuizrovtuipkro.supabase.co/functions/v1/flowt-api'
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || ''
const deviceKeyName = 'flowt.device-key.v1'

export function getDeviceKey() { try { return localStorage.getItem(deviceKeyName) || '' } catch { return '' } }
export function persistDeviceKey(key: string) { if (key) localStorage.setItem(deviceKeyName, key); else localStorage.removeItem(deviceKeyName) }
async function call<T>(data: Record<string, unknown>, options: { deviceKey?: string; audio?: Blob; signal?: AbortSignal } = {}): Promise<T> {
  const deviceKey = options.deviceKey ?? getDeviceKey()
  if (!deviceKey) throw new Error('Unlock this device using your Flowt device key in Settings.')
  const headers: Record<string,string> = { 'x-flowt-device-key': deviceKey, ...(publishableKey ? { apikey:publishableKey } : {}) }
  let body: string | FormData
  if(options.audio?.size) { const form = new FormData(); form.set('payload',JSON.stringify(data)); form.set('audio',options.audio,'mic');body=form }
  else { headers['Content-Type']='application/json';body=JSON.stringify(data) }
  let res:Response
  try { res=await fetch(endpoint,{method:'POST',headers,body,signal:options.signal,cache:'no-store',credentials:'omit'}) }
  catch(e) { if(options.signal?.aborted)throw e;throw new Error('Cannot reach Flowt backend. Check your connection and try again.') }
  const value=await res.json().catch(()=>({error:'Flowt backend did not return a valid response.'}))
  if(!res.ok)throw new Error(value.error || 'Flowt backend request failed.')
  return value as T
}
export const cloud = {
  load: (deviceKey?: string) => call<Connection>({action:'workspace'},{deviceKey}),
  settings: (settings:Settings) => call({action:'settings',settings}),
  tools: (used:Workspace['used']) => call({action:'tools',used}),
  start: (config:SessionConfig, accent:Accent) => call<LiveSetup>({action:'start',config,accent}),
  finish: (id:string,duration:number,turns:Turn[],audio?:Blob) => call<{result:Result;warning?:string}>({action:'finish',id,duration,turns},{audio}),
  abandon: (id:string) => call({action:'abandon',id}),
  recording: (id:string) => call<{url:string}>({action:'recording',id}),
}
