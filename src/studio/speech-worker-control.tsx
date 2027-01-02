import { useEffect, useState } from 'react'
import { button, Icon, secondary } from './layout'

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
  (window.location.hostname === previewHost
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

export function SpeechWorkerControl({ reveal }: { reveal: boolean }) {
  const [key, setKey] = useState(() => sessionStorage.getItem(storageKey) || '')
  const [input, setInput] = useState('')
  const [state, setState] = useState<WorkerState>()
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const [open, setOpen] = useState(false)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    if (!endpoint || !open || !key || checking) return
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
        }
      } catch (cause) {
        if (!controller.signal.aborted) setError((cause as Error).message)
      }
    }
    if (state === 'starting' || state === 'stopping') nextCheck = setTimeout(check, 3000)
    else void check()
    return () => {
      clearTimeout(nextCheck)
      controller.abort()
    }
  // The operation effect owns its follow-up polling until the next user action.
  }, [checking, key, open, refresh])

  if (!endpoint || (!reveal && !key)) return null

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

  return <details name="preferences" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary><Icon name="audio" size={19}/>Speech worker</summary>
    <section className="space-y-3 py-2">
      {key ? <>
        <p className="text-sm" role="status">{checking ? 'Working…' : state ? statusLabel[state] : 'Checking…'}</p>
        <div className="flex flex-wrap gap-2">
          {state === 'stopped'
            ? <button type="button" className={button} disabled={checking} onClick={() => void change('start')}>Start worker</button>
            : <button type="button" className={secondary} disabled={checking || (state !== 'ready' && state !== 'starting' && state !== 'unreachable')} onClick={() => void change('stop')}>Stop worker</button>}
          <button type="button" className={secondary} disabled={checking} onClick={() => setRefresh(value => value + 1)}>Check status</button>
          <button type="button" className={secondary} onClick={() => {
            sessionStorage.removeItem(storageKey)
            setState(undefined)
            setError('')
            setKey('')
          }}>Forget access key</button>
        </div>
      </> : <form className="flex flex-wrap gap-2" onSubmit={e => {
        e.preventDefault()
        sessionStorage.setItem(storageKey, input.trim())
        setKey(input.trim())
        setInput('')
      }}>
        <input className="min-h-11 min-w-0 flex-1 rounded-xl border border-input bg-card px-3" type="password" autoComplete="off" aria-label="Worker access key" placeholder="Worker access key" value={input} onChange={e => setInput(e.target.value)}/>
        <button className={button} disabled={input.trim().length < 32}>Connect</button>
      </form>}
      {error && <p role="alert" className="text-sm">{error}</p>}
    </section>
  </details>
}
