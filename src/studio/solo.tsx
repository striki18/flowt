import {AttemptProgress} from './attempt-progress'
import {debriefFor} from '../../supabase/functions/flowt-api/coaching-rounds'
import {useDebriefVoice} from './debrief-voice'
import {coachingCopy,confirmedFillerCount,goalVerdict} from './assessment-display'
import {get as readPreference} from "./library-store"
import {isNarrator} from "./voice-files"
import {speakLocal} from "./local-speech"
import {topic,variations} from './experiment'
import {recordingVariation} from './retention'
import type {SessionConfig} from './services'
import {Goals,taskLevel} from './learning'
import {displayCopy} from './display-copy'
import {Link,useLocation} from 'react-router'
import {loadNexus,openNexus,type MemoryItem} from './nexus-store'
import {useEffect,useRef,useState} from 'react'
import {button,secondary,panel} from './layout'
import {cacheHistory,expiry,readSolo,removeSolo,saveSolo,readReviews,type Solo} from './practice-local'
import {cloud,getGeminiKey,type Result} from './services'
import {useStudio} from './layout'

function Clip({row}:{row:Solo}){
  const [url,setUrl]=useState('')
  useEffect(()=>{
    if(!row.audio)return
    const source=URL.createObjectURL(row.audio)
    setUrl(source)
    return ()=>URL.revokeObjectURL(source)
  },[row.audio])
  if(!row.audio)return <p>Audio expired</p>
  return <div className="space-y-2">
    <audio className="w-full" aria-label="Freestyle playback" controls src={url||undefined}/>
    <a className="underline" download={'practice-'+row.createdAt+(row.audio.type.includes('mp4')?'.m4a':row.audio.type.includes('ogg')?'.ogg':'.webm')} href={url}>Download recording</a>
    <p className="text-xs text-muted">Expires {new Date(row.createdAt+expiry).toLocaleString()}</p>
  </div>
}
let activeCapture=false
export function SoloPractice({title:baseTitle,prompt:basePrompt,disabled=false,onSaved,onRecording,seconds=180,label="Freestyle practice · offline",freestyle,initial,initialScore,previous,previousResult,references=[],onScored}:{
 seconds?:number;label?:string;onRecording?:(active:boolean)=>void;title:string;prompt:string;disabled?:boolean;onSaved?:(row:Solo)=>void
 freestyle?:boolean;initial?:Solo;initialScore?:Result;previous?:SessionConfig;previousResult?:Result;references?:{id:string;style:string}[];onScored?:(r:Result)=>void
}){
  const [variant,choose]=useState(()=>Math.max(0,variations.findIndex(([name])=>previous?.title==='Freestyle · '+name)))
  const [review,setReview]=useState(previous)
  const [subject,setSubject]=useState(()=>topic())
  const [name,task]=variations[variant]
  const impromptu=freestyle&&name==='No preparation'&&!review
  const title=review?.title||(freestyle?'Freestyle · '+name:baseTitle)
  const prompt=review?.context||(freestyle?((variant===0||impromptu)?subject+'. ':'')+task:basePrompt)
  const [recording,setRecording]=useState(false)
  const [elapsed,setElapsed]=useState(0)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [latest,setLatest]=useState<Solo|undefined>(initial)
  const {update,workspace}=useStudio()
  const kind=title.startsWith("Remix")?"remix":"solo"
  const level=review?.level||taskLevel(workspace.sessions,kind,title)
  const baseConstraint=review||title.startsWith("Replay · ")||level==='beginner'?'':kind==='remix'
    ?level==='intermediate'?'Use a change of pace to highlight what matters to your listener.':'Keep the same meaning even when the listener disagrees.'
    :level==='intermediate'?'Connect your details and slow down on the main point.':'Use deliberate emphasis and finish with a memorable takeaway.'

  const variation=review||title.startsWith('Replay · ')?'':recordingVariation(workspace.sessions,kind,title,level)
  const constraint=[baseConstraint,variation].filter(Boolean).join(' ')
  const [scored,score]=useState<Result|undefined>(initialScore)
  const debrief=scored&&debriefFor(scored.config,scored.score,scored.transcript)
  const feedbackVoice=useDebriefVoice(debrief?[debrief.suggestion,debrief.why,'For example: '+debrief.example].join(' '):'',
    workspace.settings.accent,!!scored&&scored!==initialScore&&workspace.settings.readAloud&&!recording)
  const coachedAttempt=useRef(previousResult??initialScore)
  async function assessClip(row:Solo){
    if(!row.audio)return
    setBusy(true);setError('')
    try{
      const stored=references.length?await readSolo():[]
      const comparisons=references.flatMap(ref=>{
        const audio=stored.find(s=>s.id===ref.id)?.audio
        return audio?[{audio,style:ref.style}]:[]
      })
      const {result}=await cloud.recordedPractice(row.audio,row.title,row.prompt,Math.max(1,Math.round(row.duration/1000)),level,comparisons,row.variation,coachedAttempt.current?.id)
      coachedAttempt.current=result;score(result);onScored?.(result)
      update(old=>({...old,sessions:[result,...old.sessions.filter(s=>s.id!==result.id)]}))
    }catch(e){setError(e instanceof Error?e.message:'Assessment unavailable.')}
    finally{setBusy(false)}
  }
  useEffect(()=>{onRecording?.(recording||busy);return ()=>onRecording?.(false)},[busy,recording,onRecording])
  const recorder=useRef<MediaRecorder|null>(null)
  const promptStop=useRef<(()=>void)|undefined>(undefined)
  const [narrator,setNarrator]=useState("")
  useEffect(()=>{
    void readPreference<{voice?:string}>("reader-style").then(style=>setNarrator(style?.voice||"")).catch(()=>{})
    return ()=>promptStop.current?.()
  },[])
  function readPrompt(){
    promptStop.current?.()
    window.speechSynthesis?.cancel()
    if(!isNarrator(narrator)){speechSynthesis.speak(new SpeechSynthesisUtterance(prompt));return}
    try{
      promptStop.current=speakLocal(narrator,[prompt],0,0,1,1,()=>{},()=>{},e=>{if(e)setError(e.message)})
    }catch{setError("Voice unavailable.")}
  }
  const alive=useRef(true)
  useEffect(()=>{
    alive.current=true
    return ()=>{alive.current=false;if(recorder.current?.state==='recording')recorder.current.stop()}
  },[])
  useEffect(()=>{
    if(!latest)return
    const id=setTimeout(()=>setLatest(undefined),Math.max(0,latest.createdAt+expiry-Date.now()))
    return ()=>clearTimeout(id)
  },[latest])
  async function start(){
    if(busy||recording||disabled)return
    if(activeCapture){setError('Finish your current recording first.');return}
    activeCapture=true
    setBusy(true);setError('')
    let stream:MediaStream|undefined
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:true})
      if(!alive.current){activeCapture=false;stream.getTracks().forEach(t=>t.stop());return}
      const mic=stream, rec=new MediaRecorder(mic,{audioBitsPerSecond:48000})
      const fresh=impromptu?topic(subject):subject
      if(impromptu)setSubject(fresh)
      const recordedPrompt=impromptu?fresh+'. '+task:prompt
      const parts:Blob[]=[]
      recorder.current=rec
      rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
      const createdAt=Date.now()
      const limit=seconds
      let timer=0
      rec.onstop=async()=>{
        activeCapture=false
        clearInterval(timer)
        mic.getTracks().forEach(t=>t.stop())
        recorder.current=null
        setRecording(false)
        const audio=new Blob(parts,{type:rec.mimeType})
        if(!audio.size){setError('No audio captured. Check your microphone.');return}
        if(kind==="remix"&&Date.now()-createdAt<2000){setError("Record at least two seconds before continuing.");return}
        const row={id:crypto.randomUUID(),title,variation,prompt:[recordedPrompt,baseConstraint].filter(Boolean).join(" "),createdAt,duration:Date.now()-createdAt,audio}
        setBusy(true)
        try{
          await saveSolo(row)
          window.dispatchEvent(new Event('flowt-solo-updated'))
          onSaved?.(row)
        }catch{setError('Local storage failed. Download this recording now.')}
        finally{score(undefined);setLatest(row);setBusy(false)}
      }
      rec.onerror=()=>setError('Recording interrupted. Check the playback before continuing.')
      rec.start(1000)
      setElapsed(0);setRecording(true)
      timer=window.setInterval(()=>{
        const seconds=Math.floor((Date.now()-createdAt)/1000)
        setElapsed(seconds)
        if(seconds>=limit&&rec.state==='recording')rec.stop()
      },500)
    }catch{activeCapture=false;stream?.getTracks().forEach(t=>t.stop());setError('Microphone unavailable. Check browser permissions.')}
    finally{setBusy(false)}
  }
  return <details className={panel}>
    <summary className="cursor-pointer font-medium">{label}</summary>
    {freestyle?<select aria-label="Freestyle exercise" disabled={recording||busy} className="mt-3 w-full rounded-xl border border-border bg-background p-2" value={variant} onChange={e=>{
      choose(Number(e.target.value));coachedAttempt.current=undefined;setReview(undefined);setSubject(topic(subject));setLatest(undefined);score(undefined);setError('')
    }}>{variations.map(([label],i)=><option key={label} value={i}>{label}</option>)}</select>:<p className="mt-3 text-sm font-medium">{title}</p>}
    <p className="my-2 text-sm">{impromptu&&!recording&&!latest?'Your topic appears when recording starts.':prompt}</p>
    {constraint&&<p className="text-sm">{constraint}</p>}{!title.startsWith("Replay · ")&&<Goals id={kind} level={level} round={kind==="remix"||freestyle?title.split(" · ")[1]:undefined}/> }
    <p className="mb-3 text-xs text-muted">Up to {seconds} seconds · Saved on this device</p>
    <div className="flex flex-wrap gap-2">
      {!impromptu&&(isNarrator(narrator)||'speechSynthesis' in window)&&<button className={secondary} disabled={recording||disabled} onClick={readPrompt}>Read prompt aloud</button>}
      <button className={button} disabled={busy||(!recording&&(disabled||feedbackVoice.playing))} onClick={()=>{if(recording)recorder.current?.stop();else void feedbackVoice.beforeRetry(()=>{promptStop.current?.();window.speechSynthesis?.cancel();void start()},workspace.settings.readAloud)}}>{recording?'Stop recording · '+elapsed+'s':'Record answer'}</button>
    </div>
    {error&&<p role="alert">{error}</p>}
    {latest&&<div className="mt-4"><Clip row={latest}/>
      {scored?<div className="mt-3 text-sm"><AttemptProgress result={scored} sessions={workspace.sessions}/><p>{coachingCopy(scored.score.feedback,confirmedFillerCount(scored.score))}</p>{debrief&&<div className="my-2 space-y-1"><p>{debrief.suggestion}</p><p>{debrief.why}</p><p>“{debrief.example}”</p><button className={secondary} disabled={feedbackVoice.playing} onClick={()=>void feedbackVoice.play()}>{feedbackVoice.playing?'Playing feedback…':'Play feedback'}</button>{feedbackVoice.unavailable&&<p role="status">Audio unavailable. You can read the feedback above.</p>}</div>}<a className={secondary} href={'/studio/track?section=history&session='+scored.id}>View assessment</a></div>:getGeminiKey()&&latest.audio&&<button className={secondary} disabled={busy||recording} onClick={()=>void assessClip(latest)}>{references.length?'Compare with scored rounds & save to Track':'Send for scoring & save to Track'}</button>}
    </div>}
  </details>
}

