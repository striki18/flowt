import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { button, eyebrow, Icon, panel, secondary } from './layout'
import { cloud, getGeminiKey } from './services'

type Category = 'General' | 'Train' | 'Flow' | 'Ideas'
type Note = { id: string; category: Category; title: string; body: string; updatedAt: number }
const categories: Category[] = ['General','Train','Flow','Ideas']
const storageKey = 'flowt.notes.v1'
function readNotes(): Note[] {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || '[]')
    return Array.isArray(value) ? value.filter((n:Note)=>n && typeof n.id==='string' && categories.includes(n.category) && typeof n.body==='string' && typeof n.title==='string' && typeof n.updatedAt==='number').slice(0,500) : []
  } catch { return [] }
}

export function NotesPage() {
  const [notes,setNotes]=useState<Note[]>(readNotes)
  const [selected,setSelected]=useState<string|null>(null)
  const [category,setCategory]=useState<Category>('General')
  const [status,setStatus]=useState('Voice is ready. Tap the microphone to dictate.')
  const [recording,setRecording]=useState(false)
  const [busy,setBusy]=useState(false)
  const recorder=useRef<MediaRecorder|null>(null)
  const stream=useRef<MediaStream|null>(null)
  const pendingAudio=useRef<Blob|null>(null)
  const active=notes.find(n=>n.id===selected)
  useEffect(()=>{try{localStorage.setItem(storageKey,JSON.stringify(notes))}catch{setStatus('Storage is unavailable. Keep this page open until you can copy your notes.')}},[notes])
  useEffect(()=>()=>{if(recorder.current?.state==='recording')recorder.current.stop();stream.current?.getTracks().forEach(t=>t.stop())},[])
  function update(id:string,change:Partial<Note>) {
    setNotes(old=>old.map(n=>n.id===id?{...n,...change,updatedAt:Date.now()}:n))
  }
  function create() {
    const note:Note={id:crypto.randomUUID(),category,title:'',body:'',updatedAt:Date.now()}
    setNotes(old=>[note,...old]);setSelected(note.id)
    return note.id
  }
  async function transcribe(audio:Blob) {
    setBusy(true);setStatus('Transcribing…')
    try{
      const result=await cloud.transcribeNote(audio)
      const id=selected||create()
      setNotes(old=>old.map(n=>n.id===id?{...n,body:[n.body.trim(),result.text].filter(Boolean).join('\n\n'),updatedAt:Date.now()}:n))
      pendingAudio.current=null;setStatus('Transcribed and saved on this device.')
    }catch(e){setStatus((e instanceof Error?e.message:'Could not transcribe.')+' Your recording is still here; tap Retry transcription.')}
    finally{setBusy(false)}
  }
  async function startVoice() {
    if(recording||busy)return
    try{
      if(!getGeminiKey())throw new Error('Save your Gemini key in Settings before dictating. Typed notes still work.')
      if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined')throw new Error('Microphone recording is unavailable in this browser.')
      const mic=await navigator.mediaDevices.getUserMedia({audio:true})
      const mime=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(x=>MediaRecorder.isTypeSupported(x))
      const media=new MediaRecorder(mic,mime?{mimeType:mime}:undefined)
      const parts:Blob[]=[]
      media.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
      media.onstop=async()=>{
        mic.getTracks().forEach(t=>t.stop());stream.current=null;recorder.current=null;setRecording(false)
        const audio=new Blob(parts,{type:media.mimeType})
        if(!audio.size)return
        if(audio.size>8_000_000){setStatus('This note is too long. Please dictate it in shorter parts.');return}
        pendingAudio.current=audio
        await transcribe(audio)
      }
      media.onerror=()=>setStatus('Recording failed. Please try again.')
      media.start(1000);stream.current=mic;recorder.current=media;setRecording(true);setStatus('Listening… Tap Stop when you are done.')
    }catch(e){setStatus(e instanceof Error?e.message:'Microphone unavailable.')}
  }
  function stopVoice(){if(recorder.current?.state==='recording')recorder.current.stop()}
  return <div className="mx-auto max-w-3xl space-y-5">
    <title>Notes — Flowt</title>
    <div className="flex items-center justify-between gap-3"><div><p className={eyebrow}>Your notes</p><h1 className="mt-1 font-display text-3xl font-semibold">Take notes</h1></div><Link className={secondary} to="/studio/train">Practice <Icon name="arrow" /></Link></div>
    <section className={panel}>
      <p className="text-sm text-muted">Speak first, or type. Notes save automatically on this device under the category you choose.</p>
      <div className="mt-4 flex flex-wrap gap-2"><button type="button" className={button} disabled={busy} onClick={recording?stopVoice:()=>void startVoice()}><Icon name="mic" />{recording?'Stop and save voice note':busy?'Transcribing…':'Speak a note'}</button>{pendingAudio.current&&!busy&&<button type="button" className={secondary} onClick={()=>{if(pendingAudio.current)void transcribe(pendingAudio.current)}}>Retry transcription</button>}<button type="button" className={secondary} onClick={()=>{create();setStatus('New note ready. Start speaking or type below.')}}>New note</button></div>
      <p className="mt-3 text-sm text-muted" role="status">{status}</p>
      {!getGeminiKey()&&<p className="mt-2 text-sm">Voice transcription uses your saved Gemini key. <Link className="text-primary underline" to="/studio/settings">Add it in Settings</Link>. Typed notes work without a key.</p>}
    </section>
    <section className={panel}>
      <label className="text-sm font-semibold" htmlFor="note-category">Category</label>
      <select id="note-category" className="mt-2 min-h-11 w-full rounded-xl border border-input bg-card px-3" value={active?.category||category} onChange={e=>{const next=e.target.value as Category;setCategory(next);if(active)update(active.id,{category:next})}}>{categories.map(c=><option key={c}>{c}</option>)}</select>
      {active?<div className="mt-4 space-y-3"><input aria-label="Note title" className="min-h-11 w-full rounded-xl border border-input bg-card px-3 text-lg font-semibold" value={active.title} placeholder="Title (optional)" onChange={e=>update(active.id,{title:e.target.value})} /><textarea aria-label="Note text" className="min-h-48 w-full resize-y rounded-xl border border-input bg-card p-3 text-base" value={active.body} placeholder="Your words appear here. You can also type or edit…" onChange={e=>update(active.id,{body:e.target.value})} /><p className="text-xs text-muted">Auto saved · {new Date(active.updatedAt).toLocaleString()}</p></div>:<p className="mt-4 text-sm text-muted">Choose a saved note, tap New note, or speak to create one.</p>}
    </section>
    <div className="space-y-4">{categories.map(c=><section key={c} className={panel}><h2 className="font-display text-lg font-semibold">{c} <span className="text-sm font-normal text-muted">({notes.filter(n=>n.category===c).length})</span></h2>{notes.filter(n=>n.category===c).length?<ul className="mt-3 space-y-2">{notes.filter(n=>n.category===c).sort((a,b)=>b.updatedAt-a.updatedAt).map(n=><li key={n.id}><button className={`min-h-14 w-full rounded-xl border px-3 py-2 text-left ${selected===n.id?'border-primary bg-accent':'border-border'}`} onClick={()=>{setSelected(n.id);setCategory(n.category)}}><span className="block font-medium">{n.title.trim()||n.body.trim().split('\n')[0]?.slice(0,60)||'Untitled note'}</span><span className="block text-xs text-muted">{new Date(n.updatedAt).toLocaleString()}</span></button></li>)}</ul>:<p className="mt-2 text-sm text-muted">No notes yet.</p>}</section>)}</div>
  </div>
}
