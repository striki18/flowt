import {Info} from "./info"
import {daily,onPhone,phonePermission,allowExact,notesEnabled,taskTime,changeTaskTime,toggleTasks} from './phone-reminders'
import {VoiceSettings} from "./voice-settings"
import {FocusSettings} from './learning'
import {Account} from './account'
import {ProgressView} from './visuals'
import {DeviceBackup} from './device-backup-panel'
import {Themes} from './themes'
import {ReadingLog} from './reader'
import { DeviceCheck } from './device-check'
import {DailyWorkout,SpeechPatterns} from './workouts'
import { PracticeArchive } from './solo'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { tools } from './catalog'
import { scenarioVersion } from './scenario-depth'
import { ReviewPanel, VocabularyPractice } from './review-panel'
import { button, dateKey, daysFrom, eyebrow, h2, Icon, PageTitle, panel, secondary, useStudio } from './layout'
import { recommend, Scorecard, textField } from './practice'
import { previousComparable, samePracticeConditions, validScoredAttempt } from './comparison'
import { getGeminiKey, saveGeminiKey, type Accent, type Result, type Track } from './services'

const badge = 'inline-flex rounded-full bg-accent px-2.5 py-1 text-xs font-medium text-primary'
const average = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
const displayScore = (value: number, count: number) => count ? value.toFixed(1) : '—'

export function ToolsPage() {
  const { workspace, update } = useStudio()
  const month = dateKey(new Date()).slice(0, 7)
  const used = (item: typeof tools[number]) => item.monthly ? workspace.used[item.id] === month : Boolean(workspace.used[item.id])
  const available = tools.filter(item => !used(item))
  const featured=useRef<HTMLElement>(null)
  const [chosen,pick]=useState(()=>{
    try{return localStorage.getItem('flowt.featured-tool')||''}catch{return ''}
  })
  const next = tools.find(item=>item.id===chosen)??available[0]
  function choose(id:string){
    pick(id)
    try{localStorage.setItem('flowt.featured-tool',id)}catch{/* Keep the choice for this visit. */}
    requestAnimationFrame(()=>{
      featured.current?.focus({preventScroll:true})
      featured.current?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
    })
  }
  function toggle(item: typeof tools[number]) {
    if(next?.id===item.id&&!used(item))choose("")
    update(old => {
      const entries = { ...old.used }
      if (item.monthly ? entries[item.id] === month : entries[item.id]) delete entries[item.id]
      else entries[item.id] = month
      return { ...old, used: entries }
    })
  }
  return <>
    <Link to="/studio/settings" className="inline-flex min-h-11 items-center text-sm text-muted hover:text-foreground">← Settings</Link>
    <PageTitle label="External Tools" title="External Tools" action={<Link className={button} to="/studio/flow">Start voice practice</Link>} />
    <section ref={featured} tabIndex={-1} aria-label="Featured tool" className={panel+" tools-next scroll-mt-24 focus:outline-none"}>
      <p className={`${eyebrow} flex items-center gap-2`}><Icon name="phone" /> Next up {next&&used(next)&&" · Used up"}</p>
      <h2 className="mt-3 font-display text-2xl font-semibold tracking-tight">{next ? next.name : 'Free minutes are used up'}</h2>
      {next ? <>
        <p className="mt-1 text-sm text-muted">{next.allowance} · {next.monthly ? 'resets every month' : 'one-time free allowance'}</p>
        <p className="mt-3 text-sm leading-relaxed text-muted">{next.note}</p>
        <a className={`${button} mt-5`} href={next.url} target="_blank" rel="noopener noreferrer">Open {next.name} <Icon name="arrow" /></a>
      </> : <p className="mt-2 text-sm text-muted">Restore a tool, or start a practice session in Train.</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted" role="status">{available.length} of {tools.length} tools available</p><button className={secondary} disabled={available.length === tools.length} onClick={() => update(old => ({ ...old, used: {} }))}>Restore all tools</button></div>
    </section>
    <section className="mt-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2"><h2 className={h2}>All free tools</h2><p className="text-sm text-muted">Allowances change — check each tool’s page</p></div>
      <div className="tool-list grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {tools.map(item => <article className={`${panel} relative flex flex-col`} key={item.id}>
          <div className="flex items-start justify-between gap-2"><h3 className={h2}><button type="button" aria-pressed={next?.id===item.id} className="text-left after:absolute after:inset-0 cursor-pointer" onClick={()=>choose(item.id)}>{item.name}</button></h3><span className={badge}>{next?.id===item.id?"Selected · ":""}{used(item) ? 'Used up' : 'Available'}</span></div>
          <p className="mt-2 text-sm font-medium">{item.allowance}</p>
          <p className="mt-1 text-sm text-muted">{item.monthly ? 'Monthly reset' : 'One-time allowance'}</p>
          <p className="mt-3 flex-1 text-sm leading-relaxed text-muted">{item.note}</p>
          <div className="mt-4 flex flex-wrap gap-2"><button className={secondary+" relative"} onClick={()=>choose(item.id)}>{next?.id===item.id?"View at top":"Select"}</button><button className={secondary+" relative"} aria-label={`${used(item) ? 'Restore' : 'Mark used'} ${item.name}`} onClick={() => toggle(item)}>{used(item) ? 'Restore' : 'Mark used up'}</button></div>
        </article>)}
      </div>
    </section>
  </>
}

