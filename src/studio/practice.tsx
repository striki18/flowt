import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useBlocker, useSearchParams } from 'react-router'
import { buyerContext, buyers, categories, drills, modes } from './catalog'
import { connectLive, type VoiceConnection } from './gemini'
import { button, eyebrow, h2, Icon, PageTitle, panel, secondary, useStudio } from './layout'
import { cloud, type Result, type SessionConfig, type Skill, type Track, type Turn } from './services'

const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
const selection = (active: boolean) => `rounded-xl border transition-colors ${active ? 'border-primary bg-accent' : 'border-border bg-card hover:border-primary/50'}`
export const textField = 'min-h-11 min-w-0 max-w-full rounded-xl border border-input bg-card px-3 py-2 text-base md:text-sm'

export function RecordingPlayer({ id, transcript = [], skills = [] }: { id: string; transcript?: Turn[]; skills?: Skill[] }) {
  const [url, setUrl] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const alive = useRef(true)
  const player = useRef<HTMLAudioElement>(null)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  async function open() {
    setBusy(true);setMessage('')
    try {
      const data = await cloud.recording(id)
      if (alive.current) setUrl(data.url)
    } catch (e) { if (alive.current) setMessage(e instanceof Error ? e.message : "Couldn't open this recording.") }
    finally { if (alive.current) setBusy(false) }
  }
  return <div className="mt-3">
    {url ? <><audio ref={player} controls preload="metadata" aria-label="Your recording" src={url} className="w-full max-w-md" />
      {transcript.some(t=>t.speaker==='user'&&t.startMs!=null)&&<div className="mt-2 max-h-44 space-y-2 overflow-auto text-sm"><p className="text-xs text-muted">Approximate microphone times; tap a coached moment to jump.</p>{skills.flatMap(s=>{const t=transcript.find(t=>t.speaker==='user'&&t.startMs!=null&&s.evidence?.some(e=>t.text.toLowerCase().includes(e.toLowerCase())));return t?[{t,s}]:[]}).map(({t,s},i)=><button key={i} className="block min-h-11 w-full rounded-lg border border-border px-3 py-2 text-left" onClick={()=>{if(player.current&&t.startMs!=null){player.current.currentTime=t.startMs/1000;void player.current.play().catch(()=>{})}}}><span className="font-semibold">{time(Math.floor((t.startMs||0)/1000))} · {s.name}</span> — {s.issue}</button>)}</div>}</> : <button className={secondary} disabled={busy} onClick={() => void open()}>{busy ? 'Opening…' : 'Play recording'}</button>}
    {message && <p role="status" className="mt-2 text-sm text-muted">{message}</p>}
  </div>
}

const nextDrillBySkill: Record<string, string> = {
  Clarity: 'crisp-consonants', Flow: 'no-fillers', Vocabulary: 'upgrade-plain-words', Presence: 'one-minute-talk',
  Articulation:'crisp-consonants', Pace:'pause-practice', Fluency:'no-fillers', Storytelling:'story-with-a-point', Structure:'story-start-to-finish', Control:'steer-the-conversation',
  Opener:'hook-practice', Discovery:'show-your-thinking', Objections:'handle-the-derail', Close:'persuade-me', Persuasion:'persuade-me',
}
export function recommend(result?: Result) {
  const relevant = result?.score.skills.filter(skill => skill.name in nextDrillBySkill) ?? []
  const weakest = [...relevant].sort((a, b) => a.value - b.value)[0]
  const drill = drills.find(drill => drill.id === (weakest ? nextDrillBySkill[weakest.name] : 'tongue-twisters')) ?? drills[0]
  return { drill, weakest }
}

