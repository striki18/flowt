import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'

type WorkerState = 'stopped' | 'starting' | 'ready' | 'stopping' | 'unavailable' | 'unreachable'
const statusLabel: Record<WorkerState, string> = {
  stopped: 'Stopped',
  starting: 'Starting…',
  ready: 'Ready',
  stopping: 'Stopping…',
  unavailable: 'Unavailable',
  unreachable: 'Codespace running. Worker unreachable.',
}
const previewHost = 'staging-codespace-speech-worker-flowt.vasnt1808.workers.dev'
const endpoint = import.meta.env.VITE_FLOWT_WORKER_CONTROL_URL ||
  (window.location.hostname === previewHost ||
    (import.meta.env.VITE_FLOWT_PRIVATE_WORKER === 'true' && Capacitor.getPlatform() === 'android')
    ? 'https://fupjihyuizrovtuipkro.supabase.co/functions/v1/flowt-worker-control'
    : '')
const storageKey = 'flowt.private-speech-worker'

async function control(action: 'status' | 'start' | 'stop', key: string, signal: AbortSignal) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-flowt-worker-control': key,
  }
  if (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) headers.apikey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action }),
    cache: 'no-store',
    signal,
  })
  const result = await response.json()
  if (!response.ok || !Object.hasOwn(statusLabel, result.state)) {
    throw new Error(response.status === 401 ? 'Check your worker access key.' : result.error || 'Worker status unavailable.')
  }
  return result.state as WorkerState
}

export function SpeechWorkerControl() {
  const [key, setKey] = useState(() => sessionStorage.getItem(storageKey) || '')
  const [input, setInput] = useState('')
  const [state, setState] = useState<WorkerState>()
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const [open, setOpen] = useState(false)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    if (!endpoint || !key || checking) return
    const controller = new AbortController()
    const starting = state === 'starting'
    const deadline = Date.now() + 120_000
    let nextCheck: ReturnType<typeof setTimeout> | undefined
    const check = async () => {
      try {
        const next = await control('status', key, AbortSignal.any([controller.signal, AbortSignal.timeout(18000)]))
        if (!controller.signal.aborted) {
          const stillStarting = starting && next === 'unreachable' && Date.now() < deadline
          setState(stillStarting ? 'starting' : next)
          setError('')
          if ((next === 'starting' || next === 'stopping' || stillStarting) && Date.now() < deadline) nextCheck = setTimeout(check, 5000)
          else if (next === 'ready') nextCheck = setTimeout(check, 20000)
        }
      } catch (cause) {
        if (!controller.signal.aborted) setError((cause as Error).message)
      }
    }
    if (state === 'starting' || state === 'stopping') nextCheck = setTimeout(check, 3000)
    else void check()
    const refreshOnFocus = () => {
      if (!document.hidden) setRefresh(value => value + 1)
    }
    document.addEventListener('visibilitychange', refreshOnFocus)
    return () => {
      clearTimeout(nextCheck)
      controller.abort()
      document.removeEventListener('visibilitychange', refreshOnFocus)
    }
  // The operation effect owns its follow-up polling until the next user action.
  }, [checking, key, refresh])

  if (!endpoint) return null

  async function change(action: 'start' | 'stop') {
    setChecking(true)
    setError('')
    try {
      setState(await control(action, key, AbortSignal.timeout(25000)))
    } catch (cause) {
      setError((cause as Error).message)
    } finally {
      setChecking(false)
    }
  }

  const action = state === 'stopped' ? 'start' : state === 'ready' || state === 'unreachable' ? 'stop' : null
  const label = !key ? 'Worker setup' : checking ? 'Working…' : error ? 'Worker status' : state ? statusLabel[state] : 'Checking…'
  const accessibleLabel = action === 'start' ? 'Start speech worker' :
    action === 'stop' ? 'Stop speech worker' : !key || error ? 'Speech worker setup' : 'Check speech worker status'
  const headerButton = 'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-medium disabled:opacity-60'
  const canRetry = state === 'starting' || state === 'stopping' || state === 'unavailable'
  const indicator = error ? '' :
    checking || state === 'starting' || state === 'stopping' ? 'bg-amber-400' :
      state === 'ready' ? 'bg-blue-500' : ''

  return <div className="relative ml-auto shrink-0 md:ml-0" onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}>
    <button className="relative grid size-11 place-items-center rounded-full text-foreground hover:bg-accent disabled:cursor-wait"
      type="button" aria-label={error ? 'Speech worker status and setup' : accessibleLabel}
      title={label}
      aria-expanded={!key || error ? open : undefined} disabled={checking || (key && !state && !error) || undefined}
      onClick={() => {
        if (!key || error) setOpen(value => !value)
        else if (action) void change(action)
        else if (canRetry) setRefresh(value => value + 1)
      }}>
      <svg aria-hidden="true" className="size-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M12 3v8m5.7-5.7a8 8 0 1 1-11.4 0"/>
      </svg>
      {indicator && <span aria-hidden="true" className={`absolute right-2 top-2 size-2 rounded-full ring-2 ring-background ${indicator}`}/>}
      <span role="status" className="sr-only">{label}</span>
    </button>
    {open && <section aria-label="Speech worker setup" className="absolute right-0 top-full mt-2 w-60 max-w-[85vw] space-y-2 rounded-xl border border-border bg-card p-3 shadow-lg">
      {!key ? <form className="flex flex-col gap-2" onSubmit={e => {
        e.preventDefault()
        sessionStorage.setItem(storageKey, input.trim())
        setKey(input.trim())
        setInput('')
        setOpen(false)
      }}>
        <input className="min-h-11 min-w-0 flex-1 rounded-xl border border-input bg-card px-3" type="password" autoComplete="off" aria-label="Worker access key" placeholder="Worker access key" value={input} onChange={e => setInput(e.target.value)}/>
        <button className={headerButton} disabled={input.trim().length < 32}>Connect</button>
      </form> : <>
        <button type="button" className={headerButton} onClick={() => setRefresh(value => value + 1)}>Check status</button>
        <button type="button" className={headerButton} onClick={() => {
          sessionStorage.removeItem(storageKey)
          setState(undefined)
          setError('')
          setKey('')
        }}>Forget key</button>
      </>}
      {error && <p role="alert" className="text-sm">{error}</p>}
    </section>}
  </div>
}
