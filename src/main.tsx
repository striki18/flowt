import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './app/App'
import './index.css'
import './studio/experience.css'

const Checks=React.lazy(()=>import('./studio/live-check').then(m=>({default:m.Checks})))
function Startup() {
  React.useLayoutEffect(() => {
    document.getElementById('boot')?.remove()
    try { sessionStorage.removeItem('flowt.boot.retry') } catch {}
  }, [])
  if(location.pathname==='/studio/live-check')return <React.Suspense><Checks/></React.Suspense>
  return <App />
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Startup />
  </React.StrictMode>,
)

// Production only: never cache Vite's development modules.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(error => console.warn('Offline setup failed', error))
  })
}

// Expire recordings even if the user opens only Practice.
import { listVoice } from './studio/nexus-voice'
import {readSolo} from './studio/practice-local'
import {readPending} from './studio/practice-drafts'
function expireVoice() {
  void Promise.all([readSolo(), listVoice(), readPending('flow'), readPending('train')])
    .catch(()=>console.warn('Local audio cleanup incomplete. Will retry.'))
}
expireVoice()
window.addEventListener('pageshow', expireVoice)
window.setInterval(expireVoice, 60_000)