function weekStart(date: Date) { return daysFrom(date, -((date.getDay() + 6) % 7)) }

function streaks(sessions: Result[], today: Date) {
  const dateFor = (result: Result) => new Date(result.finishedAt)
  const activeDays = new Set(sessions.map(result => dateKey(dateFor(result))))
  const activeWeeks = new Set(sessions.map(result => dateKey(weekStart(dateFor(result)))))
  let daily = 0, weekly = 0, best = 0, current = 0, last: Date | undefined
  let cursor = activeDays.has(dateKey(today)) ? today : daysFrom(today, -1)
  while (activeDays.has(dateKey(cursor))) { daily++; cursor = daysFrom(cursor, -1) }
  cursor = weekStart(today)
  if (!activeWeeks.has(dateKey(cursor))) cursor = daysFrom(cursor, -7)
  while (activeWeeks.has(dateKey(cursor))) { weekly++; cursor = daysFrom(cursor, -7) }
  for (const day of [...activeDays].sort()) {
    current = last && dateKey(daysFrom(last, 1)) === day ? current + 1 : 1
    best = Math.max(best, current)
    last = new Date(`${day}T12:00:00`)
  }
  const week = dateKey(weekStart(today))
  return { daily, weekly, best, thisWeek: sessions.filter(result => dateKey(weekStart(dateFor(result))) === week).length, practised: activeDays.has(dateKey(today)) }
}

type Range = 'day' | 'week' | 'month'
const ranges: { id: Range; name: string }[] = [{ id: 'day', name: 'Day' }, { id: 'week', name: 'Week' }, { id: 'month', name: 'Month' }]
const trackName = (track: Track) => track === 'flow' ? 'Train' : 'Flow'
const trackClass = (track: Track) => track === 'flow' ? 'bg-primary' : 'bg-[#a66823]'

function periods(sessions: Result[], range: Range, today: Date) {
  const formatter = new Intl.DateTimeFormat(undefined, range === 'month' ? { month: 'short' } : { month: 'short', day: 'numeric' })
  const bucket = (date: Date) => range === 'week' ? dateKey(weekStart(date)) : range === 'month' ? dateKey(date).slice(0, 7) : dateKey(date)
  return Array.from({ length: 7 }, (_, i) => {
    const offset = i - 6
    const date = range === 'month' ? new Date(today.getFullYear(), today.getMonth() + offset, 1) : range === 'week' ? daysFrom(weekStart(today), offset * 7) : daysFrom(today, offset)
    const key = bucket(date)
    return { key, label: formatter.format(date), sessions: sessions.filter(item => bucket(new Date(item.finishedAt)) === key) }
  })
}

