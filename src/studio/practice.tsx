import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useBlocker, useSearchParams } from 'react-router'
import { buyers, categories, drills, modes } from './catalog'
import { simulatedCoach } from './gemini'
import { button, eyebrow, h2, Icon, PageTitle, panel, secondary, useStudio } from './layout'
import { browserRecordings, type Result, type SessionConfig, type Track } from './services'

const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
const selection = (active: boolean) => `rounded-xl border transition-colors ${active ? 'border-primary bg-accent' : 'border-border bg-card hover:border-primary/50'}`
export const textField = 'min-h-11 rounded-xl border border-input bg-card px-3 py-2 text-sm'

export function RecordingPlayer({ id }: { id: string }) {
  const [url, setUrl] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const alive = useRef(true)
  const objectUrl = useRef('')
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false; if (objectUrl.current) URL.revokeObjectURL(objectUrl.current) }
  }, [])
  async function open() {
    setBusy(true)
    try {
      const blob = await browserRecordings.get(id)
      if (!alive.current) return
      if (!blob?.size) throw new Error()
      objectUrl.current = URL.createObjectURL(blob)
      setUrl(objectUrl.current)
    } catch { if (alive.current) setMessage("Couldn't open this recording on this device.") }
    finally { if (alive.current) setBusy(false) }
  }
  return <div className="mt-3">
    {url ? <audio controls preload="metadata" aria-label="Your recording" src={url} className="w-full max-w-md" /> : <button className={secondary} disabled={busy} onClick={() => void open()}>{busy ? 'Opening…' : 'Play recording'}</button>}
    {message && <p role="status" className="mt-2 text-sm text-muted">{message}</p>}
  </div>
}

const nextDrillBySkill: Record<string, string> = {
  Clarity: 'crisp-consonants', Flow: 'no-fillers', Vocabulary: 'upgrade-plain-words', Presence: 'one-minute-talk',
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
  const change = previous ? Math.round((score.overall - previous.score.overall) * 10) / 10 : undefined
  return <section className={panel}>
    <div className="flex flex-wrap justify-between gap-3">
      <div><p className={eyebrow}>Simulated assessment</p><h2 className={`${h2} mt-2`}>Session scorecard</h2><p className="mt-1 text-sm text-muted">{result.config.title} · {time(result.duration)}</p></div>
      <div className="text-right"><p className="font-display text-3xl font-semibold tabular-nums">{score.overall.toFixed(1)}<span className="text-lg text-muted"> / 10</span></p>{change !== undefined && <p className="text-sm text-muted">Sample change: {change > 0 ? '+' : ''}{change.toFixed(1)}</p>}</div>
    </div>
    <p className="mt-4 text-sm text-muted">These are sample scores, not an analysis of your recording.</p>
    <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{score.skills.map(skill => <div key={skill.name} className="rounded-xl border border-border bg-background p-3"><dt className="text-sm text-muted">{skill.name}</dt><dd className="mt-1 font-semibold tabular-nums">{skill.value.toFixed(1)} / 10</dd></div>)}</dl>
    <p className="mt-4 text-sm">{score.feedback}</p>
    {result.recording && <><p className="mt-4 text-sm font-semibold">Your side of the session (auto-recorded)</p><RecordingPlayer id={result.id} /></>}
    <details className="mt-4 rounded-xl border border-border px-4"><summary className="flex min-h-11 cursor-pointer list-none items-center font-medium">Coaching detail <span className="ml-auto" aria-hidden="true">+</span></summary><div className="space-y-2 pb-4 text-sm text-muted">
      {score.quote && <p><strong>From your notes:</strong> “{score.quote}”</p>}
      <p><strong>Words repeated in your notes:</strong> {score.repeated?.join(', ') || 'None found or no notes entered.'}</p>
      <p><strong>Example alternatives:</strong> {score.alternatives?.join('; ')}</p>
      <p><strong>Practise this:</strong> {score.exercise}</p>
    </div></details>
    <div className="mt-4 flex flex-wrap gap-2"><Link className={button} to={`/studio/train?drill=${drill.id}`}>Try {drill.name}</Link><Link className={secondary} to="/studio/track">Open Track <Icon name="arrow" /></Link></div>
  </section>
}

