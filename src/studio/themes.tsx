import {scope} from './account-session'
import { useState, useSyncExternalStore } from 'react'

const choices = ['Light', 'Charcoal', 'Black', 'System'] as const
type Theme = typeof choices[number]
const key = 'flowt.theme.v1'+scope
const dark = matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()
function read(): Theme {
  try {
    const stored = localStorage.getItem(key) as Theme
    if (choices.includes(stored)) return stored
  } catch { /* A temporary selection still works without local storage. */ }
  return 'System'
}
let current = read()
function apply() {
  const palette = current === 'System' ? dark.matches ? 'Charcoal' : 'Light' : current
  document.documentElement.dataset.theme = palette
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',
    { Light: '#f7f6f2', Black: '#000000', Charcoal: '#292a2c' }[palette])
  listeners.forEach(listener => listener())
}
apply()
dark.addEventListener('change', apply)
window.addEventListener('storage', event => {
  if (event.key === null || event.key === key) { current = read(); apply() }
})
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function Themes() {
  const selection = useSyncExternalStore(subscribe, () => current)
  const [temporary, setTemporary] = useState(false)
  return <fieldset className="theme-picker">
    <legend className="font-display text-2xl">Themes</legend>
    <div className="mt-3 grid grid-cols-4 gap-2">
      {choices.map(choice => <label key={choice}>
        <input className="sr-only" type="radio" name="theme" checked={selection === choice}
          onChange={() => {
            current = choice
            apply()
            try { localStorage.setItem(key, choice); setTemporary(false) }
            catch { setTemporary(true) }
          }} />
        <span data-swatch={choice}>{choice}</span>
      </label>)}
    </div>
    {selection === 'System' && <p className="mt-2 text-sm text-muted">Follows your device. Dark mode uses Charcoal.</p>}
    {temporary && <p role="alert">This browser can only keep your choice until reload.</p>}
  </fieldset>
}
