import {daily,onPhone} from './phone-reminders'
import {combineSessions,readSessions} from './practice-local'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import {useAccountSync} from './account'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { cloud, emptyWorkspace, getGeminiKey, type Workspace, type Settings } from './services'

export const panel = 'min-w-0 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-6'
export const button = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-transparent bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60'
export const secondary = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-input bg-card px-4 py-2 text-sm font-medium hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60'
export const h2 = 'font-display text-lg font-semibold tracking-tight'
export const eyebrow = 'text-xs font-semibold uppercase tracking-[0.16em] text-muted'

const paths = {
  calendar:'M3 5h18v16H3zM3 10h18M8 3v4m8-4v4M8 14h.2m4 0h.2m4 0h.2M8 17h.2m4 0h.2',
  case:'M3 7h18v14H3zM8 7V4h8v3M3 12l9 2 9-2M12 13v3',
  backup:'M5 17H4a4 4 0 0 1 1-8 7 7 0 0 1 14 0 4 4 0 0 1 0 8h-1M12 21V10m-4 4 4-4 4 4',
  chat:'M21 11a9 8 0 0 1-12 7.5L3 21l1.6-5.5A9 8 0 1 1 21 11Z M8 11h.1m4 0h.1m4 0h.1',
  note:'M12 4H4v16h16v-8M9 15l1-4 9-9 3 3-9 9-4 1Z',
  theme:'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  audio: 'M2 10v4 M6 6v12 M10 3v18 M14 8v8 M18 5v14 M22 10v4',
  mic: 'M12 19v3 M19 10v2a7 7 0 0 1-14 0v-2 M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z',
  phone: 'M22 17v3a2 2 0 0 1-2 2A19 19 0 0 1 2 4a2 2 0 0 1 2-2h3l2 6-2.3 2.3a15 15 0 0 0 7 7L16 15l6 2Z M15 2a9 9 0 0 1 7 7 M15 6a5 5 0 0 1 3 3',
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  trend: 'M2 17l7-7 4 4 8-8 M16 6h5v5',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z M10 2h4l1 3 2 .8 3-1 2 3-2 2v3l2 2-2 3-3-1-2 1-1 3h-4l-1-3-2-1-3 1-2-3 2-2v-3l-2-2 2-3 3 1L9 5z',
  arrow: 'M5 12h14 M12 5l7 7-7 7',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21a2 2 0 0 0 4 0',
  key: 'M15 2a5 5 0 0 0-4.5 7.3L3 17v4h4v-3h3v-3l3-3A5 5 0 1 0 15 2Z M17 7h.01',
}

export function Icon({ name, size = 16 }: { name: keyof typeof paths; size?: number }) {
  return <svg aria-hidden="true" className="shrink-0" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'audio' ? 2.4 : 1.8} strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>
}

const navigation = [
  ['train', 'Flow', 'mic'], ['flow', 'Train', 'phone'], ['read', 'Read', 'book'], ['track', 'Track', 'trend'], ['settings', 'Settings', 'settings'],
] as const

export const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
export function daysFrom(date: Date, offset: number) {
  const day = new Date(date)
  day.setDate(day.getDate() + offset)
  return day
}

const StudioContext = createContext<{ workspace: Workspace; connected: boolean; geminiConfigured: boolean; connecting: boolean; connect: () => Promise<void>; update: (f: (old: Workspace) => Workspace) => void; patchSettings: (data: Partial<Settings>) => void } | null>(null)
export function useStudio() {
  const studio = useContext(StudioContext)
  if (!studio) throw new Error('Studio context is missing')
  return studio
}

export function PageTitle({ label, title, description, action }: { label: string; title: string; description?: string; action?: ReactNode }) {
  return <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-7"><div>
    <title>{title} — Flowt Studio</title>
    {label!==title && <p className={eyebrow}>{label}</p>}
    <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
    {description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{description}</p>}
  </div>{action}</div>
}

function Reminder() {
  const { workspace: { settings }, patchSettings } = useStudio()
  const [now, setNow] = useState(() => new Date())
  const today = dateKey(now)
  useEffect(()=>{if(onPhone)void daily(settings.reminder,settings.time).catch(()=>{})},[settings.reminder,settings.time])
  const due = settings.reminder && now.toTimeString().slice(0, 5) >= settings.time
  useEffect(() => { const id = window.setInterval(() => setNow(new Date()), 15_000); return () => window.clearInterval(id) }, [])
  useEffect(() => {
    if (onPhone)return
    if (due && settings.notifiedOn !== today && settings.dismissedOn !== today && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        const notification = new Notification('Flowt Studio', { body: 'Daily drills due: Articulation and Flow.' })
        notification.onclick = () => window.focus()
        patchSettings({ notifiedOn: today })
      } catch { /* The in-app reminder is still available. */ }
    }
  }, [due, settings.notifiedOn, settings.dismissedOn, today, patchSettings])
  if (!due || settings.dismissedOn === today) return null
  return <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-primary/20 bg-accent p-3 text-sm"><Icon name="bell" /><p className="flex-1">Daily drills due: Articulation and Flow — two minutes each.</p><Link to="/studio/train" className={button}>Open Flow</Link><button className={secondary} onClick={() => patchSettings({ dismissedOn: today })}>Dismiss</button></div>
}