export function Scorecard({ result, previous }: { result: Result; previous?: Result }) {
  const { score } = result
  const { drill } = recommend(result)
  const sameCoverage = previous && previous.score.audioAnalyzed === score.audioAnalyzed && previous.score.skills.map(s=>s.name).sort().join('|') === score.skills.map(s=>s.name).sort().join('|')
  const change = sameCoverage && previous?.score.overall != null && score.overall != null ? Math.round((score.overall - previous.score.overall) * 10) / 10 : undefined
  return <section className={panel}>
    <div className="flex flex-wrap justify-between gap-3">
      <div><p className={eyebrow}>{result.config.benchmark?'Benchmark':score.status === 'scored' ? 'Exercise assessment' : score.status === 'insufficient_evidence' ? 'Insufficient evidence' : 'Assessment unavailable'}</p><h2 className={`${h2} mt-2`}>Session scorecard</h2><p className="mt-1 text-sm text-muted">{result.config.title} · {time(result.duration)} · {score.rubricVersion||'Earlier rubric'}</p></div>
      <div className="text-right"><p className="font-display text-3xl font-semibold tabular-nums">{score.overall === null ? '—' : score.overall.toFixed(1)}{score.overall !== null && <span className="text-lg text-muted"> / 10</span>}</p>{change !== undefined && <p className="text-sm text-muted">Change: {change > 0 ? '+' : ''}{change.toFixed(1)}</p>}</div>
    </div>
    <p className="mt-4 text-sm text-muted">{score.status === 'scored' ? (score.audioAnalyzed ? 'Based on the actual transcript and microphone recording. Only observed skills are scored.' : 'Transcript-based assessment. Acoustic delivery and vocal presence are not scored without audio.') : 'No score was fabricated. This attempt remains in your history.'}</p>
    {score.criteria&&<p className="mt-2 text-sm"><strong>Exercise focus:</strong> {score.criteria}</p>}
    <details className="mt-2 text-xs text-muted"><summary className="cursor-pointer">How scores are anchored</summary><p className="mt-1">1–2 significant difficulty · 3–4 developing · 5–6 competent but inconsistent · 7–8 strong and controlled · 9–10 advanced and consistent. Only attempted exercise skills are scored.</p></details>
    {previous?.score.rubricVersion===score.rubricVersion&&<details className="mt-3 rounded-xl border border-border px-4"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">Compare with previous attempt</summary><div className="grid grid-cols-2 gap-3 pb-3 text-sm"><div><p className="font-semibold">Previous · {new Date(previous.finishedAt).toLocaleDateString()}</p><p>{previous.score.overall?.toFixed(1)??'—'} / 10</p><p>{previous.score.analytics?.fillers??'—'} fillers</p><p>{previous.score.analytics?.wordsPerMinute??'—'} active words/min</p></div><div><p className="font-semibold">This attempt</p><p>{score.overall?.toFixed(1)??'—'} / 10</p><p>{score.analytics?.fillers??'—'} fillers</p><p>{score.analytics?.wordsPerMinute??'—'} active words/min</p></div></div></details>}
    {score.skills.length > 0 && <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{score.skills.map(skill => <div key={skill.name} className="min-w-0 rounded-xl border border-border bg-background p-3"><dt className="text-sm text-muted">{skill.name}</dt><dd className="mt-1 font-semibold tabular-nums">{skill.value.toFixed(1)} / 10</dd>{skill.evidence?.length ? <p className="mt-2 break-words text-xs text-muted">“{skill.evidence[0]}”</p> : null}</div>)}</dl>}
    {score.skills.some(s=>s.issue)&&<div className="mt-4 space-y-2">{score.skills.filter(s=>s.issue).map(skill=>{const moment=result.transcript.find(t=>t.speaker==='user'&&skill.evidence?.some(e=>t.text.toLowerCase().includes(e.toLowerCase())))?.startMs;return <div className="rounded-xl border border-border p-3 text-sm" key={skill.name}><h3 className="font-semibold">{skill.name}: {skill.issue}</h3><p className="mt-1">Evidence{moment!=null?` (around ${time(Math.floor(moment/1000))})`:''}: “{skill.evidence?.[0]}”</p><p className="mt-1">Why it matters: {skill.impact}</p><p className="mt-1">Correction: {skill.correction}</p><p className="mt-1 text-muted">Next drill: {drills.find(d=>d.id===skill.nextDrill)?.name||drill.name}</p></div>})}</div>}
    {!!score.notAssessed?.length&&<details className="mt-3 text-sm text-muted"><summary className="cursor-pointer">Not assessed ({score.notAssessed.length})</summary><p className="mt-1">{score.notAssessed.join(', ')}</p></details>}
    {score.analytics&&<div className="mt-4 rounded-xl border border-border bg-background p-3 text-sm"><h3 className="font-semibold">Measured speech</h3><p className="mt-1 text-xs text-muted">{score.analytics.source==='mic-estimate'?'Microphone activity estimates; silence and background noise can affect timing.':'Transcript counts; no reliable audio timing available.'}</p><dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3"><div><dt>Words</dt><dd className="font-semibold">{score.analytics.words}</dd></div><div><dt>Fillers</dt><dd className="font-semibold">{score.analytics.fillers} ({score.analytics.fillerRate}%)</dd></div><div><dt>Adjacent repeats</dt><dd className="font-semibold">{score.analytics.repeatedWords.reduce((n,x)=>n+x.count,0)}</dd></div>{score.analytics.wordsPerMinute!=null&&<div><dt>Active speech pace</dt><dd className="font-semibold">{score.analytics.wordsPerMinute} words/min</dd></div>}{score.analytics.pauses&&<div><dt>Pauses ≥0.35s</dt><dd className="font-semibold">{score.analytics.pauses.count} ({score.analytics.pauses.perMinute}/min) · avg {score.analytics.pauses.averageSeconds}s</dd></div>}{score.analytics.speakingSeconds!=null&&<div><dt>Speaking / listening</dt><dd className="font-semibold">{score.analytics.speakingSeconds}s / {score.analytics.listeningSeconds}s</dd></div>}{score.analytics.targetAccuracy&&<div><dt>Target words found</dt><dd className="font-semibold">{score.analytics.targetAccuracy.matched}/{score.analytics.targetAccuracy.total}</dd></div>}</dl></div>}
    <p className="mt-4 text-sm">{score.feedback}</p>
    {result.recording && <><p className="mt-4 text-sm font-semibold">Your side of the session (auto-recorded)</p><RecordingPlayer id={result.id} transcript={result.transcript} skills={score.skills} /></>}
    {score.status === 'scored' && <details className="mt-4 rounded-xl border border-border px-4"><summary className="flex min-h-11 cursor-pointer list-none items-center font-medium">Coaching detail <span className="ml-auto" aria-hidden="true">+</span></summary><div className="space-y-2 pb-4 text-sm text-muted">
      {score.quote && <p><strong>From your transcript:</strong> “{score.quote}”</p>}
      <p><strong>Repeated words:</strong> {score.repeated?.join(', ') || 'None identified.'}</p>
      {score.alternatives?.length ? <p><strong>Alternatives:</strong> {score.alternatives.join('; ')}</p> : null}
      <p><strong>Practise this:</strong> {score.exercise}</p>
    </div></details>}
    {result.transcript.length > 0 && <details className="mt-4 rounded-xl border border-border px-4"><summary className="flex min-h-11 cursor-pointer items-center font-medium">Full transcript</summary><div className="max-h-80 space-y-3 overflow-auto break-words pb-4 text-sm">{result.transcript.map((turn,i) => <p key={i}>{turn.startMs!=null&&<span className="mr-2 text-xs text-muted">{time(Math.floor(turn.startMs/1000))}</span>}<strong>{turn.speaker === 'user' ? 'You' : result.config.other}:</strong> {turn.text}</p>)}</div></details>}
    <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap"><Link className={button} to={`/studio/train?drill=${drill.id}`}>Try {drill.name}</Link><Link className={secondary} to="/studio/track">Open Track <Icon name="arrow" /></Link></div>
  </section>
}

type Run = { config: SessionConfig; status: 'starting' | 'live' | 'paused' | 'finishing' | 'save_failed'; duration: number }
type Recorder = { media: MediaRecorder; done: Promise<Blob> }
type Wake = { release(): Promise<void> }
type PendingSave = { id: string; duration: number; turns: Turn[]; audio?: Blob; activity?: { speakingMs:number; listeningMs:number; pausesMs:number[] } }

function usePractice() {
  const { workspace, update } = useStudio()
  const [run, setRun] = useState<Run | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [message, setMessage] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [showCaptions, setShowCaptions] = useState(true)
  const [recording, setRecording] = useState(false)
  const recorder = useRef<Recorder | null>(null)
  const voice = useRef<VoiceConnection | null>(null)
  const audioContext = useRef<AudioContext | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const sessionId = useRef('')
  const transcript = useRef<Turn[]>([])
  const pendingSave = useRef<PendingSave | null>(null)
  const pending = useRef(0)
  const elapsed = useRef(0)
  const liveSince = useRef(0)
  const wake = useRef<Wake | null>(null)
  const blocker = useBlocker(run !== null)
  const runPanel = useRef<HTMLElement>(null)
  const scorePanel = useRef<HTMLDivElement>(null)

  function releaseWake() { void wake.current?.release().catch(() => {});wake.current = null }
  function stopRecorder() {
    const active=recorder.current;recorder.current=null
    try { if (active && active.media.state !== 'inactive') active.media.stop() } catch {}
    return active
  }
  function cleanup() {
    stopRecorder();voice.current?.close();voice.current=null;stream.current?.getTracks().forEach(t=>t.stop());stream.current=null
    if(audioContext.current && audioContext.current.state!=='closed')void audioContext.current.close().catch(()=>{})
    audioContext.current=null;releaseWake()
  }
  function abandon() { const id=sessionId.current;sessionId.current='';if(id)void cloud.abandon(id).catch(()=>{}) }
  const discard = () => {
    pending.current++;cleanup();abandon();pendingSave.current=null;elapsed.current=0;liveSince.current=0;setRun(null);setRecording(false);setTurns([])
  }
  useEffect(() => () => { pending.current++;cleanup();abandon() }, [])
  useEffect(() => { if (run?.status === 'starting') runPanel.current?.focus() }, [run?.status])
  useEffect(() => { if (result) scorePanel.current?.focus() }, [result])
  const pause = useCallback(() => {
    if(liveSince.current){elapsed.current+=Date.now()-liveSince.current;liveSince.current=0}
    try { if (recorder.current?.media.state === 'recording') recorder.current.media.pause() } catch {}
    voice.current?.pause();releaseWake()
    setRun(old => old?.status === 'live' ? { ...old, status: 'paused' } : old)
  }, [])
  useEffect(() => {
    if (run?.status !== 'live') return
    const interval=window.setInterval(()=>setRun(old=>old?.status==='live'?{...old,duration:Math.min(1200,Math.floor((elapsed.current+Date.now()-liveSince.current)/1000))}:old),1000)
    let active=true
    void navigator.wakeLock?.request('screen').then(lock=>{if(active)wake.current=lock;else void lock.release().catch(()=>{})}).catch(()=>{})
    return ()=>{active=false;releaseWake();clearInterval(interval)}
  }, [run?.status,pause])
  useEffect(()=>{
    if(run?.duration===1200 && run.status==='live'){pause();setMessage('Session time limit reached. End and score this session.')}
  },[run?.duration,run?.status,pause])
  useEffect(() => {
    if (!run) return
    const ask=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=''}
    window.addEventListener('beforeunload',ask);return()=>window.removeEventListener('beforeunload',ask)
  },[Boolean(run)])

  async function start(config:SessionConfig) {
    const request=++pending.current
    elapsed.current=0;liveSince.current=0
    setResult(null);setMessage('');setRecording(false);setShowCaptions(true);setTurns([]);transcript.current=[]
    setRun({config,status:'starting',duration:0})
    let mic:MediaStream|undefined
    let ticketId=''
    try {
      if(!navigator.mediaDevices?.getUserMedia || typeof AudioContext==='undefined')throw new Error('Live voice needs a secure browser with microphone and audio access.')
      let context:AudioContext;try{context=new AudioContext({sampleRate:16000})}catch{context=new AudioContext()}audioContext.current=context;void context.resume().catch(()=>{})
      mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1}})
      if(request!==pending.current){mic.getTracks().forEach(t=>t.stop());return}
      stream.current=mic
      const ticket=await cloud.start(config,workspace.settings.accent);ticketId=ticket.id
      if(request!==pending.current){void cloud.abandon(ticket.id).catch(()=>{});return}
      sessionId.current=ticket.id
      if(workspace.settings.record && typeof MediaRecorder!=='undefined') {
        try {
          const mime=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(m=>MediaRecorder.isTypeSupported(m))
          const media=new MediaRecorder(mic,mime?{mimeType:mime,audioBitsPerSecond:48000}:{audioBitsPerSecond:48000})
          const parts:Blob[]=[]
          media.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
          const done=new Promise<Blob>(resolve=>{media.onstop=()=>resolve(new Blob(parts,{type:media.mimeType}));media.onerror=()=>{resolve(new Blob());if(request===pending.current){setRecording(false);setMessage('Recording failed; live captions can still be assessed.')}}})
          media.start(1000);recorder.current={media,done};setRecording(true)
        }catch{setMessage('Recording unavailable. Gemini can still assess transcribed speech.')}
      }
      const connection=await connectLive(ticket,mic,context,workspace.settings.readAloud,{
        onTurns:value=>{if(request===pending.current){transcript.current=value;setTurns(value)}},
        onError:error=>{if(request===pending.current)setMessage(error.message)},
      })
      if(request!==pending.current){connection.close();return}
       voice.current=connection;liveSince.current=Date.now();setRun(old=>old?{...old,status:'live'}:old)
    }catch(e){
      mic?.getTracks().forEach(t=>t.stop())
      if(ticketId)void cloud.abandon(ticketId).catch(()=>{})
      if(request===pending.current){cleanup();sessionId.current='';setRun(null);setRecording(false);setMessage(e instanceof Error?e.message:'Could not start Gemini Live.')}
    }
  }
  function resume() {
    if(run?.duration===1200)return
    if(recorder.current?.media.state==='paused')recorder.current.media.resume()
    voice.current?.resume();liveSince.current=Date.now();setRun(old=>old?.status==='paused'?{...old,status:'live'}:old)
  }
  async function save() {
    const data=pendingSave.current;if(!data)return
    const request=pending.current
    setRun(old=>old?{...old,status:'finishing'}:old)
    try{
       const saved=await cloud.finish(data.id,data.duration,data.turns,data.audio,data.activity)
      if(request!==pending.current)return
      pendingSave.current=null;sessionId.current=''
      update(old=>({...old,sessions:[saved.result,...old.sessions.filter(s=>s.id!==saved.result.id)]}))
      setResult(saved.result);setRun(null);setRecording(false);setMessage(saved.warning||'')
    }catch(e){if(request===pending.current){setRun(old=>old?{...old,status:'save_failed'}:old);setMessage((e instanceof Error?e.message:'Could not save session.')+' Retry to save the same attempt.')}}
  }
  async function finish() {
    if(!run || !['live','paused'].includes(run.status))return
    if(liveSince.current){elapsed.current+=Date.now()-liveSince.current;liveSince.current=0}
    setRun({...run,status:'finishing'});releaseWake()
    const request=pending.current,active=stopRecorder(),id=sessionId.current
    let actualTurns=transcript.current
    let activity:PendingSave['activity']
    try{if(voice.current){const captured=await voice.current.finish();actualTurns=captured.turns;activity=captured.activity}}catch{}
    cleanup()
    let audio:Blob|undefined
    if(active){try{const b=await Promise.race([active.done,new Promise<Blob>(resolve=>setTimeout(()=>resolve(new Blob()),4000))]);if(b.size)audio=b}catch{}}
    if(request!==pending.current)return
    pendingSave.current={id,duration:Math.min(1200,Math.floor(elapsed.current/1000)),turns:actualTurns,audio,activity};await save()
  }
  return {run,result,message,start,pause,resume,finish,discard,save,turns,recording,showCaptions,setShowCaptions,blocker,runPanel,scorePanel,next:()=>voice.current?.prompt()}
}