function TrendChart({ data, track }: { data: ReturnType<typeof periods>; track?: Track }) {
  const tracks: Track[] = track ? [track] : ['flow', 'train']
  const values = data.map(period => ({
    ...period, data: tracks.map(kind => {
      const list = period.sessions.filter(item => item.config.track === kind && (!track || validScoredAttempt(item) && !item.config.benchmark))
      return { kind, count: list.length, value: track ? average(list.flatMap(item => item.score.overall === null ? [] : [item.score.overall])) : list.length }
    }),
  }))
  const max = track ? 10 : Math.max(1, ...values.flatMap(item => item.data.map(entry => entry.value)))
  return <figure className="mt-3">
    <div className="grid grid-cols-7 gap-1" aria-hidden="true">{values.map(item => <div key={item.key} className="min-w-0 text-center">
      <div className="flex h-24 items-end justify-center gap-0.5 rounded-t bg-background">{item.data.map(entry => <span key={entry.kind} className={`w-2.5 rounded-t ${trackClass(entry.kind)} ${entry.value ? '' : 'opacity-20'}`} style={{ height: `${entry.value ? entry.value / max * 100 : 2}%` }} />)}</div>
      <span className="mt-1 block text-xs leading-tight text-muted">{item.label}</span>
    </div>)}</div>
    <figcaption className="sr-only">{values.map(item => `${item.label}: ${item.data.map(entry => `${trackName(entry.kind)} ${track ? entry.count ? `${entry.value.toFixed(1)} out of 10` : 'no scores' : `${entry.value} sessions`}`).join(', ')}`).join('; ')}</figcaption>
  </figure>
}

function SkillBreakdown({ track, sessions }: { track: Track; sessions: Result[] }) {
  const relevant = sessions.filter(item => item.config.track === track && !item.config.benchmark && validScoredAttempt(item) && ['flowt-v2','flowt-v3','flowt-v4'].includes(item.score.rubricVersion||''))
  const skills = [...new Set(relevant.flatMap(item => item.score.skills.map(skill => skill.name)))]
  return <div><h3 className="text-sm font-semibold">{trackName(track)} · {track === 'flow' ? 'cold-call skills' : 'speaking skills'}</h3>
    {!skills.length ? <p className="mt-2 text-sm text-muted">No sessions yet for this track.</p> : <dl className="mt-3 space-y-2">{skills.map(skill => {
      const values = relevant.flatMap(item => item.score.skills.filter(entry => entry.name === skill).map(entry => entry.value))
      const mean = average(values)
      return <div key={skill} className="grid grid-cols-[minmax(5rem,1fr)_2fr_auto] items-center gap-2 text-sm"><dt>{skill}</dt><dd className="contents"><span className="h-2 rounded-full bg-secondary" aria-hidden="true"><span className={`block h-full rounded-full ${trackClass(track)}`} style={{ width: `${mean * 10}%` }} /></span><span className="tabular-nums text-muted">{displayScore(mean, values.length)} / 10</span></dd></div>
    })}</dl>}
  </div>
}