export function StudioLayout() {
  const ready=useAccountSync()
  const [workspace, setWorkspace] = useState(emptyWorkspace)
  const [connected, setConnected] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [geminiConfigured, setGeminiConfigured] = useState(() => !!getGeminiKey())
  const [error, setError] = useState('')
  const { pathname } = useLocation()
  const last = useRef({ settings: '', used: '' })
  const queue = useRef(Promise.resolve())
  const generation = useRef(0)
  async function connect() {
    const id = ++generation.current
    setConnecting(true); setError(''); setGeminiConfigured(!!getGeminiKey())
    try {
      const offline=readSessions().catch(()=>[])
      const data = await cloud.load()
      const cached=await offline
      if (id !== generation.current) return
      last.current = { settings: JSON.stringify(data.workspace.settings), used: JSON.stringify(data.workspace.used) }
      setWorkspace({...data.workspace,sessions:combineSessions(data.workspace.sessions,cached)}); setConnected(true); setGeminiConfigured(data.geminiConfigured || !!getGeminiKey())
    } catch (e) {
      if (id !== generation.current) return
      const local=await readSessions().catch(()=>[])
      if(id!==generation.current)return
      setWorkspace(old=>({...old,sessions:combineSessions(old.sessions,local)}))
      setConnected(false); setGeminiConfigured(!!getGeminiKey())
      setError(e instanceof Error ? e.message : 'Could not connect to Flowt.')
    } finally { if (id === generation.current) setConnecting(false) }
  }
  useEffect(() => { void connect(); return () => { generation.current++ } }, [])
  useEffect(() => {
    if (!connected) return
    const next = { settings: JSON.stringify(workspace.settings), used: JSON.stringify(workspace.used) }
    const previous = last.current
    const id = generation.current
    if (next.settings === previous.settings && next.used === previous.used) return
    last.current = next
    queue.current = queue.current.catch(() => {}).then(async () => {
      if (id !== generation.current) return
      if (next.settings !== previous.settings) await cloud.settings(workspace.settings)
      if (next.used !== previous.used) await cloud.tools(workspace.used)
    }).catch(() => { if (id === generation.current) setError('Preferences could not be synced. Reconnect in Settings to reload the cloud copy.') })
  }, [connected, workspace.settings, workspace.used])
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  const patchSettings = (data: Partial<Settings>) => { if (connected) setWorkspace(old => ({ ...old, settings: { ...old.settings, ...data } })) }
  return <StudioContext.Provider value={{ workspace, connected, connecting, geminiConfigured, connect, update: setWorkspace, patchSettings }}>
    <div className="studio-shell flex min-h-dvh flex-col bg-background pb-[calc(58px+env(safe-area-inset-bottom))] md:pb-0">
      <header className="studio-header sticky top-0 z-20 border-b border-border/70 bg-background">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-1.5 sm:px-5 md:py-3">
          <Link to="/" className="group flex min-h-11 items-center gap-2.5" aria-label="Flowt home"><span className="flex size-9 items-center justify-center rounded-xl bg-primary text-white shadow-xs transition-transform group-hover:-rotate-6"><Icon name="audio" /></span><span className="font-display text-lg font-semibold tracking-tight">Flowt</span></Link>
          <nav aria-label="Switch workspace" className="ml-auto flex items-center rounded-full border border-border bg-card p-1 text-sm md:ml-0">
            <Link to="/studio/train" aria-current={pathname !== '/studio/notes' ? 'true' : undefined} className={`inline-flex min-h-11 items-center rounded-full px-3 font-medium ${pathname !== '/studio/notes' ? 'bg-foreground text-background' : 'text-muted'}`}>Flowt</Link>
            <Link to="/studio/notes" aria-current={pathname === '/studio/notes' ? 'page' : undefined} className={`inline-flex min-h-11 items-center rounded-full px-3 font-medium ${pathname === '/studio/notes' ? 'bg-foreground text-background' : 'text-muted'}`}>Notes</Link>
          </nav>
          <nav aria-label="Studio" className="hidden items-center gap-1 rounded-full border border-border bg-card p-1 shadow-xs md:flex">
            {navigation.map(([id, label]) => <NavLink key={id} to={`/studio/${id}`} className={({ isActive }) => `inline-flex min-h-11 items-center rounded-full px-2 lg:px-3.5 text-sm font-medium ${isActive ? 'bg-foreground text-background' : 'text-muted hover:text-foreground'}`}>{label}</NavLink>)}
          </nav>
        </div>
      </header>
      <main data-page={pathname.split("/").at(-1)} className="studio-main mx-auto w-full min-w-0 max-w-5xl flex-1 px-3.5 py-4 sm:px-5 sm:py-8">
        {error && !(!connected && ['/studio/train','/studio/flow'].includes(pathname)) && pathname!=='/studio/notes' && pathname!=='/studio/read' && <p role="alert" className="mb-4 rounded-xl border border-border bg-card p-3 text-sm">{error}</p>}
        {connected && pathname!=="/studio/notes" && <Reminder />}
        {ready?<Outlet />:<p role="status">Syncing…</p>}
      </main>
      {pathname!=="/studio/notes"&&<><footer className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-3 px-4 pb-6 pt-2 text-sm text-muted sm:px-5 sm:pb-8"><span>Flowt — no login. Practise in Flow, Train or Read.</span><Link className="inline-flex min-h-11 items-center underline" to="/">About Flowt</Link></footer>
      <nav aria-label="Studio mobile navigation" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] md:hidden">
        {navigation.map(([id, label, icon]) => <NavLink key={id} to={`/studio/${id}`} className={({ isActive }) => `flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium ${isActive ? 'text-primary' : 'text-muted'}`}><Icon name={icon} size={20} />{label}</NavLink>)}
      </nav></>}
    </div>
  </StudioContext.Provider>
}
