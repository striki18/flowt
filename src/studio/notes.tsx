import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router'
import { cloud, getGeminiKey } from './services'
import { Icon } from './layout'
import { deleteMemory, deleteRecord, exportNexus, loadNexus, makeMemory, mergeImport, migrateLegacy, normalizeUrl, openNexus, parseBookmarkHtml, parseImport, putRecord, related, reminderFromText, topicsFor, uid, type MemoryEdge, type MemoryItem, type NexusData, type NexusReminder } from './nexus-store'

type View = 'home' | 'notes' | 'links' | 'bookmarks' | 'graph' | 'reminders'
const empty: NexusData = { items: [], edges: [], reminders: [] }
const tabs: { id: View; label: string }[] = [{id:'home',label:'Home'},{id:'notes',label:'Notes'},{id:'links',label:'Links'},{id:'bookmarks',label:'Bookmarks'},{id:'graph',label:'Graph'},{id:'reminders',label:'Reminders'}]
const quiet = 'rounded-xl border border-border bg-card px-3 py-2 text-sm transition hover:bg-background disabled:opacity-40'
const action = 'rounded-xl bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-40'
function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
  const a = document.createElement('a'); a.href = url; a.download = name; a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function dateInputValue(date: number) {
  const d = new Date(date), local = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}
