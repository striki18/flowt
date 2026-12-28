import {Reader} from '../studio/reader'
import { createBrowserRouter, type RouteObject, Link, Navigate, RouterProvider } from 'react-router'
import Marketing from '../App'
import { StudioLayout } from '../studio/layout'
import { PracticePage } from '../studio/practice'
import { SettingsPage, ToolsPage, TrackPage } from '../studio/pages'
import { NotesPage } from '../studio/notes'

function Home() {
  return <>
    <main className="flex min-h-dvh flex-col bg-background md:hidden"><title>Flowt</title>
      <Link to="/studio/train" className="flex min-h-[50dvh] flex-1 flex-col items-center justify-center gap-3 bg-primary px-6 pt-[env(safe-area-inset-top)] text-center text-white">
        <span className="font-display text-5xl font-semibold tracking-tight">Flowt</span>
        <span className="text-sm opacity-90">Flow · Train · Track</span>
        <span className="mt-2 text-sm font-medium">Open practice →</span>
      </Link>
      <Link to="/studio/notes" className="flex min-h-[50dvh] flex-1 flex-col items-center justify-center gap-3 border-t border-border bg-card px-6 pb-[env(safe-area-inset-bottom)] text-center">
        <span className="font-display text-5xl font-semibold tracking-tight">Notes</span>
        <span className="text-sm text-muted">Capture · Connect · Recall</span>
        <span className="mt-2 text-sm font-medium text-primary">Open notes →</span>
      </Link>
    </main>
    <div className="hidden md:block"><Marketing /></div>
  </>
}

function NotFound() {
  return <main className="mx-auto max-w-5xl px-5 py-20"><p className="text-sm text-muted">404</p><h1 className="mt-2 font-display text-4xl font-semibold">Page not found</h1><Link className="mt-5 inline-flex min-h-11 items-center text-primary underline" to="/">Back to Flowt</Link></main>
}

function AccountPreview() {
  return <main className="mx-auto max-w-lg px-5 py-20"><h1 className="font-display text-4xl font-semibold">Flowt Studio</h1><p className="mt-4 text-muted">Open Studio directly to practise and view your cloud history.</p><Link to="/studio" className="mt-6 inline-flex min-h-11 items-center rounded-full bg-primary px-5 font-medium text-white">Open Studio</Link></main>
}

const routes: RouteObject[] = [
  { path: '/', Component: Home },
  { path: '/features', Component: Marketing },
  { path: '/studio', Component: StudioLayout, children: [
    { index: true, element: <Navigate replace to="train" /> },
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
