import {useState} from 'react'
import {flowPath} from '../studio/flow-tabs'
import {Welcome,firstVisit} from '../studio/learning'
import {Reader} from '../studio/reader'
import { createBrowserRouter, type RouteObject, Link, Navigate, RouterProvider } from 'react-router'
import Marketing from '../App'
import { StudioLayout, Icon } from '../studio/layout'
import { PracticePage } from '../studio/practice'
import { SettingsPage, ToolsPage, TrackPage } from '../studio/pages'
import { NotesPage } from '../studio/notes'

function Entry(){
  if(firstVisit())try{localStorage.setItem('flowt.intro.pending','1')}catch{}
  return <Navigate replace to={'/studio/notes'+window.location.search+window.location.hash}/>
}
function Intro() {
  const [intro,show]=useState(firstVisit)
  if(intro)return <Welcome done={()=>show(false)}/>
  return <Navigate replace to={flowPath()}/>
}
function Home(){
  return <>
    <main className="mobile-launcher"><title>Flowt</title>
      <header className="flex items-center justify-between"><h1 className="font-display text-4xl font-semibold">Flowt</h1>
        <Link className="grid size-11 place-items-center" aria-label="Settings" to="/studio/settings"><Icon name="settings" size={23}/></Link>
      </header>
      {([['speak','Flow','Speaking & communication','audio'],['read','Read','Books & audio','book'],['notes','Notes','Ideas, tasks, reminders, thoughts','note']] as const).map(([path,label,hint,icon])=>
        <Link key={path} to={path==='speak'?'/speak':'/studio/'+path}><Icon name={icon} size={29}/><span className="launch-label flex-1"><strong className="block font-display text-2xl">{label}</strong><span className={path==="notes"?"text-[13px] tracking-tight":"text-sm"}>{hint}</span></span><Icon name="arrow" size={17}/></Link>)}
      <Link className="home-about" to="/features">About Flowt</Link>
    </main>
  </>
}

function NotFound() {
  return <main className="mx-auto max-w-5xl px-5 py-20"><p className="text-sm text-muted">404</p><h1 className="mt-2 font-display text-4xl font-semibold">Page not found</h1><Link className="mt-5 inline-flex min-h-11 items-center text-primary underline" to="/">Back to Flowt</Link></main>
}

function AccountPreview() {
  return <main className="mx-auto max-w-lg px-5 py-20"><h1 className="font-display text-4xl font-semibold">Flowt Studio</h1><p className="mt-4 text-muted">Open Studio directly to practise and view your cloud history.</p><Link to="/studio" className="mt-6 inline-flex min-h-11 items-center rounded-full bg-primary px-5 font-medium text-white">Open Studio</Link></main>
}

const routes: RouteObject[] = [
  { path: '/', Component: Entry },
  { path: '/home', Component: Home },
  { path: '/speak', Component: Intro },
  { path: '/features', Component: Marketing },
  { path: '/studio', Component: StudioLayout, children: [
    { index: true, element: <Navigate replace to="notes" /> },
    { path: 'train', element: <PracticePage key="train" track="train" /> },
    { path: 'notes', Component: NotesPage },
    { path: 'flow', element: <PracticePage key="flow" track="flow" /> },
    { path: 'read', Component: Reader },
    { path: 'tools', element: <Navigate replace to="/studio/settings/tools" /> },
    { path: 'settings/tools', Component: ToolsPage },
    { path: 'track', Component: TrackPage },
    { path: 'settings', Component: SettingsPage },
  ] },
  ...['login', 'register', 'forgot-password', 'reset-password', 'mfa'].map(path => ({ path, Component: AccountPreview })),
  { path: '*', Component: NotFound },
]
// Cloudflare Pages serves index.html for unmatched routes, supporting direct links.
const router = createBrowserRouter(routes)

export default function App() {
  return <RouterProvider router={router} />
}
