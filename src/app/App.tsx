import { createBrowserRouter, type RouteObject, Link, Navigate, RouterProvider } from 'react-router'
import Marketing from '../App'
import { StudioLayout } from '../studio/layout'
import { PracticePage } from '../studio/practice'
import { SettingsPage, ToolsPage, TrackPage } from '../studio/pages'
import { NotesPage } from '../studio/notes'

function Home() {
  return <><div className="flex min-h-dvh flex-col justify-center bg-background px-5 md:hidden"><title>Flowt</title><div className="mx-auto w-full max-w-sm"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">Flowt</p><h1 className="mt-3 font-display text-4xl font-semibold">What would you like to do?</h1><div className="mt-8 grid gap-3"><Link className="flex min-h-20 items-center justify-between rounded-2xl bg-primary px-5 text-lg font-semibold text-white" to="/studio/notes">Take notes <span aria-hidden="true">→</span></Link><Link className="flex min-h-20 items-center justify-between rounded-2xl border border-border bg-card px-5 text-lg font-semibold" to="/studio">Practice <span aria-hidden="true">→</span></Link></div></div></div><div className="hidden md:block"><Marketing /></div></>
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
    { path: 'tools', Component: ToolsPage },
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