export function TrackPage() {
  const { workspace } = useStudio()
  const [range, setRange] = useState<Range>('day')
  const [filter, setFilter] = useState<Track | 'all'>('all')
  const [skillFilter,setSkillFilter]=useState('all')
  const [exerciseFilter,setExerciseFilter]=useState('all')
  const [query,go]=useSearchParams()
  const section=query.get('section')
  const session=section==='history'?workspace.sessions.find(item=>item.id===query.get('session')):undefined
  useEffect(()=>{window.scrollTo(0,0)},[section,session?.id])
  const groups=[[["history","Session history"],["skills","Skill breakdown"],["activity","Activity"],["trends","Performance trends"]],[["workout","Daily workout"],["retention","Skill retention"],["vocabulary","Active vocabulary"],["benchmark","Speaking benchmark"],["transfer","Flow → Train check"]],[["reading","Reading aloud"],["archive","Freestyle recordings and data downloads"]]]
  const today = new Date()
  const sessions = workspace.sessions
  const spoken = sessions.filter(row=>row.duration>0 && row.transcript.some(turn=>turn.speaker==='user' && turn.text.trim()))
  const streak = streaks(spoken, today)
  const sevenDays = periods(spoken, 'day', today)
  const trend = periods(spoken, range, today)
  const history = sessions.filter(item => (filter === 'all' || item.config.track === filter) && (skillFilter==='all'||item.score.skills.some(s=>s.name===skillFilter)) && (exerciseFilter==='all'||item.config.itemId===exerciseFilter))
  const availableSkills=[...new Set(sessions.flatMap(s=>s.score.skills.map(x=>x.name)))].sort()
  const exercises=[...new Map(sessions.map(s=>[s.config.itemId,s.config.title])).entries()]
  const benchmarks=sessions.filter(s=>s.config.benchmark&&validScoredAttempt(s)&&['flowt-v2','flowt-v3','flowt-v4'].includes(s.score.rubricVersion||''))
  const flowSessions=sessions.filter(s=>s.config.track==='flow'&&s.config.scenarioVersion===scenarioVersion&&validScoredAttempt(s)&&['flowt-v2','flowt-v3','flowt-v4'].includes(s.score.rubricVersion||''))
  const latestBenchmark=benchmarks[0]
  const previousBenchmark=latestBenchmark?previousComparable(benchmarks,latestBenchmark):undefined
  const loop=flowSessions.flatMap(first=>{
    const weakness=[...first.score.skills].sort((a,b)=>a.value-b.value)[0]
    if(!weakness)return []
    const follow=flowSessions.find(s=>s.finishedAt>first.finishedAt&&samePracticeConditions(s,first)&&s.score.skills.some(x=>x.name===weakness.name))
    const training=sessions.find(s=>s.finishedAt>first.finishedAt&&(!follow||s.finishedAt<follow.finishedAt)&&s.config.track==='train'&&validScoredAttempt(s)&&s.config.itemId===recommend(first).drill.id)
    return training?[{first,follow,training,weakness}]:[]
  })[0]
  const metrics = [
    ['Daily streak', `${streak.daily} ${streak.daily === 1 ? 'day' : 'days'}`],
    ['Weekly streak', `${streak.weekly} ${streak.weekly === 1 ? 'week' : 'weeks'}`],
    ['This week', `${streak.thisWeek} ${streak.thisWeek === 1 ? 'session' : 'sessions'}`],
    ['Best streak', `${streak.best} ${streak.best === 1 ? 'day' : 'days'}`],
  ]
  if(session)return <>
    <Link className="return-link" to="/studio/track?section=history">‹ Session history</Link>
    <Scorecard key={session.id} result={session} previous={previousComparable(sessions,session)} />
  </>
  if(groups.some(group=>group.some(([id])=>id===section)))return <>
    <Link className="return-link" to="/studio/track">‹ Track</Link>
    <div className="space-y-5">
      {section==='history'&&<>
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className={h2}>Session history</h2><p className="mt-1 text-sm text-muted">Every call and drill, newest first.</p></div><div className="flex flex-wrap gap-2"><label className="flex items-center gap-2 text-sm">Track<select className={textField} value={filter} onChange={event => setFilter(event.target.value as Track | 'all')}><option value="all">All</option><option value="flow">Train</option><option value="train">Flow</option></select></label><label className="flex items-center gap-2 text-sm">Skill<select className={textField} value={skillFilter} onChange={e=>setSkillFilter(e.target.value)}><option value="all">All</option>{availableSkills.map(x=><option key={x}>{x}</option>)}</select></label><label className="flex items-center gap-2 text-sm">Exercise<select className={textField} value={exerciseFilter} onChange={e=>setExerciseFilter(e.target.value)}><option value="all">All</option>{exercises.map(([id,name])=><option value={id} key={id}>{name}</option>)}</select></label></div></div>
        {!history.length ? <p className="mt-5 rounded-xl border border-dashed border-border p-4 text-sm text-muted">{sessions.length ? 'No sessions yet for this track.' : 'Nothing tracked yet. Finish a Train call or a Flow drill to see it here.'}</p> : <ul className="mt-4 divide-y divide-border">
          {history.map(item => <li key={item.id} className="py-3">
            <button className="flex min-h-11 w-full cursor-pointer flex-wrap items-center justify-between gap-3 rounded-lg text-left" onClick={()=>go({section:"history",session:item.id})}>
              <span><span className="block text-sm font-semibold">{item.config.title}{item.config.benchmark?' · Benchmark':''}</span><span className="mt-1 block text-sm text-muted">{trackName(item.config.track)} · {new Date(item.finishedAt).toLocaleString()}</span></span>
              <span className={badge}>{item.score.overall === null ? 'Not scored' : item.score.overall.toFixed(1) + ' / 10'} ›</span>
            </button>

          </li>)}
        </ul>}
      </section>
      </>}
      {section==='skills'&&<>
      <section className={panel}>
        <h2 className={h2}>Skill breakdown</h2><p className="mt-1 text-sm text-muted">Skills vary by exercise and available audio.</p>
        <div className="mt-4 grid gap-5 sm:grid-cols-2"><SkillBreakdown track="flow" sessions={sessions} /><SkillBreakdown track="train" sessions={sessions} /></div>
      </section>
      <SpeechPatterns sessions={sessions}/>
      </>}
      {section==='activity'&&<>
      <section className={panel}>
        <h2 className={h2}>Practice streaks</h2>
        <p className="mt-1 text-sm text-muted">{streak.practised ? 'Practised today — your streak is alive.' : 'Finish a Flow drill or Train call to keep your streak going.'}</p>
        <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{metrics.map(([label, value]) => <div className="rounded-xl border border-border bg-background p-3" key={label}><dt className="text-sm text-muted">{label}</dt><dd className="mt-1 font-display text-xl font-semibold">{value}</dd></div>)}</dl>
      </section>
      <section className={panel}>
        <h2 className={h2}>Activity</h2><p className="mt-1 text-sm text-muted">Sessions per day · last 7 days</p>
        <ol className="mt-4 grid grid-cols-7 gap-1.5">{sevenDays.map(item => <li key={item.key} className={`rounded-lg border p-1.5 text-center sm:p-3 ${item.sessions.length ? 'border-primary/40 bg-accent' : 'border-border bg-background'}`}><span className="block text-xs leading-tight text-muted">{item.label}</span><span className="mt-1 block text-sm font-semibold" aria-label={`${item.sessions.length} sessions`}>{item.sessions.length}</span></li>)}</ol>
      </section>
      </>}
      {section==='trends'&&<>
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className={h2}>Performance trends</h2><p className="mt-1 text-sm text-muted">Sessions completed · Train vs Flow</p></div>
          <div className="inline-flex gap-1 rounded-full border border-border p-1" aria-label="Trend period">{ranges.map(item => <button key={item.id} className={range === item.id ? button : secondary} aria-pressed={range === item.id} onClick={() => setRange(item.id)}>{item.name}</button>)}</div>
        </div>
        <div className="mt-4 flex flex-wrap gap-4 text-sm text-muted">{(['flow', 'train'] as const).map(track => <span key={track} className="flex items-center gap-2"><span className={`size-2.5 rounded-full ${trackClass(track)}`} />{trackName(track)}</span>)}</div>
        <TrendChart data={trend} />
        <div className="mt-6 grid gap-5 sm:grid-cols-2">{(['flow', 'train'] as const).map(track => <div key={track}><h3 className="text-sm font-semibold">{trackName(track)} · average observed score</h3><TrendChart data={trend} track={track} /></div>)}</div>
      </section>
      </>}
      {section==='workout'&&<DailyWorkout standalone sessions={sessions}/>}
      {section==='retention'&&<>
      <ReviewPanel sessions={sessions} now={today.getTime()} />
      </>}
      {section==='vocabulary'&&<>
      <VocabularyPractice sessions={sessions}/>
      </>}
      {section==='benchmark'&&<>
      <section className={panel}>
        <h2 className={h2}>Speaking benchmark</h2>
        <p className="mt-1 text-sm text-muted">Repeat weekly or monthly. Benchmarks are separate from skill averages.</p>
        <Link className={`${button} mt-3`} to="/studio/train?drill=benchmark-speaking">Take benchmark</Link>
        {latestBenchmark&&<p className="mt-3 text-sm">Latest benchmark: <strong>{latestBenchmark.score.overall?.toFixed(1)}/10</strong>{previousBenchmark? ` · Previous comparable: ${previousBenchmark.score.overall?.toFixed(1)}/10`:' · No comparable previous benchmark yet.'}</p>}
        {benchmarks.length>0&&<div className="mt-3 text-sm">{benchmarks.slice(0,6).map(s=><p key={s.id} className="py-1">{new Date(s.finishedAt).toLocaleDateString()} · {s.score.overall?.toFixed(1)}/10 · {s.score.analytics?.words??'—'} words</p>)}</div>}
      </section>
      </>}
      {section==='transfer'&&<>
      <section className={panel}>
        <h2 className={h2}>Flow → Train check</h2>
        {loop?<p className="mt-2 text-sm leading-relaxed">Your {loop.weakness.name.toLowerCase()} score was {loop.weakness.value.toFixed(1)}/10. You practised {loop.training.config.title}. {loop.follow?`A comparable call scored ${loop.follow.score.skills.find(s=>s.name===loop.weakness.name)?.value.toFixed(1)}/10 afterward.`:'Repeat the same buyer, mode, scenario and difficulty to check whether it improved.'}</p>:<p className="mt-2 text-sm text-muted">Finish a Train call, do its recommended Flow drill, then repeat the same buyer and scenario to measure improvement.</p>}
        {loop&&!loop.follow&&<Link className={`${secondary} mt-3`} to={`/studio/flow?mode=${loop.first.config.mode}&buyer=${loop.first.config.itemId}&scenario=${loop.first.config.scenarioId}&level=${loop.first.config.level??"beginner"}`}>Repeat comparable call</Link>}
      </section>
      </>}
      {section==='reading'&&<>
    <ReadingLog/>
      </>}
      {section==='archive'&&<>
      <PracticeArchive sessions={sessions}/>
      </>}
    </div>
  </>
  return <>
    <PageTitle label="Track" title="Track" />
    <ProgressView sessions={sessions} spoken={spoken}/>
    <nav aria-label="Track details" className="track-groups">
      {groups.map(group=><div className="settings-group" key={group[0][0]}>
        {group.map(([id,label])=><Link key={id} to={'/studio/track?section='+id}>{label}</Link>)}
      </div>)}
    </nav>
  </>
}

