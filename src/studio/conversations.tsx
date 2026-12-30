import {memory,memoryKey} from './partner-memory'
import {useState} from 'react'
import {conversationPartners} from '../../supabase/functions/flowt-api/goals'
import {button,secondary,panel} from './layout'
import {Goals} from './learning'
import type {SessionConfig} from './services'

export function Conversations({previous,disabled,start}:{previous?:SessionConfig;disabled:boolean;start:(c:SessionConfig)=>void}){
 const prior=previous?.itemId==='speaker-chat'?previous:undefined
 const [index,choose]=useState(()=>conversationPartners.findIndex(p=>p.name===prior?.other))
 const [topic,setTopic]=useState(prior?.context||'')
 const [guided,guide]=useState(prior?.subtitle==='Guided practice')
 const [level,setLevel]=useState<NonNullable<SessionConfig['level']>>(prior?.level||'beginner')
 const partner=conversationPartners[index]
 const [review,setReview]=useState(false)
 const notes=partner?memory(partner.name).notes:[]
 return <section className={panel}>
   <p className="mb-3 text-sm text-muted">AI conversation partners</p>
   {!partner?<div className="divide-y divide-border">{conversationPartners.map((p,i)=>
    <button key={p.name} className="flex w-full items-center justify-between py-3 text-left" onClick={()=>{choose(i);setTopic('');setReview(false)}}>
      <span><strong className="font-medium">{p.name} · {p.role}</strong><span className="block text-sm text-muted">{p.focus}</span></span><span aria-hidden>›</span>
    </button>)}</div>:<>
    <button className="mb-4 text-sm text-primary" onClick={()=>choose(-1)}>‹ Change speaker</button>
    <h2 className="font-display text-2xl">{partner.name} · {partner.role}</h2>
    <p className="mb-4 text-sm text-muted">{partner.focus}</p>
    <div className="grid grid-cols-2 gap-2">{['Free conversation','Guided practice'].map((name,i)=><button key={name} className={guided===!!i?button:secondary} aria-pressed={guided===!!i} onClick={()=>guide(!!i)}>{name}</button>)}</div>
    <p className="mt-2 text-sm text-muted">{guided?'Feedback and a score':'Talk freely · No score'}</p>
    <button className="mt-2 text-sm text-primary" aria-expanded={review} onClick={()=>setReview(!review)}>{partner.name}’s memory · {notes.length}</button>
    {review&&<div className="text-sm"><p>Short excerpts from your last three conversations with {partner.name}.</p>
      {notes.map((note,i)=><p key={i} className="my-2 break-words">{note}</p>)}
      {!!notes.length&&<button className={secondary} onClick={()=>{localStorage.removeItem(memoryKey(partner.name));setReview(false)}}>Clear memory</button>}
    </div>}
    <label className="my-4 block text-sm">Topic (optional)
      <textarea className="mt-1 block w-full rounded-xl border border-border bg-background p-3 text-base" maxLength={450} rows={2} placeholder={partner.topic} value={topic} onChange={e=>setTopic(e.target.value)}/>
    </label>
    <div className="grid grid-cols-3 gap-1">{(['beginner','intermediate','advanced'] as const).map(l=><button key={l} className={'min-h-11 rounded-xl text-xs capitalize '+(l===level?'bg-primary text-white':'bg-accent')} aria-pressed={level===l} onClick={()=>setLevel(l)}>{l}</button>)}</div>
    {guided&&<Goals id="speaker-chat" level={level}/>}
    <button className={button+' mt-4 w-full'} disabled={disabled} onClick={()=>start({
      track:'train',itemId:'speaker-chat',title:partner.name+' · '+partner.role,other:partner.name,
      subtitle:guided?'Guided practice':'Free conversation',level,context:topic.trim()||partner.topic,prompts:[topic.trim()||partner.topic]
    })}>Start conversation</button>
   </>}
 </section>
}
