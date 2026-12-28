import {MemoryMap} from './memory-map'
import {Study} from './study'
import {extractReading} from './reading'
import { DriveBackup } from './nexus-drive'
import { calendarFile, reminderTime } from './nexus-reminders'
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { Link, useBlocker } from 'react-router'
import { cloud, getGeminiKey } from './services'
import { Icon } from './layout'
import { conceptLinks, duplicateOf, indexMemories } from './nexus-search'
import { fetchPageSnapshot } from './nexus-link-extraction'
import { insertTranscript, deleteMemory, deleteRecord, exportNexus, legacyNotesKey, loadNexus, makeMemory, mergeImport, migrateLegacy, normalizeUrl, openNexus, parseBookmarkHtml, parseImport, parseLegacyNotes, putRecord, related, topicsFor, updateMemory, type MemoryEdge, type MemoryItem, type NexusData } from './nexus-store'

import { listVoice, markTranscribed, VOICE_TTL, storePendingVoice, clearPendingVoice, type PendingVoice } from './nexus-voice'

type View = 'home' | 'notes' | 'links' | 'bookmarks' | 'graph'
const empty: NexusData = { items: [], edges: [] }
const tabs: { id: View; label: string }[] = [{id:'home',label:'Home'},{id:'notes',label:'Notes'},{id:'links',label:'Links'},{id:'bookmarks',label:'Bookmarks'},{id:'graph',label:'Graph'}]
const quiet = 'rounded-xl border border-border bg-card px-3 py-2 text-sm transition hover:bg-background disabled:opacity-40'
const action = 'rounded-xl bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-40'
function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: name.endsWith('.ics')?'text/calendar;charset=utf-8':'application/json' }))
  const a = document.createElement('a'); a.href = url; a.download = name; a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