const accents: { id: Accent; name: string }[] = [{ id: 'us', name: 'US English' }, { id: 'uk', name: 'UK English' }, { id: 'au', name: 'Australian' }]

export function SettingsPage() {
  const { workspace: { settings }, connected, connect, patchSettings } = useStudio()
  const [permission,setPermission]=useState<NotificationPermission|'unsupported'>(()=>onPhone?'default':typeof Notification==='undefined'?'unsupported':Notification.permission)
  const [taskAlerts,setTaskAlerts]=useState(notesEnabled)
  const [summary,setSummary]=useState(taskTime)
  const [alertError,reportAlert]=useState("")
  useEffect(()=>{if(onPhone)void phonePermission().then(ok=>setTaskAlerts(ok&&notesEnabled()))},[])
  const [geminiKey,setGeminiKey]=useState('')
  const [keySaved,setKeySaved]=useState(()=>!!getGeminiKey())
  const toggleClass='flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium'
  const checkClass='size-4 accent-primary'
  async function notifications() {
    if(onPhone){
      const enabled=await phonePermission(true)
      setPermission(enabled?'granted':'denied')
      if(enabled)await daily(true,settings.time)
      return
    }
    try {if(typeof Notification!=='undefined')setPermission(await Notification.requestPermission())}
    catch{/* Browser notification permission unavailable. */}
  }
  return <>
    <PageTitle label="Settings" title="Settings" />
    <div className="settings-page max-w-2xl space-y-5">
      <Account/>
      <div className="settings-group">
        <FocusSettings/>
        <VoiceSettings/>
          <details name="preferences"><summary><Icon name="theme" size={19}/>Appearance</summary><Themes/></details>
        <details name="preferences"><summary><Icon name="audio" size={19}/>Voice accent<Info title="Voice accent">Choose how your coach or conversation partner speaks in Flow and Train. Try an accent you expect to hear in an interview. This setting only changes the speaker you hear.</Info></summary><fieldset disabled={!connected}><section className={panel}>
        <div className="mt-4 flex flex-wrap gap-2" aria-label="Accent">{accents.map(item=><button key={item.id} className={settings.accent===item.id?button:secondary} aria-pressed={settings.accent===item.id} onClick={()=>patchSettings({accent:item.id})}>{item.name}</button>)}</div>
      </section></fieldset></details>
        <details name="preferences"><summary><Icon name="bell" size={19}/>Task alerts<Info title="Task alerts">Get alerts for timed tasks in Notes and a daily summary of unfinished tasks without a time.</Info></summary>
          <div className="space-y-2 text-sm">
            <label className={toggleClass}><input className={checkClass} type="checkbox" checked={taskAlerts} onChange={async e=>{
              const checked=e.currentTarget.checked
              try{await toggleTasks(checked);setTaskAlerts(checked);reportAlert("")}catch(e){reportAlert((e as Error).message)}
            }}/>Notify me about tasks</label>
            <label className="flex items-center justify-between gap-2">Daily summary<input className={textField} type="time" value={summary} onChange={e=>{
              const time=e.target.value
              if(time){setSummary(time);void changeTaskTime(time)?.catch(e=>reportAlert(e.message))}
            }}/></label>
            <p className="text-xs text-muted">Timed tasks alert you 30 minutes before, 10 minutes before and when due.</p>
            {onPhone?<button className="underline" onClick={()=>void allowExact()}>Android alarm settings</button>:<p className="text-xs text-muted">Keep Flowt open for browser alerts.</p>}
            {alertError&&<p role="alert">{alertError}</p>}
          </div>
        </details>
        <details name="preferences"><summary><Icon name="bell" size={19}/>Daily reminder<Info title="Daily reminder">Choose a time to practise speaking each day. Tasks in Notes have separate alerts.</Info></summary><fieldset disabled={!connected}><section className={panel}>
        <div className="mt-4 flex flex-wrap gap-4"><label className={toggleClass}><input className={checkClass} type="checkbox" checked={settings.reminder} onChange={e=>patchSettings({reminder:e.target.checked,dismissedOn:'',notifiedOn:''})} /> Remind me daily</label><input className={textField} type="time" aria-label="Reminder time" value={settings.time} onChange={e=>patchSettings({time:e.target.value||'18:00',dismissedOn:'',notifiedOn:''})} /></div>
        {settings.reminder&&permission==='default'&&<button className={`${secondary} mt-4`} onClick={()=>void notifications()}>Allow notifications</button>}
        {settings.reminder&&(permission==='denied'||permission==='unsupported')&&<p className="mt-3 text-sm text-muted">Browser notifications are unavailable. You’ll still see the in-app reminder.</p>}
        <p className="mt-4 text-sm leading-relaxed text-muted">{onPhone?<button onClick={()=>void allowExact()}>Android alarm settings</button>:"The reminder appears in Studio after the chosen time. Notifications cannot fire when Flowt is closed."}</p>
      </section></fieldset></details>
      </div>
      <div className="settings-group">
        <details name="preferences"><summary><Icon name="key" size={19}/>API key</summary><section className={panel}>

        <h2 className={`${h2} mt-3`}>Your free Gemini key</h2>
        <p className="mt-1 text-sm text-muted">Saved on this device.</p>
        {keySaved&&<div className="mt-4 flex flex-wrap items-center gap-3"><span className="text-sm">Key saved — ending in {getGeminiKey().slice(-4)}</span><button type="button" className={secondary} onClick={()=>{saveGeminiKey('');setKeySaved(false);setGeminiKey('');void connect()}}>Remove</button></div>}
        <form className="mt-4 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();saveGeminiKey(geminiKey.trim());setKeySaved(true);setGeminiKey('');void connect()}}>
          <input aria-label="Gemini API key" className={`${textField} min-w-0 flex-1`} type="password" autoComplete="off" spellCheck={false} placeholder="Paste Gemini API key" value={geminiKey} onChange={e=>setGeminiKey(e.target.value)} />
          <button className={button} disabled={!geminiKey.trim()} type="submit">{keySaved?'Replace key':'Save key'}</button>
        </form>
        <p className="mt-3 text-xs text-muted">Get a free key at aistudio.google.com/apikey.</p>
      </section></details>
        <DeviceCheck/><DeviceBackup/>
      </div>
      <div className="settings-group"><Link to="/studio/settings/tools"><Icon name="grid" size={19}/>External Tools</Link></div>
    </div>
  </>
}