function download(name:string,text:string,type:string){
  const url=URL.createObjectURL(new Blob([text],{type}))
  const a=document.createElement('a')
  a.href=url;a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}
export function FreestyleHistory(){
  const [rows,setRows]=useState<Solo[]>([])
  const [error,setError]=useState('')
  const refresh=()=>readSolo().then(setRows).catch(()=>setError('Local practice history unavailable.'))
  useEffect(()=>{
    void refresh()
    const id=setInterval(refresh,60000)
    window.addEventListener('flowt-solo-updated',refresh)
    window.addEventListener('focus',refresh)
    return ()=>{clearInterval(id);window.removeEventListener('focus',refresh);window.removeEventListener('flowt-solo-updated',refresh)}
  },[])
  if(!rows.length&&!error)return null
  return <details className={panel}>
    <summary className="cursor-pointer font-medium">Freestyle recordings</summary>
    {error&&<p role="alert">{error}</p>}
    {rows.map(row=><article key={row.id} className="mt-4 space-y-2 border-t border-border pt-3 text-sm">
      <h3 className="font-medium">{row.title==="Solo"?"Freestyle":row.title} · {Math.round(row.duration/1000)}s</h3>
      <p className="text-xs text-muted">{new Date(row.createdAt).toLocaleString()}</p>
      <p className="break-words">{row.prompt}</p>
      <Clip row={row}/>
      <button className={secondary} onClick={()=>{if(confirm('Permanently delete this recording and its audio?'))void removeSolo(row.id).then(refresh).catch(()=>setError('Could not delete recording.'))}}>Delete recording</button>
    </article>)}
  </details>
}