const displayDate = (t: number) => new Date(t).toLocaleDateString(undefined, {month:'short', day:'numeric'})
function titleFor(item: MemoryItem) { return item.title || item.body.slice(0, 72) || item.url || 'Untitled' }
export function NotesPage() {
  const [data, setData] = useState<NexusData>(empty)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [view, setView] = useState<View>('home')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [capture, setCapture] = useState('')
  const [linkInput, setLinkInput] = useState('')
  const [showLink, setShowLink] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [recording, setRecording] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [status, setStatus] = useState('')
  const [reminderText, setReminderText] = useState('')
  const [reminderWhen, setReminderWhen] = useState(() => dateInputValue(Date.now() + 3600000))
  const [edgeTarget, setEdgeTarget] = useState('')
  const [clock, setClock] = useState(Date.now())
  const db = useRef<IDBDatabase | null>(null)
  const rec = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const pendingAudio = useRef<Blob | null>(null)
  const latestData = useRef(data)
  const writeQueue = useRef(Promise.resolve())
  latestData.current = data

  function report(e: unknown) { setError(e instanceof Error ? e.message : 'Nexus could not save your changes.') }
  function enqueue(fn: () => Promise<unknown>) {
    writeQueue.current = writeQueue.current.catch(() => {}).then(async () => { await fn() }).catch(report)
  }
  async function refresh() { if(db.current) setData(await loadNexus(db.current)) }
  useEffect(() => {
    let cancelled = false
    openNexus().then(async connection => {
      if (cancelled) { connection.close(); return }
      db.current = connection
      await migrateLegacy(connection)
      if (!cancelled) { setData(await loadNexus(connection)); setReady(true) }
    }).catch(e => { if (!cancelled) { report(e); setReady(true) } })
    return () => { cancelled = true; db.current?.close(); db.current = null; if(rec.current?.state === 'recording') rec.current.stop(); stream.current?.getTracks().forEach(t=>t.stop()) }
  }, [])
  useEffect(() => { const timer = window.setInterval(() => setClock(Date.now()), 20000); return () => clearInterval(timer) }, [])
  useEffect(() => {
    if (!db.current) return
    const due = data.reminders.filter(r => !r.done && !r.notified && r.dueAt <= clock)
    if (!due.length) return
    for (const reminder of due) {
      const changed = { ...reminder, notified: true }
      setData(old => ({ ...old, reminders: old.reminders.map(r => r.id === reminder.id ? changed : r) }))
      enqueue(async () => { if (db.current) await putRecord(db.current, 'reminders', changed) })
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try { new Notification('Nexus reminder', { body: reminder.text }) } catch { /* In-app reminder remains visible */ }
      }
    }
  }, [clock, data.reminders])
  function saveItem(item: MemoryItem) {
    setData(old => ({ ...old, items: [item, ...old.items.filter(i => i.id !== item.id)].sort((a,b)=>b.updatedAt-a.updatedAt) }))
    enqueue(async () => { if (db.current) await putRecord(db.current, 'items', item) })
  }
  function editItem(item: MemoryItem, changes: Partial<MemoryItem>) {
    const next = { ...item, ...changes, updatedAt: Date.now() }
    next.topics = topicsFor(next)
    saveItem(next)
  }
  function addText(input: string) {
    const clean = input.trim()
    if (!clean) return
    const instruction = reminderFromText(clean)
    if (instruction) {
      const reminder: NexusReminder = { id: uid(), itemId: selected || undefined, text: instruction.text, dueAt: instruction.dueAt, done: false, notified: false }
      setData(old => ({ ...old, reminders: [...old.reminders, reminder].sort((a,b)=>a.dueAt-b.dueAt) }))
      enqueue(async () => { if (db.current) await putRecord(db.current, 'reminders', reminder) })
      setCapture(''); setStatus('Reminder scheduled on this device.'); setView('reminders')
      return
    }
    const url = normalizeUrl(clean)
    const item = url ? makeMemory('link', '', '', url) : makeMemory('note', clean)
    saveItem(item); setSelected(item.id); setView('home'); setCapture(''); setStatus('Saved on this device.')
  }
  function addLink() {
    const url = normalizeUrl(linkInput)
    if (!url) { setError('Enter a complete http:// or https:// link.'); return }
    const item = makeMemory('link', '', '', url)
    saveItem(item); setSelected(item.id); setLinkInput(''); setShowLink(false); setView('links'); setError('')
  }
  async function transcribe(audio: Blob) {
    setTranscribing(true); setStatus('Transcribing…')
    try {
      const result = await cloud.transcribeNote(audio)
      const text = result.text.trim()
      if (!text) throw new Error('No words were detected.')
      const item = makeMemory('note', text)
      saveItem(item); setSelected(item.id); setView('notes')
      pendingAudio.current = null
      setStatus('Voice note saved.')
    } catch(e) { setStatus((e instanceof Error ? e.message : 'Transcription failed.') + ' You can retry while this page stays open.') }
    finally { setTranscribing(false) }
  }
  async function startRecording() {
    if (recording || transcribing) return
    try {
      if (!getGeminiKey()) throw new Error('Add your Gemini key in Flowt Settings to use voice notes.')
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('Microphone is unavailable in this browser.')
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mime = ['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(m => MediaRecorder.isTypeSupported(m))
      const recorder = new MediaRecorder(mic, mime ? { mimeType: mime } : undefined)
      const parts: Blob[] = []
      recorder.ondataavailable = e => { if(e.data.size) parts.push(e.data) }
      recorder.onstop = () => {
        mic.getTracks().forEach(t=>t.stop()); rec.current = null; stream.current = null; setRecording(false)
        const audio = new Blob(parts, { type: recorder.mimeType })
        if (!audio.size) return
        if (audio.size > 8_000_000) { setStatus('Recording is too long. Please make a shorter note.'); return }
        pendingAudio.current = audio
        void transcribe(audio)
      }
      recorder.onerror = () => setStatus('Recording failed.')
      recorder.start(1000); rec.current = recorder; stream.current = mic; setRecording(true); setStatus('Listening…')
    } catch(e) { setStatus(e instanceof Error ? e.message : 'Unable to record.') }
  }
  function addReminder() {
    const dueAt = new Date(reminderWhen).getTime()
    if (!reminderText.trim() || !Number.isFinite(dueAt) || dueAt <= Date.now()) { setError('Enter a reminder and a future date.'); return }
    const reminder: NexusReminder = { id: uid(), itemId: selected || undefined, text: reminderText.trim(), dueAt, done: false, notified: false }
    setData(old => ({ ...old, reminders: [...old.reminders, reminder].sort((a,b)=>a.dueAt-b.dueAt) }))
    enqueue(async () => { if (db.current) await putRecord(db.current, 'reminders', reminder) })
    setReminderText(''); setError(''); setView('reminders')
  }
  function toggleReminder(item: NexusReminder) {
    const next = { ...item, done: !item.done }
    setData(old => ({ ...old, reminders: old.reminders.map(r=>r.id===item.id?next:r) }))
    enqueue(async () => { if (db.current) await putRecord(db.current, 'reminders', next) })
  }
  function removeItem(item: MemoryItem) {
    if (!window.confirm('Delete this memory and its connected reminders?')) return
    const snapshot = latestData.current
    setData(old => ({ items: old.items.filter(i=>i.id!==item.id), edges: old.edges.filter(e=>e.a!==item.id&&e.b!==item.id), reminders: old.reminders.filter(r=>r.itemId!==item.id) }))
    setSelected(null)
    enqueue(async () => { if (db.current) await deleteMemory(db.current, item.id, snapshot) })
  }
  function addEdge(a: string, b: string) {
    if (a===b || data.edges.some(e => [e.a,e.b].includes(a) && [e.a,e.b].includes(b))) return
    const edge: MemoryEdge = { id: uid(), a, b, manual: true }
    setData(old=>({ ...old, edges:[...old.edges,edge] }))
    enqueue(async()=>{if(db.current)await putRecord(db.current,'edges',edge)})
    setEdgeTarget('')
  }
  function removeEdge(edge: MemoryEdge) {
    setData(old=>({ ...old, edges:old.edges.filter(e=>e.id!==edge.id) }))
    enqueue(async()=>{if(db.current)await deleteRecord(db.current,'edges',edge.id)})
  }
  async function importFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value=''
    if (!file) return
    if(file.size>8_000_000){setError('Import files must be smaller than 8 MB.');return}
    try {
      const source = await file.text()
      if(file.name.toLowerCase().endsWith('.html')||file.name.toLowerCase().endsWith('.htm')) {
        const entries = parseBookmarkHtml(source)
        if (!db.current) throw new Error('Storage is unavailable')
        for (const entry of entries) await putRecord(db.current,'items',entry)
        setStatus(entries.length+' bookmarks imported.')
      } else {
        if (!db.current) throw new Error('Storage is unavailable')
        await mergeImport(db.current,parseImport(source))
        setStatus('Backup imported. Existing items with the same IDs were updated.')
      }
      await refresh()
      setImportOpen(false); setError('')
    } catch(e) { report(e) }
  }
  const active = data.items.find(i=>i.id===selected)
  const visible = useMemo(() => data.items.filter(item => {
    if(view==='notes'&&item.kind!=='note')return false
    if(view==='links'&&item.kind!=='link')return false
    if(view==='bookmarks'&&item.kind!=='bookmark')return false
    if(!search.trim())return true
    const q = search.toLowerCase().trim()
    return [item.title,item.body,item.url||'',...item.topics].join(' ').toLowerCase().includes(q)
  }),[data.items,view,search])
  const connections = active ? [...data.edges.filter(e=>e.a===active.id||e.b===active.id).map(e=>({item:data.items.find(i=>i.id===(e.a===active.id?e.b:e.a)),edge:e})), ...related(active,data.items).filter(p=>!data.edges.some(e=>[e.a,e.b].includes(active.id)&&[e.a,e.b].includes(p.item.id))).map(p=>({item:p.item,edge:null}))].filter(p=>p.item) : []
  const upcoming = data.reminders.filter(r=>!r.done).sort((a,b)=>a.dueAt-b.dueAt)
  const graphNodes = data.items.slice(0, 18)
  const graphLines = graphNodes.flatMap((item,i) => {
    const explicit = data.edges.filter(e=>e.a===item.id||e.b===item.id).map(e=>graphNodes.findIndex(n=>n.id===(e.a===item.id?e.b:e.a)))
    const inferred = related(item,graphNodes,2).map(e=>graphNodes.findIndex(n=>n.id===e.item.id))
    return [...new Set([...explicit,...inferred])].filter(j=>j>i).map(j=>[i,j])
  })
  return <div className="mx-auto max-w-4xl space-y-5 pb-12">
    <title>Nexus — Flowt</title>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs tracking-widest text-muted">FLOWT / MEMORY</p><h1 className="mt-1 font-display text-4xl font-medium tracking-tight">Nexus</h1><p className="mt-1 text-sm text-muted">Keep anything. Find it when you need it.</p></div>
      <div className="flex items-center gap-2"><button className={quiet} onClick={()=>setImportOpen(v=>!v)}>Import / export</button><Link to="/studio/train" className="text-sm text-muted underline-offset-4 hover:underline">Practice ↗</Link></div>
    </div>
    <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <form onSubmit={e=>{e.preventDefault();addText(capture)}} className="space-y-3">
        <label className="sr-only" htmlFor="nexus-capture">Capture a memory</label>
        <textarea id="nexus-capture" value={capture} onChange={e=>setCapture(e.target.value)} placeholder="What would you like to remember?" rows={3} className="w-full resize-y bg-transparent text-base leading-relaxed outline-none placeholder:text-muted/70" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2"><button type="button" onClick={recording?()=>rec.current?.stop():()=>void startRecording()} disabled={transcribing} className={quiet}><Icon name="mic" /> <span className="ml-1">{recording?'Stop recording':transcribing?'Transcribing…':'Speak'}</span></button><button type="button" onClick={()=>setShowLink(v=>!v)} className={quiet}>+ Link</button></div>
          <button type="submit" disabled={!capture.trim() || !db.current} className={action}>Save memory</button>
        </div>
      </form>
      {showLink&&<form onSubmit={e=>{e.preventDefault();addLink()}} className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4"><input aria-label="Link URL" type="url" value={linkInput} onChange={e=>setLinkInput(e.target.value)} placeholder="https://example.com" className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm"/><button type="submit" className={quiet}>Save link</button></form>}
      {pendingAudio.current&&!transcribing&&<button className="mt-3 text-sm underline" onClick={()=>{if(pendingAudio.current)void transcribe(pendingAudio.current)}}>Retry voice transcription</button>}
      {status&&<p role="status" className="mt-3 text-xs text-muted">{status}</p>}
    </div>
    <nav aria-label="Nexus sections" className="flex flex-wrap gap-1 border-b border-border pb-2">
      {tabs.map(tab=><button key={tab.id} type="button" onClick={()=>{setView(tab.id);setSelected(null)}} className={`rounded-full px-3 py-2 text-sm ${view===tab.id?'bg-foreground text-background':'text-muted hover:bg-card'}`}>{tab.label}</button>)}
    </nav>
    {error&&<div role="alert" className="rounded-xl border border-red-300 px-3 py-3 text-sm">{error} <button onClick={()=>setError('')} className="ml-2 underline">Dismiss</button></div>}
    {!ready&&<p className="text-sm text-muted">Opening your memory library…</p>}
    {importOpen&&<section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <h2 className="font-medium">Your data belongs to you</h2>
      <p className="text-sm text-muted">Everything is stored locally on this device. Export a backup before clearing browser data. Import .json Nexus backups or browser-exported .html bookmarks.</p>
      <div className="flex flex-wrap items-center gap-3"><button className={quiet} onClick={()=>download('nexus-backup-'+new Date().toISOString().slice(0,10)+'.json',exportNexus(data))}>Download backup</button><label className={quiet}>Import file <input aria-label="Import bookmarks or Nexus backup" type="file" accept=".html,.htm,.json" className="sr-only" onChange={e=>void importFile(e)}/></label></div>
    </section>}
    {view==='reminders'?<section className="space-y-4">
      <h2 className="font-display text-2xl">Reminders</h2>
      <form onSubmit={e=>{e.preventDefault();addReminder()}} className="flex flex-wrap gap-2 rounded-2xl border border-border bg-card p-4"><input value={reminderText} onChange={e=>setReminderText(e.target.value)} placeholder="What should I remind you?" aria-label="Reminder" className="min-w-40 flex-1 rounded-xl border border-border px-3 py-2 text-sm"/><input type="datetime-local" aria-label="Reminder date and time" value={reminderWhen} onChange={e=>setReminderWhen(e.target.value)} className="rounded-xl border border-border bg-card px-3 py-2 text-sm"/><button className={action} type="submit">Add</button></form>
      {typeof Notification!=='undefined'&&Notification.permission==='default'&&<button className="text-sm text-muted underline" onClick={()=>void Notification.requestPermission()}>Allow notifications while Nexus is open</button>}
      <p className="text-xs text-muted">Reminders appear here even offline. Browser notifications require Nexus to be open; exact background alarms need a native app.</p>
      {data.reminders.length===0?<p className="py-10 text-center text-muted">Nothing to remember right now.</p>:data.reminders.map(r=><div key={r.id} className="flex items-start gap-3 border-b border-border py-3"><input type="checkbox" checked={r.done} aria-label={'Complete '+r.text} onChange={()=>toggleReminder(r)} className="mt-1 size-4"/><div className="min-w-0 flex-1"><p className={r.done?'text-muted line-through':'text-sm'}>{r.text}</p><p className="text-xs text-muted">{new Date(r.dueAt).toLocaleString()}{!r.done&&r.dueAt<=clock?' · Due now':''}</p>{r.itemId&&<button className="text-xs underline" onClick={()=>{setSelected(r.itemId||null);setView('home')}}>Open linked memory</button>}</div><button className="text-xs text-muted underline" onClick={()=>{setData(old=>({...old,reminders:old.reminders.filter(x=>x.id!==r.id)}));enqueue(async()=>{if(db.current)await deleteRecord(db.current,'reminders',r.id)})}}>Delete</button></div>)}
    </section>:view==='graph'?<section className="space-y-4">
      <h2 className="font-display text-2xl">Connections</h2>
      <p className="text-sm text-muted">Memories that share important words are connected automatically. You can also connect them yourself.</p>
      {graphNodes.length===0?<p className="py-10 text-center text-muted">Your graph grows as you save memories.</p>:<div className="relative h-80 overflow-hidden rounded-2xl border border-border bg-card sm:h-96">
        <svg viewBox="0 0 400 300" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden="true">{graphLines.map(([i,j])=><line key={i+'-'+j} x1={200+132*Math.cos(i*2.399)} y1={150+104*Math.sin(i*2.399)} x2={200+132*Math.cos(j*2.399)} y2={150+104*Math.sin(j*2.399)} stroke="currentColor" strokeOpacity=".22"/>)}</svg>
        {graphNodes.map((item,i)=><button key={item.id} title={titleFor(item)} onClick={()=>{setSelected(item.id);setView('home')}} style={{left:`${(200+132*Math.cos(i*2.399))/4}%`,top:`${(150+104*Math.sin(i*2.399))/3}%`}} className="absolute max-w-28 -translate-x-1/2 -translate-y-1/2 truncate rounded-full border border-border bg-background px-2.5 py-1.5 text-xs shadow-sm hover:border-primary">{titleFor(item)}</button>)}
      </div>}
      {data.items.length>18&&<p className="text-xs text-muted">Showing 18 recently saved memories. Search opens everything in your library.</p>}
    </section>:<div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="min-w-0">
        <label htmlFor="nexus-search" className="sr-only">Search memories</label>
        <input id="nexus-search" type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search your memory…" className="mb-3 w-full rounded-xl border border-border bg-card px-4 py-3 text-sm outline-none focus:border-primary"/>
        {view==='home'&&upcoming.length>0&&<button className="mb-3 w-full rounded-xl bg-accent px-3 py-2 text-left text-sm" onClick={()=>setView('reminders')}>◷ {upcoming.length} upcoming reminder{upcoming.length===1?'':'s'} · {upcoming[0].text}</button>}
        {visible.length===0?<div className="py-16 text-center text-sm text-muted">Nothing here yet. Save a thought to begin.</div>:<div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {visible.map(item=><button type="button" onClick={()=>setSelected(item.id)} key={item.id} className={`w-full px-4 py-3 text-left hover:bg-background ${selected===item.id?'bg-accent':''}`}>
            <div className="flex items-center justify-between gap-2"><span className="min-w-0 truncate font-medium">{titleFor(item)}</span><span className="shrink-0 text-xs text-muted">{displayDate(item.updatedAt)}</span></div>
            <p className="mt-1 truncate text-sm text-muted">{item.body||item.url||'Saved memory'}</p>
            <p className="mt-1 text-xs capitalize text-muted">{item.kind}</p>
          </button>)}
        </div>}
      </section>
      <section className="min-w-0">
        {active?<div className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2"><span className="text-xs capitalize tracking-wide text-muted">{active.kind} · Saved locally</span><button className="text-xs text-muted underline" onClick={()=>removeItem(active)}>Delete</button></div>
          <input aria-label="Memory title" value={active.title} onChange={e=>editItem(active,{title:e.target.value})} className="w-full bg-transparent font-display text-2xl outline-none" placeholder="Untitled"/>
          {active.url&&<a href={active.url} target="_blank" rel="noopener noreferrer" className="block break-all text-sm text-primary underline">{active.url}</a>}
          <textarea aria-label="Memory body" rows={8} value={active.body} onChange={e=>editItem(active,{body:e.target.value})} placeholder="Add a thought…" className="w-full resize-y bg-transparent text-sm leading-7 outline-none"/>
          <div className="border-t border-border pt-3"><p className="mb-2 text-xs font-medium text-muted">Related memories</p>
            {connections.length===0?<p className="text-xs text-muted">Connections will appear as your library grows.</p>:<div className="space-y-2">{connections.map(p=><div key={p.item?.id} className="flex items-center justify-between gap-2"><button className="min-w-0 truncate text-left text-sm underline-offset-2 hover:underline" onClick={()=>setSelected(p.item?.id||null)}>{p.item?.title}</button>{p.edge?.manual&&<button className="shrink-0 text-xs text-muted underline" onClick={()=>removeEdge(p.edge!)}>Unlink</button>}</div>)}</div>}
            {data.items.length>1&&<form onSubmit={e=>{e.preventDefault();if(edgeTarget)addEdge(active.id,edgeTarget)}} className="mt-3 flex gap-2"><select aria-label="Connect another memory" value={edgeTarget} onChange={e=>setEdgeTarget(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-border bg-card p-2 text-xs"><option value="">Connect another memory…</option>{data.items.filter(i=>i.id!==active.id).map(i=><option key={i.id} value={i.id}>{titleFor(i)}</option>)}</select><button className={quiet} disabled={!edgeTarget}>Connect</button></form>}
          </div>
          <div className="border-t border-border pt-3"><p className="mb-2 text-xs font-medium text-muted">Remind me</p><button className={quiet} onClick={()=>{setReminderText('Review '+titleFor(active));setView('reminders')}}>+ Reminder</button></div>
        </div>:<div className="hidden min-h-64 items-center justify-center rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted lg:flex">Choose a memory to view or edit it.</div>}
      </section>
    </div>}
    <p className="pt-4 text-center text-xs text-muted">Private by default · Stored on this device · No account needed</p>
  </div>
}
