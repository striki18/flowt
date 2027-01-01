import {AttemptProgress} from './attempt-progress'
import {exhaustedRetries,scenarioSeconds} from '../../supabase/functions/flowt-api/coaching-rounds'
import {repeatPracticePath} from './retention'
import {ConversationEntry,NextConversationLink} from './conversation-entry'
import {coachingCopy,confirmedFillerCount,fillerSummary,goalVerdict} from './assessment-display'
import {sessionReview} from './session-review'
import {keepAudioRunning} from "./background-audio"
import {onPhone} from "./phone-reminders"
import {FlowTabs} from './flow-tabs'
import {Navigate} from 'react-router'
import {FlowHome} from './flow-home'
import {benchmarkState,benchmarkUrl} from './benchmark'
import {Report} from './growth'
import {Recap} from './recap'
import {PresentationSetup,SectionReview,checkpoint,clearCheckpoint} from './presentation-setup'
import {planOf,type Plan} from './presentation'
import {presentationDrill} from './catalog'
import {transferCue} from './transfer'
import {Goals,Suggested} from './learning'
import {Signal} from './visuals'
import {saveSkillInsight} from './nexus-store'
import {Interview,resumeText} from './interview'
import {displayCopy} from './display-copy'
import {practiceMic} from './input'
import {DailyWorkout,CustomConversation,Remix,Replay} from './workouts'
import { MemoryPractice, SoloPractice } from './solo'
import { saveSession } from './practice-local'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useBlocker, useSearchParams, useLocation } from 'react-router'
import {sessionVariation,spokenTargets} from './retention'
import { buyerContext, buyers, promptFor, categories, drills, modes, salesLevels, trainLevelChallenge, type TrainDifficulty } from './catalog'
import { buildFlowConfig, followUpBrief, scenarioVersion } from './scenario-depth'
import { defaultTrainDrill, TrainLibrary } from './train-library'
import { prepareCapture, connectLive, type VoiceConnection } from './gemini'
import { ActiveClock } from './active-clock'
import { expireDraftAudio, readPending, putPending, removePending, type PendingSave } from './practice-drafts'
import { excluded, toggleExcluded, learnable, comparableScores, nextDifficulty, previousComparable } from './comparison'
import { button, eyebrow, h2, Icon, FlowOptionContent, FlowOptionLink, PageTitle, panel, secondary, useStudio } from './layout'
import { cloud, type Result, type SessionConfig, type Skill, type Track, type Turn, type LiveSetup, type VoiceSnapshot, type VoiceActivity } from './services'

const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
export const textField = 'min-h-11 min-w-0 max-w-full rounded-xl border border-input bg-card px-3 py-2 text-base md:text-sm'

function plausibleTime(t:Turn){
  if(t.startMs==null)return false
  const count=t.text.trim().split(/\s+/).length
  return count<10||t.endMs==null||t.endMs-t.startMs>=count*150
}

export function RecordingPlayer({ id, transcript = [], skills = [] }: { id: string; transcript?: Turn[]; skills?: Skill[] }) {
  const [url, setUrl] = useState('')
  const [availability,show]=useState<{expiresAt:number;removable:boolean}>()
  const [deleted,removed]=useState(false)
  async function remove(){
    if(!confirm('Delete this recording permanently? Your transcript and scores will stay.'))return
    setBusy(true)
    try{
      await cloud.removeRecording(id)
      player.current?.pause()
      setUrl('');removed(true)
    }catch(e){setMessage(e instanceof Error?e.message:'Deletion failed. Try again.')}
    finally{setBusy(false)}
  }
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const alive = useRef(true)
  const player = useRef<HTMLAudioElement>(null)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  async function open() {
    setBusy(true);setMessage('')
    try {
      const data = await cloud.recording(id)
      if (alive.current) {show(data);setUrl(data.url)}
    } catch (e) { if (alive.current) setMessage(e instanceof Error ? e.message : "Couldn't open this recording.") }
    finally { if (alive.current) setBusy(false) }
  }
  const queued=useRef<number|null>(null)
  const stopAt=useRef<number|null>(null)
  const stay=useRef(false)
  function seek(){
    if(!player.current||queued.current===null)return
    player.current.currentTime=queued.current;queued.current=null
    if(!stay.current)player.current.scrollIntoView({block:'center'})
    void player.current.play().catch(()=>setMessage('Press play to hear this section.'))
  }
  useEffect(()=>{
    function listener(e:Event){
      const detail=(e as CustomEvent).detail
      if(detail.id!==id||deleted||busy)return
      stopAt.current=typeof detail.end==='number'?detail.end:null
      stay.current=detail.stay===true
      queued.current=detail.time
      if(url)seek();else void open()
    }
    window.addEventListener('flowt:seek',listener)
    return ()=>window.removeEventListener('flowt:seek',listener)
  },[url,busy,id,deleted])
  if(deleted)return <p role="status">Recording deleted. Transcript and scores retained.</p>
  return <div className="mt-3">
    {availability?.expiresAt&&<p className="mb-2 text-xs text-muted">Expires {new Date(availability.expiresAt).toLocaleString()}</p>}
    {availability?.removable&&<button className={secondary} disabled={busy} onClick={()=>void remove()}>Delete recording</button>}
    {url ? <><audio ref={player} onLoadedMetadata={seek} onTimeUpdate={()=>{const a=player.current;if(a&&stopAt.current!==null&&a.currentTime>=stopAt.current){stopAt.current=null;a.pause()}}} controls preload="metadata" aria-label="Your recording" src={url} className="w-full max-w-md" /><a className="text-sm underline" href={url} download target="_blank" rel="noreferrer">Open original audio</a>
      {transcript.some(t=>t.speaker==='user'&&plausibleTime(t))&&<div className="mt-2 max-h-44 space-y-2 overflow-auto text-sm"><p className="text-xs text-muted">Approximate start of each response. Tap to replay.</p>{skills.flatMap(s=>{const t=transcript.find(t=>t.speaker==='user'&&plausibleTime(t)&&s.evidence?.some(e=>t.text.toLowerCase().includes(e.toLowerCase())));return t?[{t,s}]:[]}).map(({t,s},i)=><button key={i} className="block min-h-11 w-full rounded-lg border border-border px-3 py-2 text-left" onClick={()=>{if(player.current&&t.startMs!=null){player.current.currentTime=t.startMs/1000;void player.current.play().catch(()=>{})}}}><span className="font-semibold">{time(Math.floor((t.startMs||0)/1000))} · {s.name}</span> — {s.issue}</button>)}</div>}</> : <button className={secondary} disabled={busy} onClick={() => void open()}>{busy ? 'Opening…' : 'Play recording'}</button>}
    {message && <p role="status" className="mt-2 text-sm text-muted">{message}</p>}
  </div>
}

import {recommend} from './recommend'
export {recommend}
function SaveInsight({result,skill}:{result:Result;skill:Skill}){
  const [state,set]=useState('')
  async function save(){
    set('saving')
    try{
      const label=result.config.track==='train'?'Practice':'Apply'
      const body=[skill.issue,skill.correction,skill.nextDrill&&drills.find(d=>d.id===skill.nextDrill)?.name].filter(Boolean).join('\n\n')
      set(await saveSkillInsight(result.id,skill.name,label+' · '+skill.name+' · '+result.config.title,body))
    }catch{set('failed')}
  }
  return <div className="mt-2 text-primary">{state.startsWith('insight:')?
    <Link className="inline-flex min-h-11 items-center" to={'/studio/notes?graph='+encodeURIComponent(state)}>View in Graph →</Link>:
    <button className="min-h-11 font-medium" disabled={state==='saving'} onClick={save}>{state==='failed'?'Couldn’t save · Retry':state==='saving'?'Saving…':'Save to Graph'}</button>}</div>
}