type Run = { config: SessionConfig; status: 'starting' | 'live' | 'paused' | 'finishing'; duration: number; turn: number }
type Recorder = { stream: MediaStream; media: MediaRecorder; done: Promise<Blob> }
type Wake = { release(): Promise<void> }

function usePractice() {
  const { workspace, update } = useStudio()
  const [run, setRun] = useState<Run | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [message, setMessage] = useState('')
  const [notes, setNotes] = useState('')
  const [auto, setAuto] = useState(false)
  const [showCaptions, setShowCaptions] = useState(true)
  const [recording, setRecording] = useState(false)
  const recorder = useRef<Recorder | null>(null)
  const pending = useRef(0)
  const wake = useRef<Wake | null>(null)
  const blocker = useBlocker(run !== null)
  const runPanel = useRef<HTMLElement>(null)
  const scorePanel = useRef<HTMLDivElement>(null)

  function releaseWake() {
    void wake.current?.release().catch(() => {})
    wake.current = null
  }

  function stopRecorder() {
    const active = recorder.current
    recorder.current = null
    if (active) {
      if (active.media.state !== 'inactive') active.media.stop()
      active.stream.getTracks().forEach(track => track.stop())
    }
    return active
  }

  const discard = () => {
    pending.current++
    releaseWake()
    stopRecorder()
    window.speechSynthesis?.cancel()
    setRun(null)
    setRecording(false)
  }

  useEffect(() => () => { pending.current++; stopRecorder(); releaseWake(); window.speechSynthesis?.cancel() }, [])
  useEffect(() => { if (run?.status === 'starting') runPanel.current?.focus() }, [run?.status])
  useEffect(() => { if (result) scorePanel.current?.focus() }, [result])

  const pause = useCallback(() => {
    try { if (recorder.current?.media.state === 'recording') recorder.current.media.pause() } catch { /* Recorder already stopped. */ }
    window.speechSynthesis?.cancel()
    releaseWake()
    setRun(old => old?.status === 'live' ? { ...old, status: 'paused' } : old)
  }, [])

  useEffect(() => {
    if (run?.status !== 'live') return
    const interval = window.setInterval(() => setRun(old => old?.status === 'live' ? { ...old, duration: old.duration + 1 } : old), 1000)
    const visibility = () => { if (document.hidden) pause() }
    document.addEventListener('visibilitychange', visibility)
    if (document.hidden) pause()
    let active = true
    void navigator.wakeLock?.request('screen').then(lock => {
      if (active) wake.current = lock
      else void lock.release().catch(() => {})
    }).catch(() => {})
    return () => { active = false; releaseWake(); window.clearInterval(interval); document.removeEventListener('visibilitychange', visibility) }
  }, [run?.status, pause])

  useEffect(() => {
    if (run?.status !== 'live' || !auto || run.turn >= run.config.prompts.length) return
    const id = setTimeout(() => setRun(old => old?.status === 'live' ? { ...old, turn: old.turn + 1 } : old), 25_000)
    return () => clearTimeout(id)
  }, [run?.status, run?.turn, run?.config, auto])

  useEffect(() => {
    if (run?.status !== 'live' || !workspace.settings.readAloud || !window.speechSynthesis) return
    const language = { us: 'en-US', uk: 'en-GB', au: 'en-AU' }[workspace.settings.accent]
    const voices = speechSynthesis.getVoices().filter(voice => voice.localService)
    const voice = voices.find(voice => voice.lang === language) ?? voices.find(voice => voice.lang.startsWith('en'))
    if (!voice) return
    const line = new SpeechSynthesisUtterance(simulatedCoach.reply(run.config, run.turn))
    line.lang = language
    line.voice = voice
    speechSynthesis.speak(line)
    return () => speechSynthesis.cancel()
  }, [run?.config, run?.status, run?.turn, workspace.settings.accent, workspace.settings.readAloud])

  useEffect(() => {
    if (!run) return
    const ask = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [Boolean(run)])

  async function start(config: SessionConfig) {
    const request = ++pending.current
    setNotes(''); setResult(null); setMessage(''); setRecording(false); setShowCaptions(true)
    setRun({ config, status: 'starting', duration: 0, turn: 0 })
    if (workspace.settings.record) {
      let stream: MediaStream | undefined
      try {
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error()
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } })
        if (request !== pending.current) { stream.getTracks().forEach(track => track.stop()); return }
        const media = new MediaRecorder(stream)
        const parts: Blob[] = []
        media.ondataavailable = event => { if (event.data.size) parts.push(event.data) }
        const done = new Promise<Blob>(resolve => {
          media.onstop = () => resolve(new Blob(parts, { type: media.mimeType }))
          media.onerror = () => {
            resolve(new Blob())
            stream?.getTracks().forEach(track => track.stop())
            if (pending.current === request) { setRecording(false); setMessage('Recording stopped unexpectedly. You can finish your practice without audio.') }
          }
        })
        media.start(1000)
        recorder.current = { stream, media, done }
        setRecording(true)
      } catch {
        stream?.getTracks().forEach(track => track.stop())
        if (request === pending.current) setMessage('Microphone unavailable. Practice can continue without recording.')
      }
    }
    if (request === pending.current) setRun(old => old ? { ...old, status: 'live' } : old)
  }

  function resume() {
    if (recorder.current?.media.state === 'paused') recorder.current.media.resume()
    setRun(old => old?.status === 'paused' ? { ...old, status: 'live' } : old)
  }

  async function finish() {
    if (!run || (run.status !== 'live' && run.status !== 'paused')) return
    const request = ++pending.current
    setRun({ ...run, status: 'finishing' })
    const active = stopRecorder()
    window.speechSynthesis?.cancel()
    const id = globalThis.crypto?.randomUUID?.() ?? `flowt-${Date.now()}-${Math.random().toString(36).slice(2)}`
    let saved = false
    if (active) {
      try {
        const audio = await active.done
        if (audio.size) { await browserRecordings.put(id, audio); saved = true }
        else if (request === pending.current) setMessage('No audio was captured. The scorecard is still available.')
      } catch { if (request === pending.current) setMessage('Your scorecard was saved, but this browser could not save the audio.') }
    }
    if (request !== pending.current) return
    const session: Result = { id, config: run.config, finishedAt: Date.now(), duration: run.duration, turns: run.turn + 1, score: simulatedCoach.assess(run.config, run.duration, run.turn + 1, notes), recording: saved }
    update(old => ({ ...old, sessions: [session, ...old.sessions] }))
    setResult(session)
    setRun(null)
    setRecording(false)
  }

  return { run, result, message, start, pause, resume, finish, discard, notes, setNotes, recording, auto, setAuto, showCaptions, setShowCaptions, blocker, runPanel, scorePanel,
    next: () => setRun(old => old?.status === 'live' ? { ...old, turn: Math.min(old.turn + 1, old.config.prompts.length) } : old),
  }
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
  const { run, message } = practice
  if (!run) return null
  const started = run.status === 'live' || run.status === 'paused'
  return <section className={`${panel} scroll-mt-24 border-primary/30`} ref={practice.runPanel} tabIndex={-1} aria-label="Practice session">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><p className={eyebrow}>Simulated session</p><h2 className={`${h2} mt-2`}>{run.config.title}</h2><p className="mt-1 text-sm text-muted">{run.config.subtitle}</p></div>
      <div className="rounded-full bg-accent px-3 py-2 text-sm font-medium tabular-nums text-primary">{time(run.duration)} · {run.status === 'live' ? 'In practice' : run.status === 'paused' ? 'Paused' : run.status === 'starting' ? 'Starting…' : 'Saving…'}</div>
    </div>
    {message && <p role="status" className="mt-3 text-sm text-muted">{message}</p>}
    {run.status === 'starting' && <p className="mt-3 text-sm text-muted">Allow your microphone to record, or continue without audio if permission is denied.</p>}
    {started && <>
      <div className="mt-4 flex flex-wrap gap-3 text-sm text-muted"><span className="inline-flex items-center gap-2"><Icon name="mic" />{practice.recording ? run.status === 'paused' ? 'Recording paused' : 'Recording on this device' : 'Not recording'}</span><span>Prompt {Math.min(run.turn + 1, run.config.prompts.length)} / {run.config.prompts.length}</span></div>
      <div className="mt-4 rounded-xl border border-border bg-background p-4" aria-live="polite"><p className="text-sm font-semibold">{run.config.other} · scripted reply</p><p className="mt-1 text-sm leading-relaxed">{practice.showCaptions ? simulatedCoach.reply(run.config, run.turn) : 'Captions are hidden.'}</p></div>
      <div className="mt-3 flex flex-wrap gap-x-5">
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={practice.showCaptions} onChange={event => practice.setShowCaptions(event.target.checked)} className="size-4 accent-primary" /> Show captions</label>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={practice.auto} onChange={event => practice.setAuto(event.target.checked)} className="size-4 accent-primary" /> Advance every 25 seconds</label>
      </div>
      <label className="mt-2 block text-sm font-medium">Practice notes <span className="font-normal text-muted">(optional)</span><textarea className={`${textField} mt-2 block w-full`} rows={2} maxLength={2000} value={practice.notes} onChange={event => practice.setNotes(event.target.value)} placeholder="Jot down a line you want to review later." /></label>
    </>}
    <div className="mt-4 flex flex-wrap gap-2">
      {started && <><button className={button} onClick={() => void practice.finish()}>{run.config.track === 'flow' ? 'End call & score' : 'End drill & score'}</button><button className={secondary} onClick={run.status === 'live' ? practice.pause : practice.resume}>{run.status === 'live' ? 'Pause' : 'Resume'}</button><button className={secondary} disabled={run.status !== 'live' || run.turn >= run.config.prompts.length} onClick={practice.next}>Next prompt <Icon name="arrow" /></button></>}
      {run.status === 'starting' && <button className={secondary} onClick={practice.discard}>Cancel</button>}
      {run.status === 'finishing' && <p role="status" className="text-sm text-muted">Saving your session and preparing a simulated scorecard…</p>}
    </div>
  </section>
}

