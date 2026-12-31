import {Capacitor} from "@capacitor/core";
import {showTour,Tour} from '../studio/tour'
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
  if(!Capacitor.isNativePlatform()&&!matchMedia("(display-mode: standalone)").matches)return <Marketing/>
  if(showTour())return <Tour/>
  return <Navigate replace to={'/studio/notes'+window.location.search+window.location.hash}/>
}
function Intro() {
  const [intro,show]=useState(firstVisit)
  if(intro)return <Welcome done={()=>show(false)}/>
  return <Navigate replace to={flowPath()}/>
}
function NotFound() {
  return <main className="mx-auto max-w-5xl px-5 py-20"><p className="text-sm text-muted">404</p><h1 className="mt-2 font-display text-4xl font-semibold">Page not found</h1><Link className="mt-5 inline-flex min-h-11 items-center text-primary underline" to="/">Back to Flowt</Link></main>
}

function AccountPreview() {
  return <main className="mx-auto max-w-lg px-5 py-20"><h1 className="font-display text-4xl font-semibold">Flowt Studio</h1><p className="mt-4 text-muted">Open Studio directly to practise and view your cloud history.</p><Link to="/studio" className="mt-6 inline-flex min-h-11 items-center rounded-full bg-primary px-5 font-medium text-white">Open Studio</Link></main>
}

const routes: RouteObject[] = [
  { path: '/', Component: Entry },
  { path: '/home', Component: Tour },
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