export function PracticeArchive({sessions}:{sessions:Result[]}){
  const [error,setError]=useState('')
  const [saved,setSaved]=useState('')
  async function keepHistory(){
    try{
      await cacheHistory(sessions)
      setSaved('Loaded sessions available offline on this device.')
    }catch{setError('Storage failed. Download the JSON backup instead.')}
  }
  function report(){
    const sections=sessions.map(row=>[
      row.config.title+' · '+new Date(row.finishedAt).toLocaleString(),
      ...(row.score.goals||[]).map(goal=>goal.label+' · '+goalVerdict(goal,confirmedFillerCount(row.score))),
      displayCopy(row.score.feedback),
      ...row.score.skills.map(skill=>[skill.name,
        ...(skill.evidence||[]).map(q=>'“'+q+'”'),skill.issue,skill.correction].filter(Boolean).join('\n')),
      row.score.exercise
    ].filter(Boolean).join('\n\n'))
    download('flowt-feedback.txt',sections.join('\n\n--------------------------------\n\n'),'text/plain;charset=utf-8')
  }
  async function exportCSV(){
    const rows=await readSolo().catch(()=>{setError('Local practice history unavailable.');return []})
    const fields=(values:(string|number)[])=>values.map(value=>{
      const raw=String(value)
      const safe=/^\s*[=+@-]/.test(raw)?"'"+raw:raw
      return '"'+safe.replaceAll('"','""')+'"'
    }).join(',')
    const lines=[fields(['Date UTC','Type','Exercise','Seconds','Assessment','Score / 10']),
      ...sessions.map(s=>fields([new Date(s.finishedAt).toISOString(),s.config.track==='train'?'Drills':'Scenarios',s.config.title,s.duration,s.score.status,s.score.overall??''])),
      ...rows.map(r=>fields([new Date(r.createdAt).toISOString(),'solo',r.title,Math.round(r.duration/1000),'unscored','']))]
    download('flowt-history.csv','\uFEFF'+lines.join('\r\n'),'text/csv;charset=utf-8')
  }
  async function exportAll(){
    try{
      const solo=(await readSolo()).map(({audio,...r})=>r)
      const reviews=await readReviews()
      download('flowt-history.json',JSON.stringify({version:1,sessions,solo,reviews},null,2),'application/json')
    }catch{setError('Could not export local practice.')}
  }
  return <details open className={panel}>
    <summary className="cursor-pointer font-medium">Data downloads</summary>
    <Link className="inline-block min-h-11 pt-3 underline" to="/studio/track?section=history">Session history</Link>
    <p className="my-3 text-sm text-muted">Exports include loaded history and device records. Open Session history for audio.</p>
    <div className="flex flex-wrap gap-2">
      <button className={secondary} disabled={!sessions.length} onClick={()=>void keepHistory()}>Keep loaded sessions offline</button>
      <button className={secondary} disabled={!sessions.length} onClick={report}>Download feedback report</button>
      <button className={secondary} onClick={()=>void exportCSV()}>Download history CSV</button>
      <button className={secondary} onClick={()=>void exportAll()}>Download history JSON</button>
      <button className={secondary} disabled={!sessions.length} onClick={()=>download('flowt-transcripts.txt',sessions.map(r=>[new Date(r.finishedAt).toISOString(),r.config.title,...r.transcript.map(t=>t.speaker+': '+t.text)].join('\n')).join('\n\n'),'text/plain')}>Download transcripts</button>
    </div>
    {error&&<p role="alert">{error}</p>}
    {saved&&<p role="status">{saved}</p>}
  </details>
}