function LeaveDialog({ practice }: { practice: ReturnType<typeof usePractice> }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { blocker } = practice
  useEffect(() => {
    if (blocker.state === 'blocked') dialog.current?.showModal()
    else dialog.current?.close()
  }, [blocker.state])
  return <dialog ref={dialog} aria-labelledby="leave-session-title" onCancel={() => blocker.reset?.()} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-card p-6 text-foreground backdrop:bg-foreground/40">
    <h2 id="leave-session-title" className={h2}>Leave this practice?</h2><p className="mt-2 text-sm text-muted">An unfinished session and its recording won’t be saved.</p>
    <div className="mt-4 flex flex-wrap gap-2"><button autoFocus className={secondary} onClick={() => blocker.reset?.()}>Keep practising</button><button className={button} onClick={() => { practice.discard(); blocker.proceed?.() }}>Leave practice</button></div>
  </dialog>
}

function LivePanel({ practice }: { practice: ReturnType<typeof usePractice> }) {
  const { run,message }=practice
  const captions=useRef<HTMLDivElement>(null)
  useEffect(()=>{if(captions.current)captions.current.scrollTop=captions.current.scrollHeight},[practice.turns,practice.showCaptions])
  if(!run)return message&&!practice.result?<p role="alert" className="mb-3 rounded-xl border border-border bg-card p-4 text-sm">{message}</p>:null
  const started=run.status==='live'||run.status==='paused'
  return <section className={`${panel} scroll-mt-24 border-primary/30`} ref={practice.runPanel} tabIndex={-1} aria-label="Practice session">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><p className={eyebrow}>Gemini Live session</p><h2 className={`${h2} mt-2`}>{run.config.title}</h2><p className="mt-1 text-sm text-muted">{run.config.subtitle}</p></div>
      <div className="rounded-full bg-accent px-3 py-2 text-sm font-medium tabular-nums text-primary">{time(run.duration)} · {run.status==='live'?'In practice':run.status==='paused'?'Paused':run.status==='starting'?'Connecting…':run.status==='save_failed'?'Not saved':'Assessing…'}</div>
    </div>
    {message && <p role="status" className="mt-3 text-sm text-muted">{message}</p>}
    {run.status==='starting' && <p className="mt-3 text-sm text-muted">Allow microphone access to connect to your Gemini coach or buyer.</p>}
    {started && <>
      <div className="mt-4 flex flex-wrap gap-3 text-sm text-muted"><span className="inline-flex items-center gap-2"><Icon name="mic" />{practice.recording?run.status==='paused'?'Recording paused':'Recording microphone':'Live mic · recording off'}</span><span>{practice.turns.filter(t=>t.speaker==='user').length} learner turns</span></div>
      <div ref={captions} className="mt-4 max-h-[min(39dvh,18rem)] min-h-24 overflow-y-auto overscroll-contain rounded-xl border border-border bg-background p-3 break-words" aria-live="polite"><p className="text-sm font-semibold">Live captions</p>{practice.showCaptions?practice.turns.length?practice.turns.slice(-8).map((t,i)=><p key={i} className="mt-2 text-sm leading-relaxed"><strong>{t.speaker==='user'?'You':run.config.other}:</strong> {t.text}</p>):<p className="mt-2 text-sm text-muted">Waiting for speech…</p>:<p className="mt-2 text-sm">Captions are hidden.</p>}</div>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={practice.showCaptions} onChange={e=>practice.setShowCaptions(e.target.checked)} className="size-4 accent-primary" /> Show captions</label>
    </>}
    <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      {started && <><button className={`${button} col-span-2 min-h-12`} onClick={()=>void practice.finish()}>{run.config.track==='flow'?'End call & score':'End drill & score'}</button><button className={secondary} disabled={run.duration===1200&&run.status==='paused'} onClick={run.status==='live'?practice.pause:practice.resume}>{run.status==='live'?'Pause':'Resume'}</button><button className={secondary} disabled={run.status!=='live'} onClick={practice.next}>Next prompt <Icon name="arrow" /></button></>}
      {run.status==='starting' && <button className={secondary} onClick={practice.discard}>Cancel</button>}
      {run.status==='finishing' && <p role="status" className="text-sm text-muted">Saving your transcript and requesting a real Gemini assessment…</p>}
      {run.status==='save_failed' && <><button className={button} onClick={()=>void practice.save()}>Retry save</button><button className={secondary} onClick={practice.discard}>Discard unsaved attempt</button></>}
    </div>
  </section>
}

