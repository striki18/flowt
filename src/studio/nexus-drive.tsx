import { useEffect, useRef, useState } from 'react'
import { exportNexus, loadNexus, mergeImport, parseImport, type NexusData } from './nexus-store'

const scope = 'https://www.googleapis.com/auth/drive.appdata'
const api = 'https://www.googleapis.com/drive/v3/files'
type Grant = { access_token:string; expires_in:number; error?:string }
type Identity = {
  initTokenClient(config:{client_id:string;scope:string;include_granted_scopes:boolean;callback:(response:Grant)=>void;error_callback:()=>void}):{requestAccessToken():void}
  revoke(token:string, callback:()=>void):void
}
function identity():Identity|undefined {
  return (window as Window & {google?:{accounts?:{oauth2?:Identity}}}).google?.accounts?.oauth2
}
type Snapshot = { id:string; createdTime:string; size:string }
async function driveRequest(url:string,token:string,options:RequestInit={}) {
  const response=await fetch(url,{...options,headers:{...options.headers,Authorization:'Bearer '+token},signal:AbortSignal.timeout(45000)})
  if(!response.ok)throw new Error(response.status===401?'Drive access expired. Reconnect to continue.':'Drive request failed ('+response.status+'). Your local memories are unchanged.')
  return response
}
const style='rounded-xl border border-border px-3 py-2 text-sm disabled:opacity-50'
export function DriveBackup({data,open,disabled,connection,onRestore}:{
  data:NexusData;open:boolean;disabled:boolean;connection:()=>IDBDatabase;onRestore:(data:NexusData)=>void
}){
  const [client,setClient]=useState<string>(import.meta.env.VITE_GOOGLE_CLIENT_ID||'')
  const [loaded,setLoaded]=useState(false)
  const [token,setToken]=useState('')
  const [auto,setAuto]=useState(false)
  const [files,setFiles]=useState<Snapshot[]>([])
  const [file,setFile]=useState('')
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const [last,setLast]=useState(()=>{try{return localStorage.getItem('nexus.drive.last')||''}catch{return ''}})
  const uploaded=useRef<NexusData|null>(null)
  const timer=useRef<number|undefined>(undefined)
  useEffect(()=>()=>clearTimeout(timer.current),[])
  function prepare(){
    if(identity()){setLoaded(true);return}
    const script=document.createElement('script')
    script.src='https://accounts.google.com/gsi/client'
    script.onload=()=>setLoaded(true)
    script.onerror=()=>setMessage('Could not load Google. Check your connection.')
    document.head.appendChild(script)
  }
  function disconnect(){
    if(token)identity()?.revoke(token,()=>{})
    clearTimeout(timer.current)
    setToken('');setAuto(false);setFiles([]);setFile('');setMessage('Drive disconnected on this device.')
  }
  function connect(){
    const google=identity()
    if(!google)return
    const failed=()=>setMessage('Drive access was not granted. You can still use local backups.')
    google.initTokenClient({client_id:client.trim(),scope,include_granted_scopes:false,error_callback:failed,callback:grant=>{
      if(!grant.access_token||grant.error){failed();return}
      setToken(grant.access_token)
      setMessage('Drive connected for this session.')
      timer.current=window.setTimeout(()=>{
        setToken('');setAuto(false);setFiles([]);setFile('');setMessage('Drive access expired. Reconnect to continue.')
      },grant.expires_in*1000)
    }}).requestAccessToken()
  }
  async function run(task:()=>Promise<void>){
    if(busy||disabled||!token)return
    setBusy(true);setMessage('')
    try{await task()}catch(e){setMessage(e instanceof Error?e.message:'Drive operation failed.');setAuto(false)}
    finally{setBusy(false)}
  }
  async function backup(){
    const library=await loadNexus(connection())
    if(!library.items.length)throw new Error('No saved memories to back up.')
    const boundary='nexus-'+crypto.randomUUID()
    const metadata=JSON.stringify({name:'flowt-nexus.json',parents:['appDataFolder']})
    const body=[metadata,exportNexus(library)].map(part=>'--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+part+'\r\n').join('')+'--'+boundary+'--\r\n'
    await driveRequest('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',token,{
      method:'POST',body,headers:{'Content-Type':'multipart/related; boundary='+boundary}
    })
    const stamp=new Date().toISOString()
    uploaded.current=data
    setLast(stamp);setMessage('New backup saved. Earlier copies are unchanged.')
    try{localStorage.setItem('nexus.drive.last',stamp)}catch{}
  }
  useEffect(()=>{
    if(!auto||!token||busy||disabled||!data.items.length||data===uploaded.current)return
    const schedule=()=>{if(navigator.onLine)void run(backup)}
    const id=setTimeout(schedule,60000)
    window.addEventListener('online',schedule)
    return ()=>{clearTimeout(id);window.removeEventListener('online',schedule)}
  },[auto,token,busy,disabled,data])
  async function list(){
    const query=new URLSearchParams({spaces:'appDataFolder',q:"name='flowt-nexus.json' and trashed=false",fields:'files(id,createdTime,size)',orderBy:'createdTime desc',pageSize:'100'})
    const result=await (await driveRequest(api+'?'+query,token)).json()
    setFiles(result.files);setFile(result.files[0]?.id||'')
    if(!result.files.length)setMessage('No Notes backups in this Drive account.')
  }
  async function restore(){
    if(!file||!window.confirm('Merge this backup with local memories? Conflicting versions will be kept separately.'))return
    const source=await (await driveRequest(api+'/'+encodeURIComponent(file)+'?alt=media',token)).text()
    const db=connection()
    const result=await mergeImport(db,parseImport(source))
    onRestore(await loadNexus(db))
    setMessage('Restored '+result.added+' memories, including '+result.copies+' conflict copies.')
  }
  if(!open)return auto?<p className="text-xs text-muted">Drive backup enabled while Notes stays open.</p>:message&&token?<p className="text-xs text-muted">{message}</p>:null
  return <details className="rounded-xl border border-border p-4 text-sm">
    <summary className="cursor-pointer font-medium">Google Drive backup</summary>
    <p className="my-3 text-xs text-muted">Optional · Only Notes app data. Includes saved memories and connections. Excludes audio and keys. Each backup creates a new copy.</p>
    {!token?<div className="space-y-2">
      {!import.meta.env.VITE_GOOGLE_CLIENT_ID&&<label className="block">Google OAuth web client ID
        <input aria-label="Google OAuth web client ID" className="mt-1 w-full rounded-lg border border-border bg-background p-2" placeholder="Public client ID ending in .apps.googleusercontent.com" value={client} onChange={e=>setClient(e.target.value)}/>
      </label>}
      <button className={style} disabled={!/^[\w.-]+\.apps\.googleusercontent\.com$/.test(client.trim())} onClick={loaded?connect:prepare}>{loaded?'Connect Drive':'Load Google sign-in'}</button>
    </div>:<div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button className={style} disabled={disabled||busy} onClick={()=>void run(backup)}>Back up now</button>
        <button className={style} disabled={disabled||busy} onClick={()=>void run(list)}>Find backups</button>
        <button className={style} disabled={busy} onClick={disconnect}>Disconnect</button>
      </div>
      <label className="block"><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)}/> Back up after edits while Notes is open and authorized</label>
      {files.length>0&&<div className="flex flex-wrap gap-2"><select aria-label="Drive backup" value={file} onChange={e=>setFile(e.target.value)} className="max-w-full bg-background">{files.map(f=><option key={f.id} value={f.id}>{new Date(f.createdTime).toLocaleString()} · {f.size} bytes</option>)}</select>
        <button className={style} disabled={disabled||busy} onClick={()=>void run(restore)}>Restore backup</button></div>}
    </div>}
    {last&&<p className="mt-2 text-xs">Last backup from this device · {new Date(last).toLocaleString()}</p>}
    <p role="status" className="mt-2">{busy?'Working…':message}</p>
  </details>
}
