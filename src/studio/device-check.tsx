import {Icon as RowIcon} from './layout'
import {practiceMic,selectedInput,selectInput} from './input'
import {useState,useRef,useEffect} from 'react'
import {panel,secondary} from './layout'

export function DeviceCheck(){
  const [inputs,setInputs]=useState<MediaDeviceInfo[]>([])
  const [chosen,choose]=useState(selectedInput)
  async function refresh(){
    try {
      const devices=await navigator.mediaDevices.enumerateDevices()
      if(active.current)setInputs(devices.filter(d=>d.kind==='audioinput' && d.deviceId && d.deviceId!=='default'))
    } catch { /* Users can still reset the input. */ }
  }
  useEffect(()=>{
    void refresh()
    navigator.mediaDevices?.addEventListener('devicechange',refresh)
    return ()=>navigator.mediaDevices?.removeEventListener('devicechange',refresh)
  },[])
  const [report,setReport]=useState('')
  const [busy,setBusy]=useState(false)
  const [clip,setClip]=useState('')
  const active=useRef(true)
  const stream=useRef<MediaStream|undefined>(undefined)
  useEffect(()=>{active.current=true;return ()=>{active.current=false;stream.current?.getTracks().forEach(t=>t.stop())}},[])
  useEffect(()=>()=>{if(clip)URL.revokeObjectURL(clip)},[clip])
  async function test(){
    setBusy(true);setClip('')
    const rows=[
      'Display · '+(matchMedia('(display-mode: standalone)').matches?'Installed':'Browser'),
      'Connection · '+(navigator.onLine?'Online':'Offline'),
      'Offline worker · '+(navigator.serviceWorker?.controller?'Controlling this page':'Not controlling this page'),
    ]
    try{
      const storage=await navigator.storage?.persisted?.()
      rows.push('Storage · '+(storage?'Persistent':storage===false?'Best effort':'Unknown'))
      const cache=await caches.keys()
      const key=cache.find(k=>k.startsWith('flowt-shell-'))
      if(key){
        const saved=await caches.open(key)
        const paths=(await saved.keys()).map(r=>new URL(r.url).pathname)
        rows.push('Cached shell · '+(paths.includes('/')&&paths.some(p=>p.endsWith('.js'))&&paths.some(p=>p.endsWith('.css'))?'Found':'Incomplete'))
      }else rows.push('Cached shell · Missing')
    }catch{rows.push('Storage checks unavailable')}
    try{
      setReport([...rows,'Allow microphone access, then say a few words.'].join('\n'))
      const mic=await practiceMic()
      stream.current=mic
      if(!active.current)return
      void refresh()
      rows.push('Input · '+(mic.getAudioTracks()[0]?.label||'Default'))
      const recorder=new MediaRecorder(mic)
      const chunks:Blob[]=[]
      setReport([...rows,'Recording for 3 seconds…'].join('\n'))
      await new Promise<void>((resolve,reject)=>{
        recorder.ondataavailable=e=>chunks.push(e.data)
        recorder.onstop=()=>resolve()
        recorder.onerror=()=>reject(new Error('Capture failed'))
        recorder.start()
        setTimeout(()=>{if(recorder.state==='recording')recorder.stop()},3000)
      })
      if(!active.current)return
      const audio=new Blob(chunks,{type:recorder.mimeType})
      if(audio.size){
        setClip(URL.createObjectURL(audio))
        rows.push('Microphone · Audio captured. Play it back to check clarity.')
      }else rows.push('Microphone · Empty capture')
    }catch(e){rows.push('Microphone · '+(e instanceof DOMException?e.name:e instanceof Error?e.message:'Recording unavailable'))}
    finally{
      stream.current?.getTracks().forEach(t=>t.stop())
      if(active.current){setReport(rows.join('\n'));setBusy(false)}
    }
  }
  return <details name="preferences">
    <summary className="cursor-pointer font-medium"><RowIcon name="mic" size={19}/>Device check</summary>
    <p className="my-3 text-sm text-muted">Check offline storage and record three seconds for playback. The sample stays in memory on this device. Leave Settings to clear it.</p>
    <label className="mb-3 block text-sm">Flow and Train microphone
      <select className="mt-1 block w-full rounded-xl border border-input bg-card p-3" disabled={busy} value={chosen} onChange={e=>{
        try{selectInput(e.target.value);choose(e.target.value);setClip('');setReport('')}
        catch{setReport('Browser storage unavailable.')}
      }}>
        <option value="">System default</option>
        {chosen&&!inputs.some(d=>d.deviceId===chosen)&&<option value={chosen}>Previously selected microphone</option>}
        {inputs.map((d,i)=><option key={d.deviceId} value={d.deviceId}>{d.label||'Input '+(i+1)}</option>)}
      </select>
    </label>
    <button className={secondary} disabled={busy} onClick={()=>void test()}>Check device and microphone</button>
    <p role="status" className="mt-2 whitespace-pre-line text-sm">{report}</p>
    {clip&&<audio aria-label="Device check playback" className="mt-3 w-full" controls src={clip}/>}
  </details>
}
