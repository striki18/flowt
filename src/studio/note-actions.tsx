import {useEffect,useRef,useState} from 'react'
import {canPreview} from './nexus-link-extraction'
import {Icon} from './layout'
import type {MemoryItem} from './nexus-store'

export function localDate(ms:number){
  const date=new Date(ms)
  return new Date(ms-date.getTimezoneOffset()*60000).toISOString().slice(0,16)
}

export function formatReminder(at:number){
  return new Date(at).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
}

export function Suggestion({initial,exactAt,existing,save,dismiss,disabled,allowCompletion=true}:{initial:string;exactAt?:number;existing:boolean;save:(at?:number,done?:boolean)=>void;dismiss:()=>void;disabled:boolean;allowCompletion?:boolean}){
  const [when,setWhen]=useState(initial)
  const [editing,edit]=useState(!initial||existing)
  const at=!editing&&exactAt!==undefined?exactAt:new Date(when).getTime()
  const remaining=at-Date.now()
  const alerts=[remaining>30*60000&&'30 min before',remaining>10*60000&&'10 min before','at the time'].filter(Boolean).join(', ')
  return <div className="drop-reminder drop-reminder-proposal" role="group" aria-label="Reminder suggestion">
    <span className="flex items-center gap-2"><Icon name="bell"/>{when?formatReminder(at):'Choose a date and time'}</span>
    {remaining>0&&<p className="drop-alert-times">Alerts · {alerts}</p>}
    {editing&&<input className="my-1 block w-full min-w-0 rounded-lg bg-background p-2 text-foreground" type="datetime-local" aria-label="Reminder date and time" value={when} onChange={e=>setWhen(e.target.value)}/>}
    {when&&at<=Date.now()&&<p>Choose a future time.</p>}
    <div className="flex flex-wrap gap-x-3">
      <button disabled={disabled||!(at>Date.now())} className="min-h-10 font-semibold disabled:opacity-50" onClick={()=>at>Date.now()?save(at):edit(true)}>Confirm</button>
      {!editing&&<button onClick={()=>edit(true)}>Change time</button>}
      {existing&&<>{allowCompletion&&<button disabled={disabled} onClick={()=>save(undefined,true)}>Complete</button>}<button disabled={disabled} onClick={()=>save()}>Remove</button></>}
      <button className="min-h-10" onClick={dismiss}>Dismiss</button>
    </div>
  </div>
}

// Fetch metadata only for freshly shared public links. Never send a saved link to a preview service.
export function LinkArt({item,fallback}:{item:MemoryItem;fallback:React.ReactNode}){
  const [failed,setFailed]=useState(false)
  if(!item.previewImage||!item.url||failed)return fallback
  try{
    const image=new URL(item.previewImage)
    if(!canPreview(image)||image.origin!==new URL(item.url).origin)return fallback
  }catch{return fallback}
  return <img src={item.previewImage} alt="" loading="lazy" referrerPolicy="no-referrer" crossOrigin="anonymous" onError={()=>setFailed(true)} className="h-16 w-full rounded-lg object-cover"/>
}

export function useHold(open:(item:MemoryItem)=>void){
  const timer=useRef<number>(0),start=useRef([0,0]),held=useRef(false)
  const clear=()=>window.clearTimeout(timer.current)
  useEffect(()=>clear,[])
  return (item:MemoryItem)=>({
    onPointerDown:(e:React.PointerEvent)=>{
      clear();held.current=false
      if(e.button!==0||!e.isPrimary)return
      start.current=[e.clientX,e.clientY]
      timer.current=window.setTimeout(()=>{held.current=true;open(item)},500)
    },
    onPointerMove:(e:React.PointerEvent)=>{if(held.current||!e.isPrimary||e.buttons===0)return
      const dx=e.clientX-start.current[0],dy=e.clientY-start.current[1]
      if(Math.hypot(dx,dy)>10)clear()
      if(e.pointerType==='touch'&&Math.abs(dx)>55&&Math.abs(dy)<Math.abs(dx)/2){
        held.current=true;open(item)
      }},
    onPointerUp:clear,onPointerCancel:clear,onPointerLeave:clear,
    onContextMenu:(e:React.MouseEvent)=>{e.preventDefault();clear();open(item)},
    onClickCapture:(e:React.MouseEvent)=>{if(held.current){held.current=false;e.preventDefault();e.stopPropagation()}}
  })
}