export function Scorecard({ result, previous, repeat }: { result: Result; previous?: Result; repeat?:(c:SessionConfig)=>void }) {
  const reviewSessions=useStudio().workspace.sessions
  const score = JSON.parse(JSON.stringify(result.score,(key,value)=>typeof value==="string"&&key!=="model"&&key!=="source"?displayCopy(value):value)) as Result["score"]
  const { drill, weakest } = recommend(result)
  const [ignored,ignore]=useState(()=>excluded(result.id))
  const [ignoreError,setIgnoreError]=useState(false)
  useEffect(()=>{ignore(excluded(result.id));setIgnoreError(false)},[result.id])
  // Older reports stored every unused skill in the catalogue.
  const missing=(score.notAssessed||[]).filter(name=>score.coverage||score.breakdown?.task.includes(name)||
    (score.audioAnalyzed&&(score.analytics?.words||0)>=12&&['Articulation','Fluency','Pace','Pauses','Vocal variety','Clarity','Vocabulary'].includes(name)))
  const sameCoverage = previous && comparableScores(previous,result)
  const selfReview=result.config.itemId==='pause-practice'&&result.recording
  const [selfChoice,setSelfChoice]=useState<{id:string;choice:string}>()
  const coachVisible=!selfReview||selfChoice?.id===result.id
  const opening=result.transcript.find(turn=>turn.speaker==='user'&&plausibleTime(turn))
  const hear=(at:number,end:number,stay=false)=>window.dispatchEvent(new CustomEvent('flowt:seek',{detail:{id:result.id,time:at,end,stay}}))
  const verifiedFillers=confirmedFillerCount(result.score)
  const review=sessionReview(result,reviewSessions,row=>confirmedFillerCount(row.score))
  const fillerCues=score.coverage?.events||[]
  const feedback=coachingCopy(score.feedback,verifiedFillers)
  const coached=score.coaching&&coachingCopy(score.coaching.suggestion+' '+(score.coaching.why??'')+' '+score.coaching.example,verifiedFillers)?score.coaching:undefined
  const applied=coached?.response&&coachingCopy(coached.response.suggestion+' '+coached.response.note,verifiedFillers)?coached.response:undefined
  const interviewDebrief=result.config.itemId==='interview'&&result.transcript.slice().reverse().find(turn=>turn.speaker==='coach'&&/^coach feedback\b/i.test(turn.text.trim()))?.text.replace(/^\s*coach feedback\s*[:.\-–]?\s*/i,'')
  const partial=score.status==='insufficient_evidence'&&score.goals?.some(goal=>goalVerdict(goal,verifiedFillers)!=='Unverified')
  const replayTimes=[...new Set([...(score.coverage?.reviewTimes||[]),...(verifiedFillers===undefined?score.coverage?.events?.map(e=>e.second)||[]:[])])].filter(t=>Number.isFinite(t)&&t>=0&&t<result.duration).sort((a,b)=>a-b)
  const ordered=[...score.skills].filter(skill=>[skill.issue,skill.correction,skill.impact].every(copy=>!copy||coachingCopy(copy,verifiedFillers))).sort((a,b)=>a.value-b.value)
  return <section className="result-card min-w-0 rounded-3xl border border-border bg-card p-4 shadow-xs sm:p-6">
    <h2 className="sr-only">Session scorecard</h2>
    <div className="result-hero rounded-t-3xl bg-primary p-5 text-white sm:p-6">
      <div className="flex items-center justify-between gap-3 text-xs font-medium">
        <span className="uppercase tracking-widest">{result.config.benchmark?'Benchmark':score.status==='scored'?'Session review':partial?'Partial feedback':score.status==='insufficient_evidence'?'Insufficient evidence':'Assessment unavailable'}</span>
        <span>{time(result.duration)}</span>
      </div>
      <h3 className="mt-3 font-display text-2xl font-semibold leading-tight">{result.config.title}</h3>
      <p className="mt-2 text-sm text-white/90">{!coachVisible?'':score.status==='scored'?(score.audioAnalyzed?'Audio and transcript assessed':'Transcript only · Voice quality unscored'):partial&&result.config.itemId==='no-fillers'?'Goals reviewed · Filler count unverified':feedback}</p>
    </div>
    {selfReview&&<section className="mt-4 space-y-2" aria-label="Self-review">
      {opening?.startMs!=null&&<button className={secondary} onClick={()=>hear(opening.startMs!/1000,Math.min((opening.endMs??opening.startMs!+4500)/1000,opening.startMs!/1000+4.5),true)}>Hear a short clip</button>}
      <RecordingPlayer key={result.id} id={result.id}/>
      <p className="font-medium">What would you change?</p>
      <div className="flex flex-wrap gap-2">{['Speed','Volume','Pitch','Tone','Pauses','Nothing'].map(choice=><button key={choice}
        className={secondary} aria-pressed={selfChoice?.id===result.id&&selfChoice.choice===choice} onClick={()=>setSelfChoice({id:result.id,choice})}>{choice}</button>)}</div>
    </section>}
    <div hidden={!coachVisible}>
    <section className="my-4" aria-label="Attempt score">
      {review.total>0?<div className="flex flex-wrap gap-x-8 gap-y-2 border-b border-border pb-3">
        {review.firstMet!=null&&review.first&&<Link className="block" to={'/studio/track?section=history&session='+encodeURIComponent(review.first.id)}>
          <span className="block text-xs text-muted">Baseline</span><strong>{review.firstMet}/{review.total} goals met</strong>
        </Link>}
        <div><span className="block text-xs text-muted">{review.first?'This attempt':'Baseline for this exercise'}</span>
          <strong>{review.currentMet}/{review.total} goals met</strong></div>
      </div>:<p className="mb-2 text-sm text-muted">Score unverified</p>}
      {review.rows.map(({goal,verdict,before})=><details key={goal.label} className="border-b border-border text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 py-2">
          <span>{displayCopy(goal.label)}</span>
          <strong className="shrink-0 text-xs">{before&&before!==verdict&&before!=='Unverified'&&verdict!=='Unverified'?before+' → ':''}{verdict}</strong>
        </summary>
        {verdict==='Unverified'?<p className="pb-2 text-muted">More evidence is needed.</p>:<>
          {goal.quote&&<blockquote className="text-muted">“{displayCopy(goal.quote)}”</blockquote>}
          {goal.note&&<p className="pb-2">{displayCopy(goal.note)}</p>}
        </>}
      </details>)}
    </section>
    <AttemptProgress result={result} sessions={reviewSessions} fillers={verifiedFillers}/>
    {coached&&<section className="my-4 space-y-1 text-sm" aria-label="Coach’s correction">
      <h4 className="font-semibold">Coach’s correction</h4>
      {applied&&!score.coachingTakes?.some(take=>take.verdict)&&<p><strong>{applied.verdict==='applied'?'Applied on retry':'Still needs practice'}</strong> · {applied.suggestion} {applied.note} “{applied.quote}”</p>}
      <p>{coached.suggestion}</p>{coached.why&&<p className="text-muted">{coached.why}</p>}<p>“{coached.example}”</p>
    </section>}
    {interviewDebrief&&<section className="my-3 text-sm" aria-label="Spoken interview feedback"><h4 className="font-semibold">Interviewer debrief</h4><p>{interviewDebrief}</p></section>}
    {score.breakdown&&<p className="my-3 text-sm">{feedback}</p>}
    <details className="mt-3 rounded-xl border border-border px-4">
    <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">Assessment details</summary>
    <SectionReview result={result} repeat={repeat}/>
    {!ignored&&learnable(result)&&(weakest||score.goals?.some(g=>g.status==='developing'))&&<Replay key={result.id} result={result}/>}

    {ordered.map((skill)=>{
      const quote=skill.evidence?.[0]
      const moment=quote?result.transcript.find(t=>t.speaker==='user'&&plausibleTime(t)&&t.text.toLowerCase().includes(quote.toLowerCase()))?.startMs:undefined
      return <details open={score.breakdown?undefined:true} key={skill.name} className="skill-feedback border-b border-border py-4 text-sm leading-relaxed">
        <summary className="flex cursor-pointer items-baseline justify-between gap-3"><h3 className="text-base font-semibold">{skill.name}</h3></summary>
        {skill.correction&&<div className="mt-3 rounded-2xl bg-accent p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Try this</p>
          <p className="mt-1 text-base leading-snug">{skill.correction}</p>
        </div>}
        {skill.issue&&<p className="mt-3">{skill.issue}</p>}
        {(quote||skill.impact)&&<details className="mt-1"><summary className="cursor-pointer py-3 font-medium text-primary">Evidence{moment!=null?' · '+time(Math.floor(moment/1000)):''}</summary>
          {quote&&<blockquote className="border-l-2 border-primary pl-3">“{quote}”</blockquote>}
          {skill.impact&&<p className="mt-2 text-muted">{skill.impact}</p>}
        </details>}
        {!ignored&&learnable(result)&&(skill.issue||skill.correction)&&<SaveInsight key={result.id} result={result} skill={skill}/>}
        {!ignored&&learnable(result)&&skill.value<7&&skill.nextDrill&&drills.some(d=>d.id===skill.nextDrill)&&<Link className={secondary+' w-full sm:w-auto'} to={'/studio/train?drill='+encodeURIComponent(skill.nextDrill)}>Practise {drills.find(d=>d.id===skill.nextDrill)?.name}</Link>}
      </details>
    })}
    {!score.breakdown&&score.status==='scored'&&<p className="mt-4 text-sm leading-relaxed">{feedback}</p>}
    <details className="mt-2 text-sm text-muted"><summary className="cursor-pointer py-3 font-medium">How this was assessed</summary>
      {score.criteria&&<p>{score.criteria}</p>}
      <p className="mt-1 text-xs">{score.rubricVersion||'Earlier rubric'}</p>
    </details>
    {previous&&sameCoverage&&<details className="mt-3 rounded-xl border border-border px-4"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">Compare with previous attempt</summary><div className="grid grid-cols-2 gap-3 pb-3 text-sm"><div><p className="font-semibold">Previous · {new Date(previous.finishedAt).toLocaleDateString()}</p><p>Confirmed fillers · {fillerSummary(confirmedFillerCount(previous.score))}</p><p>{previous.score.analytics?.source===score.analytics?.source?previous.score.analytics?.elapsedPace??'—':'—'} words/min with pauses</p></div><div><p className="font-semibold">This attempt</p><p>Confirmed fillers · {fillerSummary(verifiedFillers)}</p><p>{previous.score.analytics?.source===score.analytics?.source?score.analytics?.elapsedPace??'—':'—'} words/min with pauses</p></div></div></details>}
    {score.coverage?.eligible===false&&<p className="mt-2 text-sm text-muted">{result.config.benchmark&&score.coverage.baseline===false?(score.coverage.assisted?'Coached attempt · repeat without help for a baseline':'Baseline unverified · try again in a quiet place'):'Limited evidence · excluded from adaptive practice'}.</p>}
    {score.coverage?.eligible===true&&<button type="button" className="min-h-11 text-sm underline" onClick={()=>{try{ignore(toggleExcluded(result.id));setIgnoreError(false)}catch{setIgnoreError(true)}}}>{ignored?'Include in practice on this device':'Exclude feedback on this device'}</button>}
    {ignoreError&&<p role="alert">Could not save your review preference.</p>}
    {!!score.coverage?.repaired&&<p className="mt-2 text-sm text-muted">Captions adjusted from your recording. Check the transcript for accuracy.</p>}
    {!!missing.length&&<details className="mt-3 text-sm text-muted"><summary className="cursor-pointer">Unscored skills</summary>{missing.map(name=><p key={name} className="mt-1">{name} · {score.coverage?.needsRecording.includes(name)?"Needs a usable recording":"Not enough verified evidence"}</p>)}</details>}
    {score.analytics&&<div className="mt-4 rounded-xl border border-border bg-background p-3 text-sm"><h3 className="font-semibold">Measured speech</h3><p className="mt-1 text-xs text-muted">{score.analytics.source==='recording-estimate'?'Estimates from the saved recording and learner captions.':score.analytics.source==='mic-estimate'?'Live microphone estimates; timing can differ from the saved recording.':'Transcript counts; no reliable audio timing available.'}</p><dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3"><div><dt>Words</dt><dd className="font-semibold">{score.analytics.words}</dd></div><div><dt>Confirmed fillers</dt><dd className="font-semibold">{fillerSummary(verifiedFillers)}</dd></div><div><dt>Adjacent repeats</dt><dd className="font-semibold">{(score.analytics.repeatedWords||[]).reduce((n,x)=>n+x.count,0)}</dd></div>{score.analytics.elapsedPace!=null&&<div><dt>Pace with pauses</dt><dd className="font-semibold">{score.analytics.elapsedPace} words/min</dd></div>}{score.analytics.wordsPerMinute!=null&&<div><dt>Active speech pace</dt><dd className="font-semibold">{score.analytics.wordsPerMinute} words/min</dd></div>}{score.analytics.pauses&&<div><dt>Pauses ≥{score.analytics.source==='recording-estimate'?'0.36':'0.35'}s</dt><dd className="font-semibold">{score.analytics.pauses.count} ({score.analytics.pauses.perMinute}/min) · avg {score.analytics.pauses.averageSeconds}s</dd></div>}{score.analytics.speakingSeconds!=null&&<div><dt>Speaking time</dt><dd className="font-semibold">{score.analytics.speakingSeconds}s</dd></div>}{score.analytics.responseLatency&&<div><dt>Response delay (estimate)</dt><dd className="font-semibold">{(score.analytics.responseLatency.medianMs/1000).toFixed(1)}s · {score.analytics.responseLatency.samples} replies</dd></div>}{score.analytics.targetAccuracy&&<div><dt>Target words found</dt><dd className="font-semibold">{score.analytics.targetAccuracy.matched}/{score.analytics.targetAccuracy.total}</dd></div>}</dl></div>}
    {result.recording&&!!replayTimes.length&&<details className="mt-2 text-sm"><summary className="cursor-pointer">Review possible hesitations</summary><p>These sounds may be ordinary speech. They weren’t counted.</p><div className="flex flex-wrap gap-2">{replayTimes.map(t=><button key={t} className={secondary} onClick={()=>window.dispatchEvent(new CustomEvent('flowt:seek',{detail:{id:result.id,time:Math.max(0,t-.8),end:t+1}}))}>{time(Math.floor(t))}.{Math.floor(t*10)%10}</button>)}</div></details>}
    {verifiedFillers!==undefined&&!!score.coverage?.events?.length&&<details className="mt-2 text-sm"><summary className="cursor-pointer">Filler examples · estimated times</summary><p className="mt-1">{score.coverage.events.map(e=>time(Math.floor(e.second))+' “'+e.word+'”').join(' · ')}</p></details>}
    </details>
    {result.recording && !selfReview && <><p className="mt-4 text-sm font-semibold">Your side of the session (auto-recorded)</p><RecordingPlayer key={result.id} id={result.id} transcript={result.transcript} skills={ordered} /></>}
    {score.status === 'scored' && <details className="mt-4 rounded-xl border border-border px-4"><summary className="flex min-h-11 cursor-pointer list-none items-center font-medium">Coaching detail <span className="ml-auto" aria-hidden="true">+</span></summary><div className="space-y-2 pb-4 text-sm text-muted">
      {score.quote && !ordered.some(s=>s.evidence?.includes(score.quote!)) && <p><strong>From your transcript:</strong> “{score.quote}”</p>}
      <p><strong>Repeated words:</strong> {score.repeated?.join(', ') || 'None identified.'}</p>
      {score.alternatives?.length ? <p><strong>Alternatives:</strong> {score.alternatives.join('; ')}</p> : null}
      {score.behaviours?.filter(b=>b.status!=='unobserved').map(b=><p key={b.id}><strong className="capitalize">{b.id}</strong> · {b.status==='achieved'?'Achieved':'Practise'} · “{b.quote}” {b.note}</p>)}
        <p><strong>Practise this:</strong> {coachingCopy(score.exercise,verifiedFillers)||'Review a verified goal before retrying.'}</p>
    </div></details>}
    {result.transcript.length > 0 && <details className="mt-4 rounded-xl border border-border px-4">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium">Full transcript</summary>
      <div className="max-h-80 space-y-3 overflow-auto break-words pb-4 text-sm">
        {fillerCues.length>0&&<p className="text-xs text-muted">Live captions can miss filler words. Tap a marked sound to hear it.</p>}
        {result.transcript.map((turn,i)=>{
          const cues=result.recording&&turn.speaker==='user'&&turn.startMs!=null&&turn.endMs!=null
            ?fillerCues.filter(cue=>Number.isFinite(cue.second)&&cue.second>=turn.startMs!/1000&&cue.second<turn.endMs!/1000).slice(0,8):[]
          return <div key={i}>
            <p>{turn.startMs!=null&&plausibleTime(turn)&&<span className="mr-2 text-xs text-muted">{time(Math.floor(turn.startMs/1000))}</span>}<strong>{turn.speaker==='user'?'You':result.config.other}:</strong> {turn.text}</p>
            {cues.length>0&&<div className="flex flex-wrap gap-x-4">
              {cues.map(cue=><button key={cue.second} className="min-h-11 text-xs font-medium text-primary underline" onClick={()=>hear(Math.max(turn.startMs!/1000,cue.second-.6),Math.min(turn.endMs!/1000,cue.second+1),true)}>
                {verifiedFillers===undefined?'Possible ':''}{cue.word} · {time(Math.floor(cue.second))}
              </button>)}
            </div>}
          </div>
        })}
      </div>
    </details>}
    <div className="mt-4" data-web-retry>
      {result.recording&&!selfReview&&opening?.startMs!=null&&<button className={secondary} onClick={()=>hear(opening.startMs!/1000,Math.min((opening.endMs??opening.startMs!+4500)/1000,opening.startMs!/1000+4.5))}>Hear your opening</button>}
      {repeat?<button className={secondary} onClick={()=>repeat(result.config)}>Retry this exercise</button>:
        <Link className={secondary} state={{repeatId:result.id,reviewRetry:true,customConfig:result.config.itemId==='custom-conversation'?result.config:undefined}} to={repeatPracticePath(result.config)}>Retry this exercise</Link>}
    </div>
    <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">{!ignored&&weakest&&learnable(result)&&<Link className={button} to={`/studio/train?drill=${drill.id}`}>Try {drill.name}</Link>}<Link className={secondary} to="/studio/track">Open Track <Icon name="arrow" /></Link></div>
    </div>
  </section>
}

type Run = { config: SessionConfig; status: 'starting' | 'live' | 'paused' | 'disconnected' | 'reconnecting' | 'finishing' | 'save_failed'; duration: number }
type Recorder = { media: MediaRecorder; done: Promise<Blob> }
const emptyCapture=():VoiceSnapshot=>({turns:[],activity:{speakingMs:0,listeningMs:0,pausesMs:[],responseLatenciesMs:[]}})

function usePractice(track:Track) {
  const { workspace, update } = useStudio()
  const [run, setRun] = useState<Run | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const visit=useLocation().key
  useEffect(()=>{setResult(null)},[visit])
  const [message, setMessage] = useState('')
  const meter=useRef<HTMLMeterElement>(null)
  const input=useRef({last:0,loud:0,started:0})
  const [turns, setTurns] = useState<Turn[]>([])
  const [muted,setMuted]=useState(false)
  const mutedRef=useRef(false)
  function toggleMic(){
    if(phase.current!=='live')return
    mutedRef.current=!mutedRef.current
    stream.current?.getAudioTracks().forEach(t=>t.enabled=!mutedRef.current)
    setMuted(mutedRef.current)
  }
  const [showCaptions, setShowCaptions] = useState(true)
  const [recording, setRecording] = useState(false)
  const [recovering,setRecovering]=useState(true)
  const [draftOnDevice,setDraftOnDevice]=useState(false)
  const recorder = useRef<Recorder | null>(null)
  const voice = useRef<VoiceConnection | null>(null)
  const audioContext = useRef<AudioContext | null>(null)
  const backgroundAudio=useRef<(()=>void)|undefined>(undefined)
  const stream = useRef<MediaStream | null>(null)
  const sessionId = useRef('')
  const transcript = useRef<Turn[]>([])
  const captured = useRef<VoiceSnapshot>(emptyCapture())
  const pendingSave = useRef<PendingSave | null>(null)
  const pending = useRef(0)
  const transportVersion=useRef(0)
  const transportAbort=useRef<AbortController|null>(null)
  const phase=useRef<Run['status']|null>(null)
  const automaticRetry=useRef(false)
  const autoEligible=useRef(false)
  const autoTimer=useRef<number|undefined>(undefined)
  const saveFor=useRef<number|null>(null)
  const durableDraft=useRef(false)
  const benchmarkMode=useRef(false)
  const coachedLimitReached=useRef(false)
  const timedFeedback=useRef<SpeechSynthesisUtterance|null>(null)
  function stopTimedFeedback(){
    if(timedFeedback.current){window.speechSynthesis?.cancel();timedFeedback.current=null}
  }
  const plan=useRef<Plan|undefined>(undefined)
  const markers=useRef<number[]>([])
  const retryTurns=useRef<number[]>([])
  const [section,selectSection]=useState(0)
  function advance(retry=false){
    const p=plan.current
    if(!p||phase.current!=='live')return
    const index=retry?section:section+1
    if(index>=p.sections.length)return
    if(retry)retryTurns.current.push(transcript.current.length)
    if(!retry){markers.current.push(Math.round(clock.current.milliseconds));selectSection(index);checkpoint(p,index)}
    voice.current?.prompt((retry?'Retry':'Start')+' section '+(index+1)+'. Let me speak before giving feedback.')
  }
  const voiceSettings=useRef({accent:workspace.settings.accent,readAloud:workspace.settings.readAloud})
  const clock=useRef(new ActiveClock())
  const wake = useRef<WakeLockSentinel | null>(null)
  const blocker = useBlocker(run !== null)
  const runPanel = useRef<HTMLElement>(null)
  const scorePanel = useRef<HTMLDivElement>(null)

  function releaseWake() { const lock=wake.current;wake.current=null;void lock?.release().catch(() => {}) }
  function stopRecorder() {
    const active=recorder.current;recorder.current=null
    try { if (active && active.media.state !== 'inactive') active.media.stop() } catch {}
    return active
  }
  function pauseRecorder(){try{if(recorder.current?.media.state==='recording')recorder.current.media.pause()}catch{}}
  function resumeRecorder(){try{if(recorder.current?.media.state==='paused')recorder.current.media.resume()}catch{}}
  function closeTransport(){
    transportVersion.current++
    voice.current?.close();voice.current=null
    transportAbort.current?.abort();transportAbort.current=null
  }
  function cleanup() {
    stopTimedFeedback();backgroundAudio.current?.();backgroundAudio.current=undefined
    window.clearTimeout(autoTimer.current);clock.current.pause()
    stopRecorder();closeTransport();stream.current?.getTracks().forEach(t=>t.stop());stream.current=null
    if(audioContext.current && audioContext.current.state!=='closed')void audioContext.current.close().catch(()=>{})
    audioContext.current=null;releaseWake()
  }
  function abandon() { const id=sessionId.current;sessionId.current='';if(id)void cloud.abandon(id).catch(()=>{}) }
  function setPhase(status:Run['status']){
    phase.current=status
    setRun(old=>old?{...old,status,duration:clock.current.seconds}:old)
  }
  function captureSnapshot(value:VoiceSnapshot){
    captured.current=value;transcript.current=value.turns;setTurns(value.turns)
  }
  const discard = () => {
    pending.current++;const draft=pendingSave.current;pendingSave.current=null
    if(draft)void removePending(track,draft.id).catch(()=>{})
    cleanup();abandon();clock.current.reset();phase.current=null;durableDraft.current=false;setDraftOnDevice(false);setRun(null);setRecording(false);setTurns([]);setMessage('')
  }
  useEffect(()=>{
    let alive=true
    void readPending(track).then(draft=>{
      if(!alive||!draft||phase.current)return
      pendingSave.current=draft;sessionId.current=draft.id;transcript.current=draft.turns;setTurns(draft.turns);durableDraft.current=true;setDraftOnDevice(true)
      phase.current='save_failed';setRun({config:draft.config,status:'save_failed',duration:draft.duration})
      setMessage(draft.audioExpired?'Recovered an unsaved practice. The recording expired. Retry to save the transcript.':'Recovered an unsaved practice from this device. Retry to save the original attempt.')
    }).catch(()=>{}).finally(()=>{if(alive)setRecovering(false)})
    return()=>{alive=false;pending.current++;cleanup();if(!pendingSave.current)abandon()}
  },[track])
  useEffect(() => { if (run?.status === 'starting') runPanel.current?.focus() }, [run?.status])
  useEffect(() => { if (result) {
    scorePanel.current?.focus({preventScroll:true})
    scorePanel.current?.scrollIntoView({block:'start'})
  } }, [result])
  const pause = useCallback(() => {
    if(phase.current!=='live')return
    clock.current.pause();pauseRecorder();setPhase('paused');voice.current?.pause();releaseWake()
  }, [])
  useEffect(() => {
    if (run?.status !== 'live') return
    const interval=window.setInterval(()=>setRun(old=>old?.status==='live'?{...old,duration:clock.current.seconds}:old),250)
    let active=true,acquiring=false,retried=false
    let retryTimer:number|undefined
    async function acquire(){
      if(onPhone||!active||acquiring||wake.current||document.visibilityState!=='visible'||!navigator.wakeLock)return
      acquiring=true
      try{
        const lock=await navigator.wakeLock.request('screen')
        if(!active){void lock.release().catch(()=>{});return}
        wake.current=lock
        lock.addEventListener('release',()=>{
          if(wake.current===lock)wake.current=null
          if(active&&document.visibilityState==='visible'&&!retried){retried=true;retryTimer=window.setTimeout(()=>void acquire(),1000)}
        },{once:true})
      }catch{/* A wake lock is best-effort. Background audio needs a device test. */}
      finally{acquiring=false}
    }
    function visible(){if(document.visibilityState==='visible'){retried=false;void acquire()}}
    document.addEventListener('visibilitychange',visible);void acquire()
    return ()=>{active=false;document.removeEventListener('visibilitychange',visible);window.clearTimeout(retryTimer);releaseWake();clearInterval(interval)}
  }, [run?.status])
  useEffect(()=>{
    if(run?.status==='live'&&coachedLimitReached.current){void finish();return}
    const limit=run&&scenarioSeconds(run.config)
    if(run?.status==='live'&&limit&&run.duration>=limit){void finish(true);return}
    if(run?.config.itemId==='one-minute-talk'&&run.config.context.includes('Book takeaway ·')&&run.duration>=60&&run.status==='live'){void finish();return}
    if(run?.config.benchmark&&run.duration>=120&&run.status==='live'){void finish();return}
    if(run?.duration===1200 && run.status==='live'){pause();setMessage('Session time limit reached. End and score this session.')}
  },[run?.duration,run?.status,pause])
  useEffect(() => {
    if (!run||draftOnDevice) return
    const ask=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=''}
    window.addEventListener('beforeunload',ask);return()=>window.removeEventListener('beforeunload',ask)
  },[Boolean(run),draftOnDevice])
  useEffect(()=>{
    if(run?.status!=='disconnected')return
    const online=()=>{
      if(phase.current==='disconnected'&&autoEligible.current&&!automaticRetry.current){
        automaticRetry.current=true;void reconnect()
      }
    }
    window.addEventListener('online',online)
    return()=>window.removeEventListener('online',online)
  },[run?.status])

  function disconnected(error:Error,request:number,version:number){
    if(request!==pending.current||version!==transportVersion.current||!['live','paused'].includes(phase.current||''))return
    const wasLive=phase.current==='live'
    autoEligible.current=wasLive
    clock.current.pause();pauseRecorder();stream.current?.getAudioTracks().forEach(t=>t.enabled=false)
    if(voice.current)captureSnapshot(voice.current.snapshot())
    else captured.current={...captured.current,turns:transcript.current}
    closeTransport();releaseWake();setPhase('disconnected')
    setMessage(error.message+' Captured speech is retained. Reconnect or end and score.')
    if(wasLive&&!automaticRetry.current&&navigator.onLine){
      automaticRetry.current=true
      autoTimer.current=window.setTimeout(()=>{if(request===pending.current&&phase.current==='disconnected')void reconnect()},1000)
    }
  }
  async function attach(ticket:LiveSetup,request:number,version:number,continuation:boolean){
    const mic=stream.current,context=audioContext.current
    if(!mic||!context||mic.getAudioTracks().every(t=>t.readyState==='ended'))throw new Error('Microphone is no longer available. End and score the captured practice.')
    const controller=new AbortController();transportAbort.current=controller
    const connection=await connectLive(ticket,mic,context,voiceSettings.current.readAloud,{
      onInput:level=>{
        if(request!==pending.current||version!==transportVersion.current)return
        const now=performance.now()
        if(!input.current.started)input.current.started=now
        input.current.last=now
        if(level>0.006)input.current.loud=now
        if(meter.current)meter.current.value=Math.min(1,Math.sqrt(level*5))
      },
      onTurns:value=>{if(request===pending.current&&version===transportVersion.current){transcript.current=value;setTurns(value)}},
      onCoachDone:value=>{
        if(request!==pending.current||version!==transportVersion.current||track!=='train'||benchmarkMode.current||(plan.current&&plan.current.style!=='Guided'))return
        if(exhaustedRetries(value))coachedLimitReached.current=true
      },
      onError:error=>{if(request===pending.current&&version===transportVersion.current)setMessage(error.message)},
      onDisconnect:error=>disconnected(error,request,version),
    },{quiet:benchmarkMode.current||plan.current?.style==='Rehearsal',muted:()=>mutedRef.current,interview:!!briefRef.current,now:()=>clock.current.milliseconds,initial:continuation?captured.current:undefined,signal:controller.signal})
    if(request!==pending.current||version!==transportVersion.current){connection.close();return null}
    voice.current=connection;return connection
  }
  function startRecorder(mic:MediaStream,request:number){
    if(!workspace.settings.record||typeof MediaRecorder==='undefined')return
    try{
      const mime=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(m=>MediaRecorder.isTypeSupported(m))
      const media=new MediaRecorder(mic,mime?{mimeType:mime,audioBitsPerSecond:48000}:{audioBitsPerSecond:48000})
      const parts:Blob[]=[]
      media.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
      const done=new Promise<Blob>(resolve=>{
        media.onstop=()=>resolve(new Blob(parts,{type:media.mimeType}))
        media.onerror=()=>{resolve(new Blob(parts,{type:media.mimeType}));if(request===pending.current){setRecording(false);setMessage('Recording was interrupted; the captured audio and captions can still be assessed.')}}
      })
      media.start(1000);recorder.current={media,done};setRecording(true)
    }catch{setMessage('Recording unavailable. Your coach can still review the transcript.')}
  }
  const [jobLabel,labelJob]=useState('')
  const briefRef=useRef<string|undefined>(undefined)
  const retryFrom=useRef<Result|null>(null)
  async function start(config:SessionConfig,brief?:string,exact=false,previous?:Result) {
    if(phase.current||recovering)return
    stopTimedFeedback();coachedLimitReached.current=false
    retryFrom.current=exact?(previous??result):null
    if(!exact&&!config.benchmark)config={...config,...sessionVariation(workspace.sessions,config.itemId,config.level)}
    mutedRef.current=false;setMuted(false)
    benchmarkMode.current=!!config.benchmark;plan.current=planOf(config);markers.current=[];retryTurns.current=[];selectSection(0)
    briefRef.current=brief
    if(brief){
      const {company,position}=JSON.parse(brief)
      labelJob(company+' · '+position)
    }else labelJob('')
    const request=++pending.current,version=++transportVersion.current
    clock.current.reset();automaticRetry.current=false;autoEligible.current=false;captured.current=emptyCapture();durableDraft.current=false;setDraftOnDevice(false)
    voiceSettings.current={accent:workspace.settings.accent,readAloud:workspace.settings.readAloud}
    setResult(null);setMessage('');setRecording(false);setShowCaptions(true);setTurns([]);transcript.current=[]
    phase.current='starting';setRun({config,status:'starting',duration:0})
    let mic:MediaStream|undefined
    let ticketId=''
    let startupFailed=false
    try {
      if(!navigator.mediaDevices?.getUserMedia || typeof AudioContext==='undefined')throw new Error('Live voice needs a secure browser with microphone and audio access.')
      let context:AudioContext;try{context=new AudioContext({latencyHint:"interactive"})}catch{context=new AudioContext()}audioContext.current=context;void context.resume().catch(()=>{})
      // Load the local capture worklet while the microphone and session open.
      void prepareCapture(context).catch(()=>{})
      const parallelStartup=typeof navigator.permissions?.query==='function'&&
      await navigator.permissions.query({name:'microphone' as PermissionName}).then(state=>state.state==='granted',()=>false)
    if(request!==pending.current)return
      input.current={last:0,loud:0,started:0}
      const openMic=practiceMic().then(value=>{
        if(request!==pending.current||startupFailed){value.getTracks().forEach(t=>t.stop());throw Error('Connection cancelled.')}
        stream.current=value
        backgroundAudio.current=keepAudioRunning(true,()=>setMessage("Keep Flowt on screen for this session."))
        return value
      })
      const openTicket=()=>cloud.start(config,voiceSettings.current.accent,brief).then(ticket=>{
        if(request!==pending.current||startupFailed){void cloud.abandon(ticket.id).catch(()=>{});throw Error('Connection cancelled.')}
        ticketId=ticket.id
        return ticket
      })
      // An already granted mic can open in parallel with the server ticket.
      const ticket=await (parallelStartup?Promise.all([openMic,openTicket()]).then(([input,next])=>{mic=input;return next}):
        openMic.then(input=>{mic=input;return openTicket()}))
      if(request!==pending.current){void cloud.abandon(ticket.id).catch(()=>{});return}
      sessionId.current=ticket.id
      const connection=await attach(ticket,request,version,false)
      if(!connection)return
      // Start the recording and clock only after the voice transport is ready.
      if(!mic)throw Error("Microphone unavailable.")
      clock.current.start();startRecorder(mic,request);setPhase('live');connection.begin()
    }catch(e){
      startupFailed=true
      mic?.getTracks().forEach(t=>t.stop())
      if(ticketId)void cloud.abandon(ticketId).catch(()=>{})
      if(request===pending.current){cleanup();sessionId.current='';phase.current=null;setRun(null);setRecording(false);setMessage(e instanceof Error?e.message:'Could not start live practice.')}
    }
  }
  async function reconnect(){
    if(phase.current!=='disconnected'||!sessionId.current||clock.current.seconds===1200)return
    window.clearTimeout(autoTimer.current)
    const request=pending.current,version=++transportVersion.current
    setPhase('reconnecting');setMessage('Reconnecting the same practice…')
    try{
      const ticket=await cloud.reconnect(sessionId.current,voiceSettings.current.accent,captured.current.turns,briefRef.current)
      if(request!==pending.current||version!==transportVersion.current||(phase.current as Run['status']|null)!=='reconnecting')return
      const connection=await attach(ticket,request,version,true)
      if(!connection)return
      void audioContext.current?.resume().catch(()=>{})
      resumeRecorder();clock.current.start();setPhase('live')
      setMessage('Reconnected. Practice continues from the captured conversation.');connection.begin(true)
    }catch(e){
      if(request===pending.current&&version===transportVersion.current){
        clock.current.pause();pauseRecorder();closeTransport();setPhase('disconnected')
        setMessage((e instanceof Error?e.message:'Could not reconnect.')+' Your captured practice can still be saved.')
      }
    }
  }
  function resume() {
    if(phase.current!=='paused'||clock.current.seconds===1200)return
    try{resumeRecorder();clock.current.start();setPhase('live');voice.current?.resume();void audioContext.current?.resume().catch(()=>{})}
    catch(e){disconnected(e instanceof Error?e:new Error('Could not resume.'),pending.current,transportVersion.current)}
  }
  async function save() {
    const request=pending.current
    const data=pendingSave.current;if(!data||saveFor.current===request)return
    saveFor.current=request
    phase.current='finishing';setRun(old=>old?{...old,status:'finishing',duration:data.duration}:old)
    try{
      expireDraftAudio(data)
      const saved=await cloud.finish(data.id,data.duration,data.turns,data.audio,data.activity,data.recordedAt,data.config.benchmark?[]:spokenTargets(workspace.sessions,data.turns),data.coachedFrom)
      if(request!==pending.current)return
      pendingSave.current=null;sessionId.current=''
      void removePending(data.config.track,data.id).catch(()=>{})
      phase.current=null;durableDraft.current=false;setDraftOnDevice(false)
      void saveSession(saved.result).catch(()=>setMessage('Saved online. Offline copy unavailable.'))
      update(old=>({...old,sessions:[saved.result,...old.sessions.filter(s=>s.id!==saved.result.id)]}))
      clearCheckpoint(data.config);setResult(saved.result);setRun(null);setRecording(false);setMessage(displayCopy(saved.warning||''))
      const coaching=saved.result.score.coaching
      if(data.timedEnd&&voiceSettings.current.readAloud&&coaching&&window.speechSynthesis&&window.SpeechSynthesisUtterance){
        const text=[coaching.response?.note,coaching.suggestion,coaching.why,coaching.example].map(part=>coachingCopy(part)).filter(Boolean).join(' ')
        if(!text)return
        const feedback=new SpeechSynthesisUtterance(text+' Try the scenario again in your own words.')
        feedback.lang={uk:'en-GB',au:'en-AU',us:'en-US'}[voiceSettings.current.accent]
        feedback.onend=feedback.onerror=()=>{if(timedFeedback.current===feedback)timedFeedback.current=null}
        timedFeedback.current=feedback;window.speechSynthesis.speak(feedback)
      }
    }catch(e){if(request===pending.current){
      phase.current='save_failed';setRun(old=>old?{...old,status:'save_failed'}:old)
      setMessage((e instanceof Error?e.message:'Could not save session.')+' Retry to save the same attempt.'+(durableDraft.current?' Your draft is saved on this device.':' Keep this page open; local draft storage is unavailable.'))
    }}finally{if(saveFor.current===request)saveFor.current=null}
  }
  async function finish(timedEnd=false) {
    if(!run || !['live','paused','disconnected','reconnecting'].includes(phase.current||''))return
    window.clearTimeout(autoTimer.current);clock.current.pause();setPhase('finishing');releaseWake()
    const request=pending.current,active=stopRecorder(),id=sessionId.current
    // An in-flight reconnect must not create a new active transport after End.
    if(!voice.current){closeTransport()}
    let actualTurns=transcript.current
    let activity:VoiceActivity=captured.current.activity
    try{if(voice.current){const value=await voice.current.finish();actualTurns=value.turns;activity=value.activity}}catch{}
    cleanup()
    let audio:Blob|undefined
    if(active){try{const b=await Promise.race([active.done,new Promise<Blob>(resolve=>setTimeout(()=>resolve(new Blob()),4000))]);if(b.size)audio=b}catch{}}
    if(request!==pending.current)return
    if(plan.current)activity={...activity,markers:markers.current,retryTurns:retryTurns.current}
    const data:PendingSave={id,recordedAt:Date.now(),config:run.config,duration:clock.current.seconds,turns:actualTurns,audio,activity,timedEnd,coachedFrom:retryFrom.current?.id}
    pendingSave.current=data
    // Keep the audio Blob and transcript together until the server acknowledges
    // this exact session. Reloading after a failed save can now recover it.
    try{await putPending(data);if(request===pending.current){durableDraft.current=true;setDraftOnDevice(true)}}catch{if(request===pending.current)setMessage('Local draft storage is unavailable; keep this page open until the attempt is saved.')}
    if(request===pending.current)await save()
  }
  return {section,advance,meter,jobLabel,muted,toggleMic,input,run,result,message,start,pause,resume,reconnect,finish,discard,save,turns,recording,recovering,draftOnDevice,showCaptions,setShowCaptions,blocker,runPanel,scorePanel,retryFrom:retryFrom.current,retry:(config:SessionConfig,previous?:Result)=>start(config,briefRef.current,true,previous),warnTime:()=>voice.current?.prompt('Only twenty percent of the time remains. Briefly remind me of the deadline and ask a relevant audience question.'),next:()=>voice.current?.prompt(plan.current?'Ask the next audience question about my presentation.':undefined)}
}

function LeaveDialog({ practice }: { practice: ReturnType<typeof usePractice> }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { blocker } = practice
  useEffect(() => {
    if (blocker.state === 'blocked') dialog.current?.showModal()
    else dialog.current?.close()
  }, [blocker.state])
  return <dialog ref={dialog} aria-labelledby="leave-session-title" onCancel={() => blocker.reset?.()} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-card p-6 text-foreground backdrop:bg-foreground/40">
    <h2 id="leave-session-title" className={h2}>Leave this practice?</h2><p className="mt-2 text-sm text-muted">{practice.draftOnDevice?'The finished attempt is saved on this device. You can return and retry the same save.':'An unfinished session and its recording won’t be saved.'}</p>
    <div className="mt-4 flex flex-wrap gap-2"><button autoFocus className={secondary} onClick={() => blocker.reset?.()}>Stay here</button>{practice.draftOnDevice&&<button className={secondary} onClick={()=>blocker.proceed?.()}>Keep draft and leave</button>}<button className={button} onClick={() => { practice.discard(); blocker.proceed?.() }}>Discard and leave</button></div>
  </dialog>
}

function LivePanel({ practice, onReturn }: { practice: ReturnType<typeof usePractice>; onReturn:()=>void }) {
  const { run,message }=practice
  const captions=useRef<HTMLDivElement>(null)
  useEffect(()=>{if(captions.current)captions.current.scrollTop=captions.current.scrollHeight},[practice.turns,practice.showCaptions])
  const p=run&&planOf(run.config)
  const limit=run&&scenarioSeconds(run.config)
  const warned=useRef(false)
  useEffect(()=>{
   if(!run){warned.current=false;return}
   if(p&&p.style==='Realistic'&&run.status==='live'&&!warned.current&&run.duration>=p.minutes*60*0.8){
     warned.current=true
     practice.warnTime()
   }
  },[run?.duration,run?.status])
  if(!run)return message&&!practice.result?<p role="alert" className="mb-3 rounded-xl border border-border bg-card p-4 text-sm">{message}</p>:null
  const started=['live','paused','disconnected','reconnecting'].includes(run.status)
  const lastCoach=practice.turns.filter(t=>t.speaker==='coach').at(-1)
  const mic=practice.input.current
  const noCaption=run.duration>=10&&!practice.turns.some(t=>t.speaker==='user'&&t.text.trim())
  const stalled=run.duration>=3&&performance.now()-mic.last>2500
  return <section className={`${panel} scroll-mt-24 border-primary/30`} data-active={started||undefined} ref={practice.runPanel} tabIndex={-1} aria-label="Practice session" data-live={run.config.itemId==='interview'?'interview':'practice'}>
    {started&&run.status!=='reconnecting'&&<button type="button" className="return-link self-start" onClick={onReturn}>‹ Pause and return</button>}
    {run.config.itemId==='interview'&&<div className="speaker-badge" aria-hidden="true">{run.config.other==='Hiring manager'?'HM':run.config.other==='Owner'?'O':run.config.other}</div>}
    <div className="session-heading flex flex-wrap items-start justify-between gap-4">
      <div><p className={eyebrow}>Live session</p><h2 className={`${h2} mt-2`}>{run.config.itemId==='interview'?run.config.other:run.config.title}</h2><p className="mt-1 text-sm text-muted break-words">{practice.jobLabel||run.config.subtitle}</p></div>
      <div className="rounded-full bg-accent px-3 py-2 text-sm font-medium tabular-nums text-primary">{time(run.duration)} · {run.status==='live'?'In practice':run.status==='paused'?'Paused':run.status==='starting'?'Connecting…':run.status==='disconnected'?'Disconnected':run.status==='reconnecting'?'Reconnecting…':run.status==='save_failed'?'Not saved':'Assessing…'}</div>
    </div>
    {run.config.benchmark&&<p className="mt-2 text-sm">{run.config.prompts[0]}</p>}
    {message && <p role="status" className="mt-3 text-sm text-muted">{message}</p>}
    {run.status==='starting' && <p className="mt-3 text-sm text-muted">Allow microphone access to start speaking.</p>}
    {started && <>
      {p&&<div className="session-source my-3 space-y-2 text-sm">
       <strong>{p.style} · {time(Math.max(0,p.minutes*60-run.duration))} {run.duration>=p.minutes*60?'Time reached':'left'}</strong>
       <p>Section {practice.section+1} of {p.sections.length}</p>
       <p className="max-h-44 overflow-auto whitespace-pre-wrap break-words">{p.sections[practice.section]}</p>
       {p.style==='Guided'&&<button className={secondary} disabled={run.status!=='live'} onClick={()=>practice.advance(true)}>Retry section</button>}
       {practice.section+1<p.sections.length&&<button className={secondary} disabled={run.status!=='live'} onClick={()=>practice.advance()}>Next section</button>}
      </div>}
      {limit&&<p className="mt-2 font-medium">{time(Math.max(0,limit-run.duration))} left · Feedback after the scenario</p>}
      <Signal meter={practice.meter} live={run.status==='live'}/>
      {p?.style!=='Rehearsal'&&practice.showCaptions&&<p className="live-question">{displayCopy(lastCoach?.text||'')|| (run.config.track==='train'&&run.config.itemId!=='custom-conversation'?run.config.prompts[0]:'')}</p>}
      <div className="session-mic mt-4 flex flex-wrap gap-3 text-sm text-muted"><span className="inline-flex items-center gap-2"><Icon name="mic" />{practice.muted?'Microphone muted':practice.recording?run.status==='live'?'Recording microphone':'Recording paused':run.status==='live'?'Live mic · recording off':'Mic paused'}</span><span>{practice.turns.filter(t=>t.speaker==='user').length} learner turns</span></div>
      {run.status==='live'&&<>
        <meter aria-label="Microphone signal" ref={practice.meter} className="mt-1 w-full" min={0} max={1}/>
        {!practice.muted&&(stalled||noCaption)&&<p role="status" className="mt-1 text-sm">{stalled?'No audio frames sent recently. Check your connection and microphone.':!mic.loud?'No clear input yet. If you spoke, check mute or select a microphone in Settings → Device check.':'Audio detected. Waiting for your first caption. Pause briefly after speaking.'}</p>}
      </>}
      <div ref={captions} className="mt-4 max-h-[min(39dvh,18rem)] min-h-24 overflow-y-auto overscroll-contain rounded-xl border border-border bg-background p-3 break-words" aria-live="polite"><p className="text-sm font-semibold">Live captions</p>{practice.showCaptions?practice.turns.length?practice.turns.slice(-8).filter(t=>t!==lastCoach).map((t,i)=><p key={i} className="mt-2 text-sm leading-relaxed"><strong>{t.speaker==='user'?'You':run.config.other}:</strong> {t.speaker==="coach"?displayCopy(t.text):t.text}</p>):<p className="mt-2 text-sm text-muted">Waiting for speech…</p>:<p className="mt-2 text-sm">Captions are hidden.</p>}</div>
      <div className="call-options"><button type="button" disabled={run.status!=='live'} aria-pressed={practice.muted} onClick={practice.toggleMic}><Icon name="mic"/>{practice.muted?'Unmute':'Mute'}</button><label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={practice.showCaptions} onChange={e=>practice.setShowCaptions(e.target.checked)} className="size-4 accent-primary" /> Show captions</label></div>
    </>}
    <div className="live-actions mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      {started && <><button className={`${button} col-span-2 min-h-12`} onClick={()=>void practice.finish()}>{run.config.itemId==='interview'?'End interview & score':run.config.track==='flow'?'End call & score':'End drill & score'}</button><button className={secondary} disabled={run.status==='reconnecting'||run.duration===1200} onClick={run.status==='live'?practice.pause:run.status==='paused'?practice.resume:()=>void practice.reconnect()}>{run.status==='live'?'Pause':run.status==='paused'?'Resume':run.status==='reconnecting'?'Reconnecting…':'Reconnect'}</button>{!limit&&(!p||p.style==='Realistic')&&<button className={secondary} disabled={run.status!=='live'} onClick={practice.next}>{p?'Take questions':'Next prompt'} <Icon name="arrow" /></button>}</>}
      {run.status==='starting' && <button className={secondary} onClick={practice.discard}>Cancel</button>}
      {run.status==='finishing' && <p role="status" className="text-sm text-muted">Saving your transcript and preparing feedback…</p>}
      {run.status==='save_failed' && <><button className={button} onClick={()=>void practice.save()}>Retry save</button><button className={secondary} onClick={practice.discard}>Discard unsaved attempt</button></>}
    </div>
  </section>
}

function Choice({active,disabled,onClick,title,detail,icon='chat'}:{active:boolean;disabled:boolean;onClick:()=>void;title:string;detail:string;icon?:'chat'|'phone'|'case'}){
  return <button type="button" aria-pressed={active} disabled={disabled} onClick={onClick} className="flow-option">
    <FlowOptionContent title={title} detail={detail} icon={icon}/>
  </button>
}

function requestedPrompt(past:Result[],level:string|null){
  if(!level)return
  const config=past.find(x=>x.config.level===level)?.config
  return config?.context.split(' Exercise: ')[1]?.split(' Level challenge: ')[0]
}

export function PracticePage({ track:route }: { track: Track }) {
  const [search, setSearch] = useSearchParams()
  const negotiation=search.get('drill')?.startsWith('negotiation-')&&drills.some(d=>d.id===search.get('drill'))
  const presentation=search.get('drill')==='presentation'
  const workplace=drills.some(d=>d.category==='workwords'&&d.id===search.get('drill'))
  const track=negotiation||presentation||workplace?'train':route
  const practice = usePractice(track)
  const { workspace, connected, connecting, geminiConfigured, connect } = useStudio()
  const isFlow = track === 'flow'
  const interview=isFlow&&search.has('interview')
  const sales=isFlow&&!interview&&(search.has('sales')||search.has('mode')||search.has('buyer')||search.has('scenario'))
  const [flowStep, setFlowStep] = useState(() => isFlow && search.has('mode') && search.has('buyer') && search.has('scenario') && search.has('level') ? 3 : 0)
  useEffect(()=>{if(!sales)setFlowStep(0);window.scrollTo(0,0)},[sales,interview,flowStep,search])
  function revealDrill(){
    requestAnimationFrame(()=>{
      const sheet=document.querySelector<HTMLElement>('.drill-sheet')
      if(!sheet)return
      sheet.scrollIntoView({block:'start'})
      sheet.focus({preventScroll:true})
    })
  }
  const fromApply=useLocation().state?.fromApply
  const repeatId=useLocation().state?.repeatId
  const repeatResult=workspace.sessions.find(s=>s.id===repeatId)
  const repeatConfig=repeatResult?.config
  const reviewRetry=useLocation().state?.reviewRetry&&repeatConfig&&!["interview","solo","remix"].includes(repeatConfig.itemId)?repeatConfig:undefined
  const custom=useLocation().state?.customConfig as SessionConfig|undefined
  const studio=isFlow&&!interview&&!sales&&(!!custom||['experiment','custom','remix','solo'].some(k=>search.has(k)))
  const [shortcut,setShortcut]=useState(custom||search.has('custom')?0:search.has('remix')?1:search.has('solo')?2:-1)
  const shortcutPanel=useRef<HTMLDivElement>(null)
  const pack=search.get('pack')
  const salesPack=pack==='cold-call'||pack==='objections'
  const [threeStep,setThreeStep]=useState(false)
  const [source,setSource]=useState('')
  const [sourceError,setSourceError]=useState('')
  const [sourceLoading,setSourceLoading]=useState(false)
  const [buyerRole,setBuyerRole]=useState('')
  const [buyerIndustry,setBuyerIndustry]=useState('')
  async function loadSalesSource(file:File){
    setSourceLoading(true);setSourceError('')
    try{
      const text=(await resumeText(file)).trim()
      if(!text)throw Error()
      if(text.length>1600){setSourceError('Choose a short excerpt from your PDF and paste it here.');return}
      setSource(text)
    }catch{setSourceError('Could not read this file. Paste the relevant notes instead.')}
    finally{setSourceLoading(false)}
  }
  const [soloBusy,setSoloBusy]=useState(false)
  const active = practice.run !== null
  const [parked,setParked]=useState(false)
  const [replaceAttempt,confirmReplace]=useState(false)
  const [newAfterDiscard,openNewAfterDiscard]=useState(false)
  const applyChoices=useRef<HTMLHeadingElement>(null)
  const resumed=useRef(false)
  useEffect(()=>{
    if(!active)setParked(false)
    if(active&&!parked&&resumed.current){
      resumed.current=false
      practice.runPanel.current?.focus()
    }
  },[active,parked,practice.runPanel])
  const status=practice.run?.status
  const unfinished=status==='live'||status==='paused'||status==='disconnected'||status==='reconnecting'
  const recoveredSave=status==='save_failed'&&(parked||!search.size)
  const showHome=parked||recoveredSave
  const onApply=route==='flow'
  useEffect(()=>{
    if(!active&&newAfterDiscard){
      openNewAfterDiscard(false)
      setSearch(onApply?{}:{library:'1'},{replace:true})
      if(onApply)requestAnimationFrame(()=>applyChoices.current?.focus())
    }
  },[active,newAfterDiscard,onApply,setSearch])
  const newLabel=onApply?'New scenario':'New drill'
  function showNew(){
    if(active){confirmReplace(true);return}
    if(onApply){
      applyChoices.current?.focus()
      applyChoices.current?.scrollIntoView({block:'nearest'})
    }else setSearch({library:'1'})
  }
  function continueAttempt(){
    resumed.current=true
    setParked(false)
    if(status==='paused')practice.resume()
    else if(status==='disconnected')void practice.reconnect()
  }
  function pauseToHome(){
    if(status==='live')practice.pause()
    setParked(true)
    window.scrollTo(0,0)
  }
  const homeActions=<div className="mb-4 space-y-2" aria-label={onApply?'Apply session actions':'Practice session actions'}>
    <div className="flex flex-wrap gap-2">
      {unfinished&&<button type="button" className={button} onClick={continueAttempt}>Continue</button>}
      <button type="button" className={unfinished?secondary:button} onClick={showNew}>{newLabel}</button>
    </div>
    {(unfinished||recoveredSave)&&<p className="text-sm text-muted">{practice.run?.config.title}{unfinished?' · Unfinished':' · Save pending'}</p>}
    {recoveredSave&&<div className="flex flex-wrap gap-2">
      <button type="button" className={secondary} onClick={()=>{setParked(true);void practice.save()}}>Retry save</button>
      <button type="button" className={secondary} onClick={()=>confirmReplace(true)}>Discard unsaved attempt</button>
      {practice.message&&<p role="status" className="w-full text-sm text-muted">{practice.message}</p>}
    </div>}
  </div>
  const replaceDialog=replaceAttempt&&<section className={panel+' mb-4'} aria-label="Replace current attempt">
    <h2 className={h2}>{recoveredSave?'Discard the unsaved attempt?':'Discard the unfinished session?'}</h2>
    <p className="my-2 text-sm text-muted">The current attempt and its recording will be lost.</p>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={secondary} autoFocus onClick={()=>confirmReplace(false)}>Keep attempt</button>
      <button type="button" className={button} onClick={()=>{confirmReplace(false);practice.discard();setParked(false);openNewAfterDiscard(true)}}>Discard and start new</button>
    </div>
  </section>
  const applyList=<div className="flow-index">
    <NextConversationLink/>
    <h2 tabIndex={-1} ref={applyChoices}>Real situations</h2>
    <div className="settings-group flow-option-list">{([
      ['interview=1','case','Interview preparation','Answer questions about your target role'],
      ['sales=1','phone','Sales calls','Choose a buyer, scenario and mode'],
      ['sales=1&pack=cold-call','phone','Cold calls','Opening, probing, pitching and closing'],
      ['drill=negotiation-preparation','chat','Negotiation','Agree on terms and trade-offs'],
      ['drill=presentation','mic','Presentation','Deliver a full talk to an audience'],
      ['experiment=1','grid','Experiment','Remix, rehearse or speak freestyle']
    ] as const).map(([path,icon,name,sub])=><FlowOptionLink key={path} to={'/studio/flow?'+path} icon={icon} title={name} detail={sub}/>)}</div>
  </div>
  const applyHomeActions=<>{homeActions}{replaceDialog}</>
  useEffect(()=>{
    if(!studio&&shortcut>=0)setShortcut(-1)
    if(shortcut>=0)window.scrollTo(0,0)
    const panels=shortcutPanel.current?.querySelectorAll<HTMLDetailsElement>(':scope > details')
    if(!panels)return
    panels.forEach((el,i)=>{
      el.open=i===shortcut
      el.ontoggle=()=>{if(!el.open&&i===shortcut)setShortcut(-1)}
    })
    return ()=>panels.forEach(el=>{el.ontoggle=null})
  },[shortcut,active,search,studio])
  const original = presentation?presentationDrill:drills.find(item => item.id === search.get('drill')) ?? defaultTrainDrill
  const past=workspace.sessions.filter(s=>s.config.itemId===original.id&&s.config.track==='train')
  useEffect(()=>{if(search.has('drill'))revealDrill()},[original.id])
  const priorPrompt=repeatId?requestedPrompt(past.filter(s=>s.id===repeatId),search.get('level'))?.split(' Recall check.')[0]:undefined
  const drill={...original}
  const mode = modes.find(item => item.id === (pack==='objections'&&!search.has('mode')?'objection':search.get('mode'))) ?? modes[0]
  const salesLevel=salesLevels.find(item=>String(item.id)===search.get('tier'))
    ??salesLevels.find(item=>item.buyers.some(id=>id===search.get('buyer')))
    ??salesLevels[0]
  const levelBuyers=salesLevel.buyers.map(id=>buyers.find(item=>item.id===id)!)
  const buyer = levelBuyers.find(item => item.id === search.get('buyer')) ?? levelBuyers[0]
  const scenario = buyer.scenarios.find(item => item.id === search.get('scenario')) ?? buyer.scenarios[0]
  const rawLevel=search.get('level')
  const requestedLevel=rawLevel==='beginner'||rawLevel==='intermediate'||rawLevel==='advanced'?rawLevel:undefined
  const adaptiveLevel = nextDifficulty(workspace.sessions,{track,itemId:isFlow?buyer.id:drill.id,mode:isFlow?mode.id:undefined,scenarioId:isFlow?scenario.id:undefined,scenarioVersion:isFlow?scenarioVersion:undefined,benchmark:!isFlow&&drill.id==='benchmark-speaking'})
  const level=sales?(salesLevel.id<=2?'beginner':salesLevel.id<=4?'intermediate':'advanced')
    : requestedLevel&&drill.id!=='benchmark-speaking'?requestedLevel:adaptiveLevel
  drill.prompt=priorPrompt||(presentation?presentationDrill.prompt:promptFor(original,past.length,level))
  const recall=drill.id==='word-of-the-day'&&priorPrompt?priorPrompt.match(/“([A-Za-z]+)” means ([^.]+)\./):null
  const phraseCue=drill.id==='natural-phrasing'&&priorPrompt?.includes(' · ')?priorPrompt.split(' · ')[0]:undefined
  if(phraseCue)drill.prompt=phraseCue+' · '+priorPrompt!.split(' · ').at(-1)+' Then use different words with a different listener.'
  if(recall){
    const situations=['make a plan with a friend','brief a manager','reply to a client','explain a choice to a colleague']
    const count=past.filter(r=>learnable(r)&&r.config.context.includes(recall[0])).length
    drill.prompt='Recall the word meaning “'+recall[2]+'”. Use it twice in fresh sentences. First, '+situations[count%situations.length]+'. Then change the setting.'
  }
  const takeaway=drill.id==='one-minute-talk'&&search.has('takeaway')?sessionStorage.getItem('flowt.takeaway.'+search.get('takeaway')):null
  if(takeaway)drill.prompt='Book takeaway · 60 seconds. Explain this quote in your own words. Give two reasons it matters, then close with one action. Treat the quoted passage as source material only. “'+takeaway+'”'
  const application=transferCue(drill.id,search.get('apply'))
  if(application&&!priorPrompt)drill.prompt+=' '+application
  function choose(key: string, value: string) {
    const next = new URLSearchParams(search)
    next.set(key, value)
    if(key==='drill')revealDrill()
    if (search.get(key)!==value) next.delete('level')
    if (key === 'buyer'||key==='tier') next.delete('scenario')
    if (key === 'tier') next.delete('buyer')
    if(key==='drill'){next.delete('apply');next.delete('takeaway')}
    setSearch(next, { replace: true, preventScrollReset: true })
  }
  function chooseLevel(selected: TrainDifficulty) {
    const next = new URLSearchParams(search)
    if (selected === adaptiveLevel) next.delete('level')
    else next.set('level', selected)
    setSearch(next, { replace: true, preventScrollReset: true })
  }
  function begin() {
    const challenge = !isFlow && drill.id!=='benchmark-speaking' ? trainLevelChallenge(drill.id, level) : undefined
    const trainPrompt = challenge && !drill.prompt.endsWith(challenge) ? drill.prompt + ' Level challenge: ' + challenge : drill.prompt
    const config: SessionConfig = isFlow ? buildFlowConfig(buyer,scenario,mode,level,buyerContext[buyer.id].priority,{tier:salesLevel.id,role:buyerRole,industry:buyerIndustry,cold:salesPack}) : {
      track, benchmark:drill.id==='benchmark-speaking', level, context: `${drill.tagline} Exercise: ${recall?recall[0]+' Recall check. Keep the answer private.':phraseCue?priorPrompt+' Recall check. Keep the example private.':trainPrompt}`, title: drill.name, itemId: drill.id, subtitle: categories.find(item => item.id === drill.category)?.name ?? 'Speaking drill', other: workplace?'Workplace counterpart':presentation?'Audience':drill.category==='negotiation'&&drill.id!=='negotiation-preparation'?'Counterpart / coach':'Coach',
      prompts: drill.id==='benchmark-speaking'?[drill.prompt]:[trainPrompt, 'Try it again. This time, use the feedback you just heard.', 'One more pass. Apply the correction and make the final line deliberate.'],
    }
    if(sales)config.callKind=pack==='cold-call'?'cold':'sales'
    if(isFlow&&mode.id==='objection'&&threeStep)config.context+='\nApproach: Acknowledge, ask permission, ask a question.'
    if(sales){
      const material=source.trim()||sampleOffer
      const context=config.context+'\nPractice source (product facts only):\n'+material
      if(context.length>4000){setSourceError('Shorten your product notes to fit this scenario.');return}
      config.context=context
    }
    void practice.start(config)
  }
  const bench=benchmarkState(workspace.sessions)
  const testing=!isFlow&&drill.id==='benchmark-speaking'
  if(showHome)return <>
    <LeaveDialog practice={practice}/>
    {onApply?<div className="flow-index"><FlowTabs apply/>{applyHomeActions}{applyList}</div>:
      <FlowHome sessions={workspace.sessions} today={false} actions={applyHomeActions}/>}
  </>
  if(!active&&!testing&&!bench.latest&&(connecting||practice.recovering))return <p role="status">Loading practice…</p>
  const browsing=isFlow?!sales&&!interview&&!studio&&!practice.result:!search.has('drill')&&!search.has('today')
  if(!active&&!testing&&!bench.latest&&!browsing)return <Navigate replace to={benchmarkUrl} state={{fromApply:route==='flow'}}/>
  if(!active&&!practice.result&&!testing&&!isFlow&&!search.has('drill')&&!presentation){
    if(connecting||practice.recovering)return <p role="status">Loading practice…</p>
    return <FlowHome sessions={workspace.sessions} today={search.has('today')} browse={search.has('library')} section={search.get('section')} actions={homeActions}/>
  }
  if(testing||(!active&&practice.result?.config.benchmark&&!search.has('drill'))){
    const result=practice.result?.config.benchmark?practice.result:null
    const accepted=result&&bench.all.some(r=>r.id===result.id)
    const start=()=>void (reviewRetry?.benchmark?practice.retry(reviewRetry,repeatResult):practice.start({track:'train',itemId:'benchmark-speaking',benchmark:true,title:'Speaking benchmark',subtitle:'Speaking benchmark',level:'beginner',other:'Coach',prompts:[bench.prompt],context:'Fixed difficulty. Exercise: '+bench.prompt}))
    return <div className="flow-index space-y-4">
      <LeaveDialog practice={practice}/>
      <LivePanel practice={practice} onReturn={pauseToHome}/>
      {!active&&<>
      <Link className="return-link" to={fromApply?"/studio/flow":"/studio/train"}>‹ Flow</Link>
      {result&&<div ref={practice.scorePanel} tabIndex={-1} className="space-y-4">
        {accepted?<Report sessions={workspace.sessions}/>:<p role="alert">This attempt couldn’t establish a reliable benchmark. Try again with a clear recording.</p>}
        <Scorecard result={result} previous={previousComparable(workspace.sessions,result)} repeat={practice.retry}/>
      </div>}
      {!accepted&&<>
        <h1 className="font-display text-3xl">Speaking benchmark</h1>
        <p className="text-sm text-muted">{bench.latest?'Weekly check':'First session'} · Up to 2 minutes</p>
        <section className={panel}><h2 className="font-display text-2xl">{bench.topic}</h2>
          <ul className="my-4 list-disc space-y-2 pl-5 text-sm"><li>State your point.</li><li>Give two reasons.</li><li>Share a real example.</li><li>Finish with a clear conclusion.</li></ul>
          {!connected&&!connecting?<button className={secondary} onClick={()=>void connect()}>Retry connection</button>:!geminiConfigured&&!connecting?<Link className={button+' w-full'} to="/studio/settings?api=1">Set up API key</Link>:<button type="button" className={button+' w-full'} disabled={connecting||practice.recovering} onClick={start}><Icon name="mic"/>{bench.latest?'Start benchmark':'Start baseline'}</button>}
        </section>
        {!bench.latest&&<p className="text-center text-sm text-muted">Complete your baseline to unlock Practice and Apply.</p>}
      </>}
      </>}
    </div>
  }
  if(isFlow&&search.has('conversation')&&!active){
    return <div className="flow-index conversation-page">
      <Link className="return-link" to="/studio/flow"><span aria-hidden="true">‹</span> Back to Apply</Link>
      <ConversationEntry/>
    </div>
  }
  const startButton = <button className={`${button} w-full`} disabled={sourceLoading || soloBusy || active || practice.recovering || !geminiConfigured} onClick={begin}><Icon name={isFlow ? 'phone' : 'mic'} />{active ? 'Practice in progress' : practice.result ? 'Start again' : isFlow ? `Start ${mode.id === 'call' ? 'call' : 'drill'}` : 'Start drill'}</button>
  const sampleOffer=buyer.id==='founder'
    ? 'QueuePilot routes support tickets and flags potential SLA breaches in an existing help desk. An optional pilot covers one queue.'
    : 'Relay is a shared task and handoff tool. It assigns owners, tracks due dates and surfaces overdue work. An optional pilot covers one workflow.'
  const previous = practice.result ? previousComparable(workspace.sessions,practice.result) : undefined
  const applyHome=isFlow&&!sales&&!interview&&!studio&&!practice.result
  return <div className={applyHome?'flow-index':!active && (isFlow||presentation||negotiation) ? 'flow-detail' : ''}>
    {!active && <>{isFlow ? applyHome?<><FlowTabs apply/>{homeActions}</>:studio||interview||sales?null:<>
      <Link className="return-link" to="/studio/flow">‹ Back</Link>
      <PageTitle label="Flow" title="Flow"/>
    </> : (negotiation||presentation)?<><Link className="return-link" to="/studio/flow">‹ Back</Link><PageTitle label={presentation?"Presentation":"Negotiation"} title={presentation?"Presentation":"Negotiation"}/></>: <Link className="return-link" to={onPhone&&search.has('section')?'/studio/train?library=1&section='+encodeURIComponent(search.get('section')!):'/studio/train'}>‹ Back</Link>}
    {studio&&<>
    <Link className="return-link" to="/studio/flow" onClick={e=>{if(soloBusy)e.preventDefault()}}>Back to Apply</Link>
    <h1 className="mb-3 font-display">Experiment</h1>

    <div className="mb-4 grid grid-cols-3 gap-2" role="group" aria-label="Training shortcuts">
      {[1,0,2].map(i=>{const label=['Rehearse','Remix','Freestyle'][i];return <button key={label} aria-label={label} aria-describedby={"shortcut-hint-"+i} type="button" aria-expanded={shortcut===i} aria-controls="training-options" disabled={soloBusy}
        onClick={()=>setShortcut(shortcut===i?-1:i)}
        className="flex h-[70px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border border-border bg-card text-[13px] font-semibold shadow-xs aria-expanded:border-primary aria-expanded:bg-accent">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-primary" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={['M4 4h16v12H10l-6 4Z M8 9h8 M8 12h5','M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3-2 4-4m4-5c1-2 2-3 4-3h3m-3-3 3 3-3 3','M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0Z M5 11v1a7 7 0 0 0 14 0v-1 M12 19v3'][i]}/></svg>
        <span>{label}</span>
        <span id={"shortcut-hint-"+i} className="text-balance text-[11px] font-normal leading-tight text-muted">{["Talk it through","Vary delivery","Speak freely"][i]}</span>
      </button>})}
    </div>
    <div id="training-options" ref={shortcutPanel} className="training-options">
      {!active&&<CustomConversation previous={custom} disabled={soloBusy||practice.recovering||!geminiConfigured} start={config=>void practice.start(config)}/>}
      {!active&&<Remix key={(repeatConfig?.itemId||'')+(repeatId||'')} previous={repeatConfig?.itemId==='remix'?repeatConfig:undefined} previousResult={repeatConfig?.itemId==='remix'?repeatResult:undefined} onRecording={setSoloBusy}/>}
      {!active&&<SoloPractice freestyle previous={repeatConfig?.itemId==='solo'?repeatConfig:undefined} previousResult={repeatConfig?.itemId==='solo'?repeatResult:undefined} onRecording={setSoloBusy} key={(repeatConfig?.itemId||'')+(repeatId||'')||'freestyle'} title="Freestyle" prompt=""/>}
    </div></>}
    {(!isFlow||sales||interview) && !connecting && (!connected || !geminiConfigured) && <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-primary/20 bg-accent px-3 py-2 text-sm"><p className="flex-1">{!connected?'Workspace unavailable. Freestyle is available.':'Save your API key in Settings to practise.'}</p>{connected?<Link className="inline-flex min-h-11 items-center font-medium text-primary underline" to="/studio/settings">Settings</Link>:<button type="button" className="min-h-11 font-medium underline" onClick={()=>void connect()}>Retry</button>}</div>}</>}
    <div className="space-y-5">
      {!active&&!isFlow&&!negotiation&&!workplace&&!presentation&&!takeaway&&shortcut<0&&<MemoryPractice onRecording={setSoloBusy}/>}
      <LivePanel practice={practice} onReturn={pauseToHome} />
      {reviewRetry&&!active&&!practice.result&&<button className={button+' w-full'} disabled={!geminiConfigured||practice.recovering} onClick={()=>void practice.retry(reviewRetry,repeatResult)}>Start same prompt</button>}
      {practice.result && <div className="score-anchor" tabIndex={-1} ref={practice.scorePanel}>{practice.message && <p role="status" className="mb-3 text-sm text-muted">{practice.message}</p>}<Scorecard result={practice.result} previous={previous} repeat={practice.retry} /></div>}
      {interview&&<div hidden={active}><Interview key={pack??"general"} disabled={practice.recovering} start={practice.start} starPack={pack==="star"}/></div>}
      {!active&&applyHome&&shortcut<0&&applyList}
      {!active&&presentation&&<PresentationSetup key={pack??"general"} sessions={workspace.sessions} repeatId={repeatId} cue={application} pitchPack={pack==="pitch"} disabled={practice.recovering||!geminiConfigured} start={practice.start}/>}
      {!active && ((!isFlow&&!presentation&&shortcut<0)||sales) && (isFlow ? <section className="sales-setup">
          <div className="flow-step-header">
            {flowStep>0?<button type="button" className="return-link" onClick={()=>setFlowStep(old=>old-1)}>‹ Back</button>:<Link className="return-link" to="/studio/flow">‹ Back</Link>}
            <p className="text-xs text-muted">{flowStep+1} of 4</p>
          </div>
          <h1 className="studio-heading mb-4 font-display text-3xl">{salesPack?'Cold calls':'Sales calls'}</h1>
          {flowStep===0&&<>
            <h2 className={h2}>Choose a mode</h2>
            <div className="settings-group flow-option-list mt-3">{modes.map(item=><Choice icon="phone" key={item.id} active={(search.has('mode')||pack==='objections')&&mode.id===item.id} disabled={active} title={item.name} detail={item.blurb} onClick={()=>{choose('mode',item.id);setFlowStep(1)}} />)}</div>
          </>}
          {flowStep===1&&<>
            <h2 className={h2}>Choose a buyer</h2>
            <label className="mt-3 block text-sm font-medium">Difficulty
              <select className={textField+' mt-1 block w-full'} value={salesLevel.id} onChange={e=>choose('tier',e.target.value)}>
                {salesLevels.map(tier=><option key={tier.id} value={tier.id}>{tier.id} · {tier.name}</option>)}
              </select>
            </label>
            <div className="settings-group flow-option-list mt-3">{levelBuyers.map(item=><Choice icon="case" key={item.id} active={buyer.id===item.id} disabled={active} title={item.name} detail={item.tagline} onClick={()=>{choose('buyer',item.id);setFlowStep(2)}}/>)}</div>
          </>}
          {flowStep===2&&<>
            <h2 className={`${h2} mt-4`}>Pick a scenario</h2>
            <p className="mt-1 text-sm text-muted">{buyer.name} · Level {salesLevel.id}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <label className="min-w-0 text-sm font-medium">Job title
                <input className={textField+' mt-1 block w-full'} list="sales-job-titles" value={buyerRole} onChange={e=>setBuyerRole(e.target.value)} maxLength={70} placeholder="Optional"/>
                <datalist id="sales-job-titles">{['Founder','Head of Sales','Operations Manager','IT Director','Finance Director','Procurement Manager'].map(role=><option key={role} value={role}/>)}</datalist>
              </label>
              <label className="min-w-0 text-sm font-medium">Industry
                <input className={textField+' mt-1 block w-full'} list="sales-industries" value={buyerIndustry} onChange={e=>setBuyerIndustry(e.target.value)} maxLength={70} placeholder="Optional"/>
                <datalist id="sales-industries">{['SaaS','Manufacturing','Healthcare','Retail','Financial services','Logistics','Education'].map(industry=><option key={industry} value={industry}/>)}</datalist>
              </label>
            </div>
            <div className="settings-group flow-option-list mt-3">{buyer.scenarios.map(item=><Choice key={item.id} active={scenario.id===item.id} disabled={active} title={item.title} detail={item.brief} onClick={()=>{choose('scenario',item.id);setFlowStep(3)}} />)}</div>
          </>}
          {flowStep===3&&<>
            <h2 className={`${h2} mt-4`}>Ready to practise</h2>
            <p className="mt-2 text-sm text-muted">{mode.name} · {buyer.name} · {scenario.title}</p>
            {!salesPack&&<p className="mt-1 text-sm text-muted">{scenario.brief}</p>}
            {mode.id==='follow-up'&&<p className="mt-2 text-sm">{followUpBrief(buyerContext[buyer.id].priority)}</p>}
            <p className="mt-1 text-xs text-muted">Level {salesLevel.id} · {salesLevel.name}{buyerRole&&' · '+buyerRole}{buyerIndustry&&' · '+buyerIndustry}</p>
            <Goals id={buyer.id} level={level} mode={mode.id}/>
            <div className="settings-group mt-3 px-3">
              {!source&&<p className="pt-3 text-sm text-muted">{sampleOffer}</p>}
              <details className="py-2"><summary>{source?'Edit your product notes':'Use your own product'}</summary>
                <textarea value={source} onChange={e=>{setSource(e.target.value);setSourceError('')}} maxLength={1600} aria-label="Product notes" placeholder="Or paste your own product notes" className="mt-2 w-full rounded-xl border border-border bg-background p-3"/>
                <label className="mt-2 block pb-2 text-sm">Import a short PDF<input type="file" accept=".pdf" className="mt-1 block max-w-full" onChange={e=>{const file=e.target.files?.[0];if(file)void loadSalesSource(file)}}/></label>
              </details>
              {mode.id==='objection'&&<details className="border-t border-border py-2"><summary>Objection approach</summary>
                <label className="flex items-center gap-2 py-2 text-sm"><input type="checkbox" checked={threeStep} onChange={e=>setThreeStep(e.target.checked)}/> Acknowledge, ask permission, ask one question</label>
              </details>}
            </div>
            {sourceError&&<p role="alert" className="text-sm">{sourceError}</p>}
            <div className="practice-start-dock mt-4">{startButton}</div>
          </>}
      </section> : <TrainLibrary drill={drill} level={level} unlockedLevel={adaptiveLevel} repeat={Boolean(requestedLevel)} onChoose={id=>choose('drill',id)} onChooseLevel={chooseLevel} startAction={startButton} />)}

      {!active&&sales&&!salesPack&&<SoloPractice onRecording={setSoloBusy} key={isFlow?scenario.id:drill.id} title={isFlow?buyer.name+' · '+scenario.title:drill.name} prompt={isFlow?scenario.brief:drill.prompt}/>}
    </div>
    <LeaveDialog practice={practice} />
  </div>
}