export function MemoryPractice({onRecording}:{onRecording:(active:boolean)=>void}){
  const id=useLocation().state?.recallMemory
  const [memory,setMemory]=useState<MemoryItem>()
  const [error,setError]=useState('')
  useEffect(()=>{
    if(!id)return
    let alive=true
    async function load(){
      const db=await openNexus()
      try{
        const found=(await loadNexus(db)).items.find(i=>i.id===id)
        if(!found)throw new Error()
        if(alive)setMemory(found)
      }finally{db.close()}
    }
    void load().catch(()=>{if(alive)setError('This memory is unavailable.')})
    return ()=>{alive=false}
  },[id])
  if(!id)return null
  if(!memory||memory.id!==id)return <p>{error||'Opening this memory…'}</p>
  return <section className={panel}>
    <h2 className="font-semibold">From Drop · Speak from memory</h2>
    <p className="my-2 text-xs text-muted">Your saved text stays out of AI sessions.</p>
    <SoloPractice onRecording={onRecording} title="Drop recall" prompt="Explain the main idea in 30 seconds, then give a concrete example of how you could use it."/>
    <details className="mt-3 text-sm"><summary className="cursor-pointer">Compare with saved source</summary>
      <div className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words">
        <strong>{memory.title}</strong>
        <p>{memory.body}</p><p>{memory.pageSnapshot?.articleText||memory.pageSnapshot?.description||memory.url}</p>
      </div>
    </details>
  </section>
}