function Choice({ active, disabled, onClick, title, detail, extra, action }: { active: boolean; disabled: boolean; onClick: () => void; title: string; detail?: string; extra?: string; action?: ReactNode }) {
  return <div className={`${selection(active)} flex min-w-0 flex-col`}>
    <button type="button" aria-pressed={active} disabled={disabled} onClick={onClick} className="min-h-11 flex-1 cursor-pointer rounded-xl p-3.5 text-left disabled:cursor-not-allowed">
      <span className="block text-sm font-semibold leading-snug">{title}</span>
      {detail && <span className={`mt-1 block text-sm leading-snug ${active ? 'text-primary' : 'text-muted'}`}>{detail}</span>}
      {extra && <span className="mt-2 block text-sm leading-relaxed text-muted">{extra}</span>}
    </button>
    {active && action && <div className="px-3.5 pb-3">{action}</div>}
  </div>
}

export function PracticePage({ track }: { track: Track }) {
  const [search, setSearch] = useSearchParams()
  const practice = usePractice()
  const { workspace } = useStudio()
  const isFlow = track === 'flow'
  const active = practice.run !== null
  const drill = drills.find(item => item.id === search.get('drill')) ?? drills[0]
  const mode = modes.find(item => item.id === search.get('mode')) ?? modes[0]
  const buyer = buyers.find(item => item.id === search.get('buyer')) ?? buyers[0]
  const scenario = buyer.scenarios.find(item => item.id === search.get('scenario')) ?? buyer.scenarios[0]
  function choose(key: string, value: string) {
    const next = new URLSearchParams(search)
    next.set(key, value)
    if (key === 'buyer') next.delete('scenario')
    setSearch(next, { replace: true, preventScrollReset: true })
  }
  function begin() {
    const config: SessionConfig = isFlow ? {
      track, title: buyer.name, itemId: buyer.id, subtitle: `${mode.name}${mode.id === 'call' ? ` · ${scenario.title}` : ''}`, other: buyer.name,
      prompts: mode.id === 'opener' ? [`${buyer.name} speaking. You have thirty seconds.`, `${buyer.pushback} Try the opener again with a narrower point.`, 'One last try: start with the reason for calling, then ask one question.']
        : mode.id === 'objection' ? [buyer.pushback, 'I don’t have time to make this a priority. Why now?', 'Send me something instead. What exactly would you send?']
          : [`${buyer.name} speaking. ${scenario.id === 'no-show' ? 'Sorry I missed you earlier. What did you want to cover?' : 'I have a minute. What’s this about?'}`, buyer.pushback, 'What would you need to know about how we work today?', 'What exactly are you asking me to do next?'],
    } : {
      track, title: drill.name, itemId: drill.id, subtitle: categories.find(item => item.id === drill.category)?.name ?? 'Speaking drill', other: 'Coach',
      prompts: [drill.prompt, 'Try it again. This time, pause between complete thoughts and make your key word clear.', 'One more pass. Make the final line shorter and more deliberate.'],
    }
    void practice.start(config)
  }
  const startButton = <button className={`${button} w-full`} disabled={active} onClick={begin}><Icon name={isFlow ? 'phone' : 'mic'} />{active ? 'Practice in progress' : practice.result ? 'Start again' : isFlow ? `Start ${mode.id === 'call' ? 'call' : 'drill'}` : 'Start drill'}</button>
  const previous = workspace.sessions.find(item => item.id !== practice.result?.id && item.config.track === track && item.config.itemId === practice.result?.config.itemId)
  return <>
    <PageTitle label={isFlow ? 'Cold-call practice' : 'Speaking drills'} title={isFlow ? 'Flow' : 'Train'} description={isFlow ? 'Pick a buyer, press start and talk like it’s a real cold call. Practise your opener, respond to objections and choose a clear next step.' : 'The personal speaking track: articulation, flow, vocabulary, public speaking and story & control drills for daily delivery and confidence. Pick one, start, and just talk.'} />
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/20 bg-accent px-4 py-2 text-sm"><p><strong>Simulation mode.</strong> Scripted replies and sample scores. No API key required.</p><Link className="inline-flex min-h-11 items-center font-medium text-primary underline" to="/studio/settings">Open Settings</Link></div>
    <div className="space-y-5">
      <LivePanel practice={practice} />
      {practice.result && <div tabIndex={-1} ref={practice.scorePanel}>{practice.message && <p role="status" className="mb-3 text-sm text-muted">{practice.message}</p>}<Scorecard result={practice.result} previous={previous} /></div>}
      <section className={panel}>
        {isFlow ? <>
          <h2 className={h2}>What are we practising?</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">{modes.map(item => <Choice key={item.id} active={mode.id === item.id} disabled={active} title={item.name} detail={item.blurb} onClick={() => choose('mode', item.id)} />)}</div>
          <div className="mt-6 flex flex-wrap items-baseline justify-between gap-2"><h2 className={h2}>Pick your buyer</h2><p className="text-sm text-muted">{buyers.length} buyers · professional track</p></div>
          <p className="mt-1 text-sm text-muted">Each one has a different personality, situation and path through the call.</p>
          <p className="mt-2 text-sm text-muted">{mode.id === 'call' ? 'Pick a buyer and a scenario, then press Start on the selected scenario.' : 'Pick a buyer, then press Start on their card.'}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">{buyers.map(item => <Choice key={item.id} active={buyer.id === item.id} disabled={active} title={item.name} detail={`${item.role} · ${item.company}`} extra={item.tagline} action={mode.id !== 'call' ? startButton : undefined} onClick={() => choose('buyer', item.id)} />)}</div>
          {mode.id === 'call' && <><h2 className={`${h2} mt-6`}>Pick a scenario</h2><div className="mt-3 grid gap-3 sm:grid-cols-2">{buyer.scenarios.map(item => <Choice key={item.id} active={scenario.id === item.id} disabled={active} title={item.title} detail={item.brief} onClick={() => choose('scenario', item.id)} action={startButton} />)}</div></>}
        </> : <>
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className={h2}>Pick a drill</h2><p className="text-sm text-muted">{drills.length} drills · personal track</p></div>
          <p className="mt-1 text-sm text-muted">Everyday speaking — delivery, presence and confidence. Each drill is a short session with a coach who keeps it moving.</p>
          <p className="mt-2 text-sm text-muted">Tap a drill, then press Start on its card.</p>
          {categories.map(category => <section key={category.id} className="mt-5">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><h3 className={h2}>{category.name}</h3><p className="text-sm text-muted">{category.blurb}</p></div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{drills.filter(item => item.category === category.id).map(item => <Choice key={item.id} active={drill.id === item.id} disabled={active} title={item.name} detail={item.tagline} onClick={() => choose('drill', item.id)} action={startButton} />)}</div>
          </section>)}
        </>}
      </section>
    </div>
    <LeaveDialog practice={practice} />
  </>
}
