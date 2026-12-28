import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './app/App'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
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
function expireVoice() { void readSolo().catch(()=>console.warn('Solo cleanup unavailable')); void listVoice().catch(() => console.warn('Nexus audio cleanup unavailable')) }
expireVoice()
window.addEventListener('pageshow', expireVoice)
window.setInterval(expireVoice, 60_000)