const displayDate = (t: number) => new Date(t).toLocaleDateString(undefined, {month:'short', day:'numeric'})
function titleFor(item: MemoryItem) { return item.title || item.body.slice(0, 72) || item.url || 'Untitled' }
export function NotesPage() {
  const [data, setData] = useState<NexusData>(empty)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [view, setView] = useState<View>('home')
  const [expand,setExpand]=useState(true)
  const [zoom,setZoom] = useState(1)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [capture, setCapture] = useState(()=>{
    try {return localStorage.getItem('nexus.capture.draft')||''} catch {return ''}
  })
  function changeCapture(value:string) {
    setCapture(value)
    try {localStorage.setItem('nexus.capture.draft',value)}
    catch {setError('Draft storage unavailable. Save this memory before leaving.')}
  }
  const [clock,setClock]=useState(Date.now)
  const [when,setWhen]=useState('')
  const [alerts,setAlerts]=useState(()=>{try{return localStorage.getItem('nexus.notify')==='on'}catch{return false}})
  const due=data.items.filter(item=>item.remindAt && item.remindAt<=clock)
  useEffect(()=>{
    const tick=()=>setClock(Date.now())
    const timer=setInterval(tick,15000)
    window.addEventListener('focus',tick)
    return ()=>{clearInterval(timer);window.removeEventListener('focus',tick)}
  },[])
  useEffect(()=>{
    if(!alerts||!due.length||!('Notification' in window)||Notification.permission!=='granted')return
    for(const item of due){
      const key='nexus.notified.'+item.id
      if(localStorage.getItem(key)===String(item.remindAt))continue
      navigator.serviceWorker?.getRegistration().then(async worker=>{
        if(!worker)return
        await worker.showNotification('Nexus reminder',{body:'A saved memory is due for review.',tag:key})
        localStorage.setItem(key,String(item.remindAt))
      }).catch(()=>setError('Browser notifications unavailable. Reminders still appear here.'))
    }
  },[clock,data,alerts])
  function schedule(item:MemoryItem,remindAt?:number) {
    void runAction(async()=>{
      const saved=await updateMemory(connection(),item.id,current=>({...current,remindAt,updatedAt:Date.now()}))
      if(saved)showSavedItem(saved)
      setWhen('')
      setClock(Date.now())
    })
  }
  const [linkInput, setLinkInput] = useState('')
  const [showLink, setShowLink] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [recording, setRecording] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [voiceDraft, setVoiceDraft] = useState<MemoryItem | null>(null)
  const [status, setStatus] = useState('')
  const [pageStatus, setPageStatus] = useState<{ id: string; text: string; pending: boolean }>()
  const pageRequest = useRef<AbortController | null>(null)
  const [edgeTarget, setEdgeTarget] = useState('')
  const db = useRef<IDBDatabase | null>(null)
  const rec = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const [audioRows, setAudioRows] = useState<PendingVoice[]>([])
  async function refreshAudio() {
    const saved = await listVoice()
    setAudioRows(old => [...old.filter(r=>r.temporary && r.createdAt+VOICE_TTL>Date.now() && !saved.some(x=>x.id===r.id)), ...saved])
  }
  useEffect(() => {
    const refresh = () => void refreshAudio().catch(report)
    const timer = window.setInterval(refresh, 60000)
    window.addEventListener('focus',refresh)
    return () => { clearInterval(timer); window.removeEventListener('focus',refresh) }
  }, [])
  const [writable, setWritable] = useState(false)
  const [busy, setBusy] = useState(false)
  const [drafts, setDrafts] = useState(() => new Map<string, MemoryItem>())
  const writeQueue = useRef(Promise.resolve())
  const operation = useRef(false)
  const unsaved = !!(audioRows.some(r=>r.temporary) || capture.trim() || linkInput.trim() || drafts.size || busy || recording || transcribing || voiceDraft)
  const blocker = useBlocker(unsaved)

  useEffect(() => {
    if (blocker.state !== 'blocked') return
    if (window.confirm('Leave Nexus with unsaved changes?')) blocker.proceed()
    else blocker.reset()
  }, [blocker])

  useEffect(() => {
    if (!unsaved) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])

  function report(e: unknown) {
    setError(e instanceof Error ? e.message : 'Nexus could not save your changes.')
  }
  function connection() {
    if (!db.current || !writable) throw new Error('Nexus storage is unavailable.')
    return db.current
  }
  function enqueue(fn: () => Promise<void>) {
    const result = writeQueue.current.then(fn)
    writeQueue.current = result.catch(() => {})
    return result
  }
  async function runAction(fn: () => Promise<void>) {
    if (operation.current) return
    operation.current = true
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await enqueue(fn)
    } catch (e) {
      report(e)
    } finally {
      operation.current = false
      setBusy(false)
    }
  }
  useEffect(() => {
    let cancelled = false
    let opened: IDBDatabase | undefined
    async function initialize() {
      try {
        opened = await openNexus()
        if (cancelled) { opened.close(); return }
        db.current = opened
        try {
          await migrateLegacy(opened)
        } catch {
          if (!cancelled) setError('Could not migrate the original Notes. Download a copy under Import / export before reloading Nexus.')
        }
        const saved = await loadNexus(opened)
        try {
          await refreshAudio()
        } catch { if (!cancelled) setError('Could not recover pending voice audio.') }
        if (!cancelled) void navigator.storage?.persist?.().catch(() => {})
        if (!cancelled) { setData(saved); setWritable(true) }
      } catch (e) {
        if (!cancelled) { setWritable(false); report(e) }
      } finally {
        if (!cancelled) setReady(true)
      }
    }
    void initialize()
    return () => {
      cancelled = true
      pageRequest.current?.abort()
      opened?.close()
      db.current = null
      if(rec.current?.state === 'recording') { rec.current.stop() }
      stream.current?.getTracks().forEach(t=>t.stop())
    }
  }, [])
  function showSavedItem(item: MemoryItem) {
    setData(old => ({ ...old, items: [item, ...old.items.filter(i => i.id !== item.id)].sort((a,b)=>b.updatedAt-a.updatedAt) }))
  }
  async function saveItem(item: MemoryItem) {
    await putRecord(connection(), 'items', item)
    showSavedItem(item)
  }
  function saveDraft(item: MemoryItem) {
    void enqueue(async () => {
      const { title, body, updatedAt, topics } = item
      const saved = await updateMemory(connection(), item.id, current => ({ ...current, title, body, updatedAt, topics }))
      if (!saved) throw new Error('This memory was removed before the changes could be saved.')
      showSavedItem(saved)
      setDrafts(old => {
        if (old.get(item.id) !== item) return old
        const next = new Map(old)
        next.delete(item.id)
        return next
      })
    }).catch(report)
  }
  function editItem(item: MemoryItem, changes: Partial<MemoryItem>) {
    const next = { ...item, ...changes, updatedAt: Date.now() }
    next.topics = topicsFor(next)
    setDrafts(old => new Map(old).set(item.id, next))
    saveDraft(next)
  }
  function addText(input: string) {
    const clean = input.trim()
    if (!clean) return
    void runAction(async () => {
      const url = normalizeUrl(clean)
      const item = url ? makeMemory('link', '', '', url) : makeMemory('note', clean)
      if(!url && /^(remind me|review)\b/i.test(clean))item.remindAt=reminderTime(clean)
      await saveItem(item)
      setSelected(item.id); setView('home')
      try {if(localStorage.getItem('nexus.capture.draft')===input)localStorage.removeItem('nexus.capture.draft')}catch{setError('Saved, but could not clear the temporary draft.')}
      setCapture(current => current === input ? '' : current)
      setStatus(item.remindAt?'Reminder set for '+new Date(item.remindAt).toLocaleString():'Saved on this device.')
    })
  }
  function addLink() {
    const url = normalizeUrl(linkInput)
    if (!url) { setError('Enter a complete http:// or https:// link.'); return }
    void runAction(async () => {
      const item = makeMemory('link', '', '', url)
      await saveItem(item)
      setSelected(item.id); setLinkInput(''); setShowLink(false); setView('links')
      setStatus('Link saved.')
    })
  }
  async function savePageText(item: MemoryItem) {
    const url = item.url
    if (!url || pageRequest.current) return
    const controller = new AbortController()
    pageRequest.current = controller
    setPageStatus({ id: item.id, text: 'Reading page…', pending: true })
    let text = 'Page text saved on this device.'
    try {
      const snapshot = await fetchPageSnapshot(url, controller.signal)
      await enqueue(async () => {
        if (controller.signal.aborted) return
        let keptPreviousCopy = false
        const saved = await updateMemory(connection(), item.id, current => {
          if (current.url !== url || current.kind === 'note' || controller.signal.aborted) return
          if (!snapshot.articleText && current.pageSnapshot?.articleText) {
            keptPreviousCopy = true
            return
          }
          return { ...current, pageSnapshot: snapshot }
        })
        if (saved) {
          showSavedItem(saved)
          if (!snapshot.articleText) text = 'Page details saved. No readable article text was found.'
        } else {
          text = keptPreviousCopy
            ? 'No readable article text was found. Your previous copy is still saved.'
            : 'The saved link changed before page text could be added.'
        }
      })
    } catch (error) {
      text = error instanceof Error ? error.message : 'Nexus could not save this page.'
    } finally {
      pageRequest.current = null
      if (!controller.signal.aborted) setPageStatus({ id: item.id, text, pending: false })
    }
  }
  async function transcribe(pending: PendingVoice) {
    setTranscribing(true); setStatus('Transcribing…')
    try {
      if (!(await listVoice()).some(r=>r.id===pending.id && !r.transcribed)) {
        await refreshAudio()
        setStatus('Recording expired or already processed.')
        return
      }
      const result = await cloud.transcribeNote(pending.audio)
      const text = result.text.trim()
      if (!text) throw new Error('No words were detected.')
      const item = { ...makeMemory('note', text), id: pending.id }
      setVoiceDraft(item)
      setStatus('')
      await saveVoiceDraft(item)
    } catch(e) { setStatus((e instanceof Error ? e.message : 'Transcription failed.') + ' Your recording remains on this device. Retry when online.') }
    finally { setTranscribing(false) }
  }
  function saveVoiceDraft(item: MemoryItem) {
    return runAction(async () => {
      showSavedItem(await insertTranscript(connection(), item))
      await markTranscribed(item.id)
      await refreshAudio()
      setVoiceDraft(null); setSelected(item.id); setView('notes')
      setStatus('Voice note saved.')
    })
  }
  async function startRecording() {
    if (recording || transcribing || rec.current) return
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('Microphone is unavailable in this browser.')
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.current = mic
      const mime = ['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(m => MediaRecorder.isTypeSupported(m))
      const recorder = new MediaRecorder(mic, mime ? { mimeType: mime } : undefined)
      const parts: Blob[] = []
      recorder.ondataavailable = e => { if(e.data.size) parts.push(e.data) }
      recorder.onstop = async () => {
        mic.getTracks().forEach(t=>t.stop()); rec.current = null; stream.current = null; setRecording(false)
        const audio = new Blob(parts, { type: recorder.mimeType })
        if (!audio.size) return
        const pending = { id: crypto.randomUUID(), audio, createdAt: Date.now() }
        try { await storePendingVoice(pending) }
        catch {
          setAudioRows(old=>[{...pending,temporary:true},...old])
          setError('Recording storage failed. Download the temporary audio before leaving.')
          return
        }
        await refreshAudio().catch(report)
        if (audio.size > 8_000_000) { setStatus('Saved locally. This recording exceeds the 8 MB transcription limit.'); return }
        if (!db.current) return
        if (navigator.onLine && getGeminiKey()) void transcribe(pending)
        else setStatus('Recording saved locally. Transcribe when online with your API key.')
      }
      recorder.onerror = () => setStatus('Recording failed.')
      recorder.start(1000); rec.current = recorder; stream.current = mic; setRecording(true); setStatus('Listening…')
    } catch(e) { stream.current?.getTracks().forEach(t=>t.stop()); setStatus(e instanceof Error ? e.message : 'Unable to record.') }
  }
  function removeItem(item: MemoryItem) {
    if (!window.confirm('Delete this memory and its connections?')) return
    void runAction(async () => {
      await deleteMemory(connection(), item.id)
      setData(old => ({ items: old.items.filter(i=>i.id!==item.id), edges: old.edges.filter(e=>e.a!==item.id&&e.b!==item.id) }))
      setSelected(current => current === item.id ? null : current)
    })
  }
  function addEdge(a: string, b: string, dismissed=false) {
    const prior = data.edges.find(e => [e.a,e.b].includes(a) && [e.a,e.b].includes(b))
    if (a===b || (prior && !prior.dismissed)) return
    void runAction(async () => {
      const edge: MemoryEdge = { id: prior?.id ?? crypto.randomUUID(), a, b, manual: !dismissed, dismissed }
      await putRecord(connection(), 'edges', edge)
      setData(old=>({ ...old, edges:[...old.edges.filter(e=>e.id!==edge.id),edge] }))
      setEdgeTarget('')
    })
  }
  function removeEdge(edge: MemoryEdge) {
    void runAction(async () => {
      await deleteRecord(connection(), 'edges', edge.id)
      setData(old=>({ ...old, edges:old.edges.filter(e=>e.id!==edge.id) }))
    })
  }
  function importReading(e:ChangeEvent<HTMLInputElement>){
    const file=e.target.files?.[0]
    e.target.value=''
    if(!file)return
    void runAction(async()=>{
      const text=await extractReading(file)
      if(data.items.some(i=>i.body===text)&&!confirm('This text already exists. Save another copy?'))return
      const item=makeMemory('note',text,'Reading · '+file.name)
      await saveItem(item)
      focus(item.id);setView('home');setImportOpen(false)
      setStatus('Extracted text saved locally. Check the source for layout and missing pages.')
    })
  }
  function importFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    void runAction(async () => {
      const storage = connection()
      const source = await file.text()
      const bookmarks = /\.html?$/i.test(file.name)
      const imported = bookmarks ? { items: parseBookmarkHtml(source), edges: [] }
        : source.trimStart().startsWith('[') ? { items: parseLegacyNotes(source), edges: [] }
        : parseImport(source)
      const { added, copies, pagesRestored } = await mergeImport(storage, imported)
      setData(await loadNexus(storage))
      const recovery = copies ? copies+' conflicting versions were restored as separate copies.' : 'Existing memories were kept.'
      const restoredPages = pagesRestored ? ' Saved page text restored for '+pagesRestored+' existing '+(pagesRestored === 1 ? 'memory.' : 'memories.') : ''
      setStatus(bookmarks ? added+' bookmarks imported.' : added+' memories restored. '+recovery+restoredPages)
      setImportOpen(false)
    })
  }
  async function downloadBackup() {
    if (busy || !ready || !db.current) return
    setError('')
    try {
      await writeQueue.current
      if (db.current) download('nexus-backup-'+new Date().toISOString().slice(0,10)+'.json', exportNexus(await loadNexus(db.current)))
    } catch (e) { report(e) }
  }
  function downloadOriginalNotes() {
    try {
      const raw = localStorage.getItem(legacyNotesKey)
      if (raw === null) throw new Error('No original Notes data was found in this browser.')
      download('flowt-original-notes.json', raw)
    } catch (e) { report(e) }
  }
  const savedActive = data.items.find(i=>i.id===selected)
  const activeDraft = selected ? drafts.get(selected) : undefined
  const active = activeDraft ? { ...activeDraft, pageSnapshot: savedActive?.pageSnapshot } : savedActive
  const hasDrafts = drafts.size > 0
  const disabled = !ready || !writable || busy
  const searching = search.trim().length > 0
  const searchLibrary = useMemo(() => searching ? indexMemories(data.items) : null, [data.items, searching])
  const visible = useMemo(() => {
    if (searchLibrary) return searchLibrary(search,expand)
    const kind = view === 'notes' ? 'note' : view === 'links' ? 'link' : view === 'bookmarks' ? 'bookmark' : null
    return kind ? data.items.filter(item => item.kind === kind) : data.items
  }, [data.items, search, searchLibrary, view, expand])
  const duplicate = useMemo(()=>duplicateOf(capture,normalizeUrl(capture),data.items),[capture,data.items])
  const connections = useMemo(()=>{
    if (!active) return []
    const edges = data.edges.filter(e=>e.a===active.id||e.b===active.id)
    const peers = new Map(edges.map(e=>[e.a===active.id?e.b:e.a,e]))
    const manual = data.items.filter(i=>peers.has(i.id)&&!peers.get(i.id)?.dismissed)
      .map(item=>({item,edge:peers.get(item.id),reason:'Connected by you'}))
    const inferred = related(active,data.items.filter(i=>!peers.has(i.id)),data.items.length)
      .map(({item,shared})=>({item,edge:undefined,reason:'Shared topics · '+shared.join(', ')}))
    const matched=new Set(inferred.map(link=>link.item.id))
    const concepts=conceptLinks(active,data.items.filter(i=>!peers.has(i.id)&&!matched.has(i.id)))
      .map(({item,links})=>({item,edge:undefined,reason:'Related concepts · '+links.join(', ')}))
    return [...manual,...inferred,...concepts]
  },[active,data])
  const focus = (id:string) => {setSelected(id);setSearch('')}
  return <div className="mx-auto max-w-4xl space-y-5 pb-12">
    <title>Nexus — Flowt</title>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="font-display text-4xl">Nexus</h1>
      <div className="flex items-center gap-2"><button className={quiet} onClick={()=>setImportOpen(v=>!v)}>Import / export</button><Link to="/studio/train" className="hidden sm:block text-sm text-muted underline-offset-4 hover:underline">Practice ↗</Link></div>
    </div>
    <div className="notes-capture rounded-2xl border border-border bg-card p-4 sm:p-5">
      <form onSubmit={e=>{e.preventDefault();addText(capture)}} className="nexus-compose space-y-3">
        <label className="sr-only" htmlFor="nexus-capture">Capture a memory</label>
        <textarea id="nexus-capture" value={capture} onChange={e=>changeCapture(e.target.value)} placeholder="What would you like to remember?" rows={3} className="w-full resize-y bg-transparent text-base leading-relaxed outline-none placeholder:text-muted/70" />
        {duplicate&&<p className="text-xs text-muted">{duplicate.exact?'Already saved':'Similar memory'} · <button type="button" className="underline" onClick={()=>{focus(duplicate.item.id);setView('home')}}>{titleFor(duplicate.item)}</button>. Saving keeps both.</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2"><button type="button" onClick={recording?()=>rec.current?.stop():()=>void startRecording()} disabled={disabled || transcribing || !!voiceDraft} className={quiet}><Icon name="mic" /> <span className="ml-1">{recording?'Stop recording':transcribing?'Transcribing…':'Speak'}</span></button><button type="button" onClick={()=>setShowLink(v=>!v)} className={quiet}>+ Link</button></div>
          <button type="submit" disabled={!capture.trim() || disabled} className={action}>Save memory</button>
        </div>
      </form>
      {showLink&&<form onSubmit={e=>{e.preventDefault();addLink()}} className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4"><input aria-label="Link URL" type="url" disabled={busy} value={linkInput} onChange={e=>setLinkInput(e.target.value)} placeholder="https://example.com" className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm"/><button type="submit" disabled={disabled} className={quiet}>Save link</button></form>}
      {audioRows.length>0 && <section className="mt-4 divide-y divide-border border-t border-border" aria-label="Voice recordings">
        {audioRows.map(row=><div key={row.id} className="py-3 text-xs">
          <p>{row.temporary?'Unsaved audio':row.transcribed?'Transcribed':'Pending transcription'} · {new Date(row.createdAt).toLocaleString()}</p>
          <p className="mt-1 text-muted">Expires {new Date(row.createdAt+VOICE_TTL).toLocaleString()}{row.audio.size>8_000_000?' · Over 8 MB, download only':''}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {!row.transcribed&&!row.temporary&&row.audio.size<=8_000_000&&<button className={quiet} disabled={disabled||transcribing||recording||!!voiceDraft} onClick={()=>void transcribe(row)}>Transcribe saved recording</button>}
            <button className={quiet} onClick={()=>{
              if(Date.now()>=row.createdAt+VOICE_TTL){void refreshAudio().catch(report);return}
              const url=URL.createObjectURL(row.audio)
              const a=document.createElement('a')
              a.href=url
              a.download='nexus-voice-'+row.id+(row.audio.type.includes('mp4')?'.m4a':row.audio.type.includes('ogg')?'.ogg':'.webm')
              a.click()
              setTimeout(()=>URL.revokeObjectURL(url),1000)
            }}>Download audio</button>
            <button className={quiet} disabled={disabled||transcribing} onClick={()=>{
              if(window.confirm('Discard this recording?')) void runAction(async()=>{
                if(!row.temporary) await clearPendingVoice(row.id)
                setAudioRows(old=>old.filter(r=>r.id!==row.id))
                setStatus('Recording discarded.')
              })
            }}>Discard audio</button>
          </div>
        </div>)}
      </section>}
      {voiceDraft&&!busy&&<div className="mt-3 space-y-2"><textarea readOnly aria-label="Unsaved voice transcript" className="w-full rounded-xl border border-border p-2" value={voiceDraft.body}/><button className={quiet} disabled={disabled} onClick={()=>void saveVoiceDraft(voiceDraft)}>Retry saving voice note</button></div>}
      {status&&<p role="status" className="mt-3 text-xs text-muted">{status}</p>}
    </div>
    {due.length>0&&<section className="rounded-xl bg-accent p-4 text-sm"><h2 className="font-medium">Due for review</h2>
      {due.map(item=><div key={item.id} className="mt-2 flex items-center justify-between gap-3">
        <button className="truncate text-left underline" onClick={()=>{focus(item.id);setView('home')}}>{titleFor(item)}</button>
        <button className={quiet} disabled={disabled} onClick={()=>schedule(item)}>Done</button>
      </div>)}</section>}
    <nav aria-label="Nexus sections" className="flex flex-wrap gap-1 border-b border-border pb-2">
      {tabs.map(tab=><button key={tab.id} type="button" onClick={()=>{setView(tab.id);if(tab.id!=='graph')setSelected(null);setSearch('')}} className={`rounded-full px-3 py-2 text-sm ${view===tab.id?'bg-foreground text-background':'text-muted hover:bg-card'}`}>{tab.label}</button>)}
    </nav>
    {error&&<div role="alert" className="rounded-xl border border-red-300 px-3 py-3 text-sm">{error} <button onClick={()=>setError('')} className="ml-2 underline">Dismiss</button></div>}
    {hasDrafts&&error&&<button className={quiet} disabled={disabled} onClick={()=>{setError('');drafts.forEach(saveDraft)}}>Retry unsaved edits</button>}
    {!ready&&<p className="text-sm text-muted">Opening your memory library…</p>}
    {importOpen&&<section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <h2 className="font-medium">Your data belongs to you</h2>
      <div className="space-y-2">
        <label className={quiet+' inline-block cursor-pointer'}>Import reading material<input type="file" aria-label="Import reading material" className="sr-only" disabled={disabled} accept=".pdf,.txt,.md" onChange={importReading}/></label>
        <p className="text-xs text-muted">PDF, TXT or Markdown · Local text extraction only. Image-only pages are skipped. Original files are not stored.</p>
      </div>
      <p className="text-sm text-muted">Backups include memories, saved page text, reminders and connections. Keep the JSON private. Audio, original files and Read books are excluded.</p><details className="text-sm"><summary>Restore on another device</summary><p>Choose Import file to merge a backup. Conflicting edits stay as copies. You can also import original Notes JSON or browser bookmarks in HTML.</p></details>
      <div className="flex flex-wrap items-center gap-3"><button className={quiet} disabled={busy || !ready || !db.current} onClick={()=>void downloadBackup()}>Download backup</button><button className={quiet} onClick={downloadOriginalNotes}>Download original Notes</button><label className={quiet}>Import file <input aria-label="Import bookmarks or Nexus backup" type="file" disabled={disabled || hasDrafts} accept=".html,.htm,.json" className="sr-only" onChange={e=>void importFile(e)}/></label></div>
    </section>}
    <DriveBackup open={importOpen} data={data} connection={connection} onRestore={setData} disabled={disabled||hasDrafts}/>
    {view==='graph'?<section className="space-y-4">
      <h2 className="font-display text-2xl">Connections</h2><p className="text-sm text-muted">Choose a memory below. Two memories can connect through two related concepts, two shared topics or one distinctive word in both titles. You can also link them yourself from an open memory.</p>
      <input aria-label="Find a graph memory" type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a memory to explore" className="w-full rounded-xl border border-border bg-card p-3"/>
      <div className="max-h-44 overflow-y-auto rounded-xl border border-border">
        {visible.map(item=><button key={item.id} aria-pressed={selected===item.id} onClick={()=>focus(item.id)} className="block min-h-11 w-full truncate px-4 text-left text-sm aria-pressed:bg-accent">{titleFor(item)}</button>)}
        {!visible.length&&<p className="p-4 text-sm text-muted">No matching memories.</p>}
      </div>
      {active?<div className="space-y-4 rounded-2xl border border-border bg-card p-4">
        <div className="flex items-center justify-between"><button className={quiet} onClick={()=>setView('home')}>Open memory</button>
        <label className="text-xs">Zoom <input aria-label="Graph zoom" className="w-20" type="range" min="0.9" max="1.5" step="0.1" value={zoom} onChange={e=>setZoom(Number(e.target.value))}/></label></div>
        <MemoryMap key={active.id} center={active} links={connections} focus={focus}/>
        <div style={{fontSize:zoom+'rem'}}><h3 className="break-words rounded-xl bg-accent p-3 font-medium">{titleFor(active)}</h3>
          {connections.length===0&&<p className="mt-3 text-sm text-muted">No connections yet. Open the memory to link another one.</p>}
          {connections.map(({item,reason,edge})=><div key={item.id} className="ml-3 flex items-center gap-2 border-l border-border pt-3">
            <span className="w-4 border-t border-border"/>
            <button className="min-w-0 flex-1 break-words text-left" onClick={()=>focus(item.id)}>{titleFor(item)}<span className="block text-muted" style={{fontSize:'0.8em'}}>{reason}</span></button>
            {!edge&&<button className={quiet} disabled={disabled} onClick={()=>addEdge(active.id,item.id,true)}>Dismiss</button>}
          </div>)}
        </div>
      </div>:<p className="text-sm text-muted">Choose a memory to explore its connections.</p>}
    </section>:<div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="min-w-0">
        <label htmlFor="nexus-search" className="sr-only">Search all memories</label>
        <input id="nexus-search" type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search all memories…" className="mb-3 w-full rounded-xl border border-border bg-card px-4 py-3 text-sm outline-none focus:border-primary"/>
        {searching&&<label className="mb-3 flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={expand} onChange={e=>setExpand(e.target.checked)}/> Include related words and synonyms</label>}
        {visible.length===0?<div className="py-16 text-center text-sm text-muted" role={searching ? 'status' : undefined}>{searching ? 'No memories match your search.' : 'Save a thought to begin.'}</div>:<div className="divide-y divide-border overflow-hidden">
          {visible.map(item=><button type="button" onClick={()=>setSelected(item.id)} key={item.id} className={`w-full px-4 py-3 text-left hover:bg-background ${selected===item.id?'bg-accent':''}`}>
            <div className="flex items-center justify-between gap-2"><span className="min-w-0 truncate font-medium">{titleFor(item)}</span><span className="shrink-0 text-xs text-muted">{displayDate(item.updatedAt)}</span></div>
            <p className="mt-1 truncate text-sm text-muted">{item.body||item.url||'Saved memory'}</p>
            <p className="mt-1 text-xs capitalize text-muted">{item.kind}</p>
          </button>)}
        </div>}
      </section>
      <section className="min-w-0">
        {active?<div className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2"><span className="text-xs capitalize tracking-wide text-muted">{active.kind}{active.legacyCategory ? ' · '+active.legacyCategory : ''} · {drafts.has(active.id) ? 'Unsaved edits' : 'Saved locally'}</span><button className="text-xs text-muted underline" disabled={disabled || drafts.has(active.id)} onClick={()=>removeItem(active)}>Delete</button></div>

          <input aria-label="Memory title" disabled={disabled} value={active.title} onChange={e=>editItem(active,{title:e.target.value})} className="w-full bg-transparent font-display text-2xl outline-none" placeholder="Untitled"/>
          {active.url&&<a href={active.url} target="_blank" rel="noopener noreferrer" className="block break-all text-sm text-primary underline">{active.url}</a>}
          <textarea aria-label="Memory body" disabled={disabled} rows={8} value={active.body} onChange={e=>editItem(active,{body:e.target.value})} placeholder="Add a thought…" className="w-full resize-y bg-transparent text-sm leading-7 outline-none"/>
          <Study key={active.id+active.updatedAt} disabled={disabled} source={active.pageSnapshot?.articleText||active.body}/>
          <details key={active.id} className="border-t border-border py-3 text-sm">
            <summary className="cursor-pointer">{active.remindAt?'Reminder · '+new Date(active.remindAt).toLocaleString():'Add reminder'}</summary>
            <div className="mt-3 space-y-2">
              <input aria-label="Reminder time" value={when} onChange={e=>setWhen(e.target.value)} placeholder="Tomorrow morning or next Friday at 3 pm" className="w-full rounded-xl border border-border bg-background p-3"/>
              {when&&<p className="text-xs text-muted">{reminderTime(when)?new Date(reminderTime(when)!).toLocaleString():'Try “in three days” or “tomorrow at 9 am”.'}</p>}
              <div className="flex flex-wrap gap-2">
                <button className={action} disabled={disabled||!reminderTime(when)} onClick={()=>schedule(active,reminderTime(when))}>Set reminder</button>
                {active.remindAt&&<><button className={quiet} onClick={()=>download('nexus.ics',calendarFile(titleFor(active),active.remindAt!))}>Add to calendar</button>
                  <button className={quiet} disabled={disabled} onClick={()=>schedule(active)}>Remove reminder</button></>}
                {'Notification' in window&&<button className={quiet} onClick={async()=>{
                  if(!alerts && await Notification.requestPermission()!=='granted'){setError('Notifications blocked. Use calendar export instead.');return}
                  localStorage.setItem('nexus.notify',alerts?'off':'on')
                  setAlerts(!alerts)
                }}>{alerts?'Disable notifications':'Enable notifications'}</button>}
              </div>
              <p className="text-xs text-muted">Alerts run while Notes is open. Import the calendar file for reminders when closed.</p>
            </div>
          </details>
          {active.url && active.kind !== 'note' && <div className="space-y-2 border-t border-border pt-3">
            <button type="button" className={quiet} disabled={disabled || pageStatus?.pending} onClick={()=>void savePageText(active)}>{active.pageSnapshot ? 'Refresh page text' : 'Save page text'}</button>
            {pageStatus?.id === active.id && <p role="status" className="text-xs text-muted">{pageStatus.text}</p>}
            {active.pageSnapshot && <details className="space-y-2 text-sm">
              <summary className="cursor-pointer text-muted">Saved page copy</summary>
              {active.pageSnapshot.title && <p className="font-medium">{active.pageSnapshot.title}</p>}
              {active.pageSnapshot.description && <p>{active.pageSnapshot.description}</p>}
              {active.pageSnapshot.articleText && <p className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words">{active.pageSnapshot.articleText}</p>}
            </details>}
          </div>}
          <div className="border-t border-border pt-3"><p className="mb-2 text-xs font-medium text-muted">Related memories</p>
            {connections.length===0?<p className="text-xs text-muted">Connections will appear as your library grows.</p>:<div className="space-y-2">{connections.map(p=><div key={p.item?.id} className="flex items-center justify-between gap-2"><button className="min-w-0 truncate text-left text-sm underline-offset-2 hover:underline" onClick={()=>setSelected(p.item?.id||null)}>{p.item.title}<span className="block truncate text-xs text-muted">{p.reason}</span></button>{!p.edge&&<button className={quiet} disabled={disabled} onClick={()=>addEdge(active.id,p.item.id,true)}>Dismiss</button>}{p.edge?.manual&&<button className="shrink-0 text-xs text-muted underline" disabled={disabled} onClick={()=>removeEdge(p.edge!)}>Unlink</button>}</div>)}</div>}
            {data.items.length>1&&<form onSubmit={e=>{e.preventDefault();if(edgeTarget)addEdge(active.id,edgeTarget)}} className="mt-3 flex gap-2"><select aria-label="Connect another memory" value={edgeTarget} onChange={e=>setEdgeTarget(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-border bg-card p-2 text-xs"><option value="">Connect another memory…</option>{data.items.filter(i=>i.id!==active.id).map(i=><option key={i.id} value={i.id}>{titleFor(i)}</option>)}</select><button className={quiet} disabled={disabled || !edgeTarget}>Connect</button></form>}
          </div>
        </div>:<div className="hidden min-h-64 items-center justify-center rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted lg:flex">Choose a memory to view or edit it.</div>}
      </section>
    </div>}
    <p className="pt-4 text-center text-xs text-muted">Private by default · Stored on this device · No account needed</p>
  </div>
}