function Choice({ active, disabled, onClick, title, detail, extra, action }: { active: boolean; disabled: boolean; onClick: () => void; title: string; detail?: string; extra?: string; action?: ReactNode }) {
  return <div className={`${selection(active)} flex min-w-0 flex-col`}>
    <button type="button" aria-pressed={active} disabled={disabled} onClick={onClick} className="min-h-12 flex-1 cursor-pointer rounded-xl p-3 text-left disabled:cursor-not-allowed">
      <span className="block text-sm font-semibold leading-snug">{title}</span>
      {detail && <span className={`mt-1 block text-sm leading-snug ${active ? 'text-primary' : 'text-muted'}`}>{detail}</span>}
      {extra && <span className="mt-2 block text-sm leading-relaxed text-muted">{extra}</span>}
    </button>
    {active && action && <div className="hidden px-3.5 pb-3 md:block">{action}</div>}
  </div>
}

export function PracticePage({ track }: { track: Track }) {
  const [search, setSearch] = useSearchParams()
  const practice = usePractice()
  const { workspace, connected, connecting, geminiConfigured } = useStudio()
  const isFlow = track === 'flow'
  const [flowStep, setFlowStep] = useState(0)
  const active = practice.run !== null
  const drill = drills.find(item => item.id === search.get('drill')) ?? drills[0]
  const mode = modes.find(item => item.id === search.get('mode')) ?? modes[0]
  const buyer = buyers.find(item => item.id === search.get('buyer')) ?? buyers[0]
  const scenario = buyer.scenarios.find(item => item.id === search.get('scenario')) ?? buyer.scenarios[0]
  const comparable = workspace.sessions.filter(s=>s.config.track===track&&s.config.itemId===(isFlow?buyer.id:drill.id)&&s.config.mode===(isFlow?mode.id:undefined)&&!s.config.benchmark&&s.score.status==='scored').slice(0,2)
  const recentMean = comparable.length===2 ? comparable.reduce((n,s)=>n+(s.score.overall??0),0)/2 : 0
  const level = drill.id==='benchmark-speaking'&&!isFlow ? 'beginner' : recentMean>=7?'advanced':recentMean>=5?'intermediate':'beginner'
  function choose(key: string, value: string) {
    const next = new URLSearchParams(search)
    next.set(key, value)
    if (key === 'buyer') next.delete('scenario')
    setSearch(next, { replace: true, preventScrollReset: true })
  }
  function begin() {
    const config: SessionConfig = isFlow ? {
      track, mode: mode.id, scenarioId: scenario.id, level, context: `${buyer.name}, ${buyer.role} at ${buyer.company}. Personality: ${buyer.tagline}. Priority: ${buyerContext[buyer.id]?.priority}. Pushback: ${buyer.pushback}. ${scenario.brief} Mode: ${mode.blurb}`, title: buyer.name, itemId: buyer.id, subtitle: `${mode.name} · ${scenario.title}`, other: buyer.name,
      prompts: mode.id === 'opener' ? [`${buyer.name} speaking. ${scenario.brief} You have thirty seconds.`, `${buyer.pushback} Try the opener again with a narrower point.`, 'One last try: start with the reason for calling, then ask one question.']
        : mode.id === 'objection' ? [`${scenario.brief} ${buyer.pushback}`, 'I don’t have time to make this a priority. Why now?', 'Send me something instead. What exactly would you send?']
          : [`${buyer.name} speaking. ${scenario.id === 'no-show' ? 'Sorry I missed you earlier. What did you want to cover?' : 'I have a minute. What’s this about?'}`, buyer.pushback, 'What would you need to know about how we work today?', 'What exactly are you asking me to do next?'],
    } : {
      track, benchmark:drill.id==='benchmark-speaking', level, context: `${drill.tagline} Exercise: ${drill.prompt}`, title: drill.name, itemId: drill.id, subtitle: categories.find(item => item.id === drill.category)?.name ?? 'Speaking drill', other: 'Coach',
      prompts: drill.id==='benchmark-speaking'?[drill.prompt]:[drill.prompt, 'Try it again. This time, use the feedback you just heard.', 'One more pass. Apply the correction and make the final line deliberate.'],
    }
    void practice.start(config)
  }
  const startButton = <button className={`${button} w-full`} disabled={active || !geminiConfigured} onClick={begin}><Icon name={isFlow ? 'phone' : 'mic'} />{active ? 'Practice in progress' : practice.result ? 'Start again' : isFlow ? `Start ${mode.id === 'call' ? 'call' : 'drill'}` : 'Start drill'}</button>
  const previous = workspace.sessions.find(item => item.id !== practice.result?.id && item.config.track === track && item.config.itemId === practice.result?.config.itemId && item.config.mode === practice.result?.config.mode && item.config.scenarioId === practice.result?.config.scenarioId && item.score.status === 'scored')
  return <div className={active?'':'pb-24 md:pb-0'}>
    {!active && <><PageTitle label={isFlow ? 'Cold-call practice' : 'Speaking drills'} title={isFlow ? 'Flow' : 'Train'} description={isFlow ? 'Pick a buyer, press start and talk like it’s a real cold call. Practise your opener, respond to objections and choose a clear next step.' : 'The personal speaking track: articulation, flow, vocabulary, public speaking and story & control drills for daily delivery and confidence. Pick one, start, and just talk.'} />
    {(!connected || !geminiConfigured) && <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-primary/20 bg-accent px-3 py-2 text-sm"><p className="flex-1">{connecting?'Opening your workspace…':!connected?'Opening your workspace…':'Save your Gemini key in Settings to practise.'}</p><Link className="inline-flex min-h-11 items-center font-medium text-primary underline" to="/studio/settings">Settings</Link></div>}</>}
    <div className="space-y-5">
      <LivePanel practice={practice} />
      {practice.result && <div tabIndex={-1} ref={practice.scorePanel}>{practice.message && <p role="status" className="mb-3 text-sm text-muted">{practice.message}</p>}<Scorecard result={practice.result} previous={previous} /></div>}
      {!active && <section className={panel}>
        {isFlow ? <>
          <p className={eyebrow}>Step {flowStep+1} of 4</p>
          {flowStep>0&&<button type="button" className={`${secondary} mt-3`} onClick={()=>setFlowStep(old=>Math.max(0,old-1))}>Back</button>}
          {flowStep===0&&<>
            <h2 className={`${h2} mt-4`}>What are we practising?</h2>
            <p className="mt-1 text-sm text-muted">{buyers.length} buyers · {buyers.reduce((count,item)=>count+item.scenarios.length,0)} scenarios. Choose a mode, buyer and situation.</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">{modes.map(item=><Choice key={item.id} active={mode.id===item.id} disabled={active} title={item.name} detail={item.blurb} onClick={()=>{choose('mode',item.id);setFlowStep(1)}} />)}</div>
            <details className="mt-4 rounded-xl border border-border p-3"><summary className="min-h-11 cursor-pointer font-medium">Browse all buyers and scenarios</summary><div className="mt-3 grid gap-2 sm:grid-cols-2">{buyers.map(item=><div key={item.id} className="rounded-xl border border-border bg-background p-3"><p className="font-semibold">{item.name} · {item.role}</p><p className="mt-1 text-xs text-muted">{item.company} · {item.scenarios.length} scenarios</p><ul className="mt-2 list-inside list-disc text-sm text-muted">{item.scenarios.map(s=><li key={s.id}>{s.title}</li>)}</ul></div>)}</div></details>
          </>}
          {flowStep===1&&<>
            <h2 className={`${h2} mt-4`}>Pick your buyer</h2>
            <p className="mt-1 text-sm text-muted">Who would you like to practise with?</p>
            <label className="sr-only" htmlFor="flow-buyer">Buyer</label>
            <select id="flow-buyer" className={`${textField} mt-3 w-full font-medium`} value={buyer.id} onChange={e=>{choose('buyer',e.target.value);setFlowStep(2)}}>{buyers.map(item=><option key={item.id} value={item.id}>{item.name} — {item.role}</option>)}</select>
            <div className="mt-3 rounded-xl border border-border bg-background p-3"><p className="font-semibold">{buyer.name}</p><p className="text-sm text-muted">{buyer.role} · {buyer.company}</p><p className="mt-2 text-sm">{buyer.tagline}</p><p className="mt-2 text-sm"><strong>What matters:</strong> {buyerContext[buyer.id]?.priority}</p><p className="mt-1 text-sm"><strong>How to approach:</strong> {buyerContext[buyer.id]?.approach}</p><p className="mt-1 text-sm"><strong>Likely objection:</strong> “{buyer.pushback}”</p><p className="mt-2 text-xs text-muted">{buyer.scenarios.length} scenarios: {buyer.scenarios.map(s=>s.title).join(' · ')}</p></div>
            <button type="button" className={`${button} mt-3`} onClick={()=>setFlowStep(2)}>Continue</button>
          </>}
          {flowStep===2&&<>
            <h2 className={`${h2} mt-4`}>Pick a scenario</h2>
            <p className="mt-1 text-sm text-muted">{buyer.name} · {buyer.scenarios.length} situations. {buyerContext[buyer.id]?.priority}</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">{buyer.scenarios.map(item=><Choice key={item.id} active={scenario.id===item.id} disabled={active} title={item.title} detail={item.brief} onClick={()=>{choose('scenario',item.id);setFlowStep(3)}} />)}</div>
          </>}
          {flowStep===3&&<>
            <h2 className={`${h2} mt-4`}>Ready to practise</h2>
            <p className="mt-2 text-sm text-muted">{mode.name} · {buyer.name} · {scenario.title}</p>
            <div className="mt-4 max-w-xs">{startButton}</div>
          </>}
        </> : <>
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className={h2}>Pick a drill</h2><p className="text-xs text-muted">{drills.length} drills</p></div>
          <p className="mt-2 text-sm text-muted">{drill.id==='benchmark-speaking'?'Benchmark · fixed task for weekly or monthly comparison':`Difficulty: ${level}. Two comparable scored attempts advance the challenge.`}</p>
          <p className="mt-2 text-sm text-muted md:hidden">Choose a skill, then a drill. Your coach gives spoken feedback between attempts.</p>
          <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-2 md:hidden" role="group" aria-label="Drill category">
            {categories.map(c=><button key={c.id} type="button" className={`${drill.category===c.id?button:secondary} shrink-0`} aria-pressed={drill.category===c.id} onClick={()=>{const first=drills.find(d=>d.category===c.id);if(first)choose('drill',first.id)}}>{c.name} <span className="text-xs opacity-70">{drills.filter(d=>d.category===c.id).length}</span></button>)}
          </div>
          <p className="mt-1 hidden text-sm text-muted md:block">Everyday speaking — delivery, presence and confidence. Pick a drill and press Start on its card.</p>
          {categories.map(category => <section key={category.id} className={`mt-4 ${drill.category===category.id?'':'hidden md:block'}`}>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><h3 className={h2}>{category.name}</h3><p className="text-sm text-muted">{category.blurb}</p></div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{drills.filter(item => item.category === category.id).map(item => <Choice key={item.id} active={drill.id === item.id} disabled={active} title={item.name} detail={item.tagline} extra={drill.id===item.id?item.prompt:undefined} onClick={() => choose('drill', item.id)} action={startButton} />)}</div>
          </section>)}
        </>}
      </section>}
    </div>
    {!active && (!isFlow || flowStep===3) && <div className="practice-dock fixed inset-x-0 z-20 border-t border-border bg-card/95 shadow-[0_-8px_30px_-15px_#11182733] backdrop-blur-md md:hidden">
      <div className="flex min-w-0 items-center gap-3 px-3.5 py-2.5">
        <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{isFlow?buyer.name:drill.name}</p><p className="mt-0.5 truncate text-xs text-muted">{isFlow?scenario.title:categories.find(c=>c.id===drill.category)?.name}</p></div>
        <div className="shrink-0">{connected&&geminiConfigured?startButton:<Link className={button} to="/studio/settings">Loading <Icon name="arrow"/></Link>}</div>
      </div>
    </div>}
    <LeaveDialog practice={practice} />
  </div>
}
