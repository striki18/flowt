import {Info} from "./info"
import {transferFor} from './transfer'
import {lessonFor} from './lessons'
import {useState} from 'react'
import {Link,useNavigate} from 'react-router'
import {goalsFor} from '../../supabase/functions/flowt-api/goals'
import {scope} from './account-session'
import {drills,presentationDrill} from './catalog'
import type {Result} from './services'
import {learnable} from './comparison'
import {goalReviews,repeatPracticePath} from './retention'

export const priorities=[
  {name:'Fluency',hint:'Pauses & rhythm',path:['no-fillers','pause-practice','reset-mid-sentence','impromptu-talk']},
  {name:'Articulation',hint:'Clear sounds',path:['crisp-consonants','word-endings','tricky-words','tongue-twisters']},
  {name:'Vocabulary',hint:'Precise words',path:['upgrade-plain-words','better-verbs','describe-without-repeating','word-of-the-day']},
  {name:'Structure',hint:'Organise ideas',path:['state-point-first','organize-thoughts','support-opinion','one-minute-talk']},
  {name:'Listening',hint:'Understand & respond',path:['business-recap','negotiation-interests','business-scope','negotiation-pressure']},
  {name:'Communication',hint:'Adapt & persuade',path:['explain-simply','adapt-to-listener','persuade-me','business-disagree']},
  {name:'Grammar',hint:'Natural sentences',path:['natural-phrasing','be-precise','answer-directly','business-update']},
  {name:'Everyday phrases',hint:'What to say when',path:['natural-phrasing','steer-the-conversation','handle-the-derail','business-apology']},
]
export const focusKey='flowt.priorities'+scope
export function chosen():string[]{
  try{const names=JSON.parse(localStorage.getItem(focusKey)||'[]');return Array.isArray(names)?names.filter(n=>priorities.some(p=>p.name===n)).slice(0,2):[]}catch{return []}
}
export function firstVisit(){
  try{return !localStorage.getItem(focusKey)&&!scope&&(!!localStorage.getItem('flowt.intro.pending')||(!localStorage.getItem('flowt.device')&&!localStorage.getItem('nexus.capture.draft')))}catch{return false}
}
function remember(names:string[]){
  try{localStorage.setItem(focusKey,JSON.stringify(names));localStorage.removeItem('flowt.intro.pending')}catch{/* Private browsing can disable storage. */}
}
export function nextPractice(sessions:Result[],names=chosen()){
  const tracks=names.flatMap(name=>priorities.filter(p=>p.name===name))
  const scored=sessions.filter(learnable).sort((a,b)=>b.finishedAt-a.finishedAt)
  const total=(id:string)=>scored.filter(s=>s.config.itemId===id).length
  const now=Date.now()
  const plans=goalReviews(sessions,now)
  const ready=plans.filter(p=>p.dueAt!==null&&p.dueAt<=now).sort((a,b)=>a.dueAt!-b.dueAt!)
  const due=ready.find(p=>now-p.dueAt!>=86400000||tracks.some(t=>t.path.includes(p.baseline.config.itemId)))||ready[0]
  if(due)return {id:due.baseline.config.itemId,url:repeatPracticePath(due.baseline.config),reason:due.misses>1?'Recurring goal':'Due goal',label:due.label,repeatId:due.baseline.id}
  const application=transferFor(scored,tracks.flatMap(t=>t.path))
  if(application){
    const {id,key}=application
    const label=id==='presentation'?presentationDrill.name:drills.find(d=>d.id===id)!.name
    return {id,label,reason:'Apply · '+key,url:(id==='presentation'||(id.startsWith('negotiation-')||id.startsWith('workwords-'))?'/studio/flow':'/studio/train')+'?drill='+id+'&apply='+encodeURIComponent(key)}
  }
  if(!tracks.length)return
  const count=(t:typeof tracks[number])=>t.path.reduce((n,id)=>n+total(id),0)
  const track=tracks.sort((a,b)=>count(a)-count(b))[0]
  const path=track.path
  const weak=path.find(id=>{
    const last=scored.find(s=>s.config.itemId===id)
    return last&&scored.filter(s=>s.config.itemId===id&&s.config.level===last.config.level).slice(0,2).filter(s=>s.score.overall!==null&&s.score.overall<7).length===2&&!plans.some(p=>p.baseline.config.itemId===id&&p.dueAt!==null&&p.dueAt>now)
  })
  const id=weak||[...path].sort((a,b)=>total(a)-total(b))[0]
  const label=drills.find(d=>d.id===id)!.name
  const reason=!count(track)?'Baseline':weak?'Practise again':path.indexOf(id)===3?'Apply':'Next'
  return {id,label,reason:reason+' · '+track.name,url:((id.startsWith('negotiation-')||id.startsWith('workwords-'))?'/studio/flow':'/studio/train')+'?drill='+id}
}
export function Suggested({sessions}:{sessions:Result[]}){
 const next=nextPractice(sessions)
 if(!next)return null
 return <Link className="my-3 flex min-h-12 items-center justify-between gap-2 px-1" state={{repeatId:next.repeatId,customConfig:sessions.find(r=>r.id===next.repeatId&&r.config.itemId==='custom-conversation')?.config}} to={next.url}><span><small className="block text-muted">{next.reason}</small><strong>{next.label}</strong></span><span aria-hidden>›</span></Link>
}
function Choices({names,set}:{names:string[],set:(value:string[])=>void}){
 return <div className="grid grid-cols-2 gap-2">{priorities.map(p=><button key={p.name} aria-pressed={names.includes(p.name)} className="rounded-xl border border-border px-3 py-2.5 text-left text-sm font-medium bg-card aria-pressed:bg-[#19305b] aria-pressed:text-white" onClick={()=>set(names.includes(p.name)?names.filter(n=>n!==p.name):[...names.slice(-1),p.name])}>{p.name}<span className="block text-xs font-normal opacity-80">{p.hint}</span></button>)}</div>
}
export function FocusSettings(){
 const [names,set]=useState(chosen)
 return <details name="preferences"><summary className="with-info"><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>Learning goals<Info title="Learning goals">Pick up to two skills to guide practice suggestions. Flowt also considers past attempts and skills due for review.</Info></summary><div className="pb-4"><p className="mb-3 text-sm text-muted">Choose up to two.</p><Choices names={names} set={v=>{remember(v);set(v)}}/></div></details>
}
export function Welcome({done}:{done:()=>void}){
 const [step,move]=useState(0)
 const [names,set]=useState<string[]>([])
 const navigate=useNavigate()
 function finish(values:string[]){
   remember(values);done()
   const next=nextPractice([],values)
   if(next)navigate(next.url,{replace:true})
 }
 return <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 bg-background px-6 py-6 text-foreground">
   <header className="flex items-center justify-between"><strong className="font-display text-2xl">Flowt</strong><button className="min-h-11 px-2 text-sm" onClick={()=>finish([])}>Skip</button></header>
   <section className="my-auto" aria-live="polite">
    <div className="flex gap-1.5 mb-6" aria-label={'Step '+(step+1)+' of 3'}>{[0,1,2].map(i=><span key={i} className={'h-1 rounded-full '+(step===i?'w-9 bg-primary':'w-3 bg-border')}/>)}</div>
    <h1 className="font-display text-4xl leading-tight">{['Speaking is a skill you can learn.','How you say it matters, too.','What would you like to improve?'][step]}</h1>
    <p className="mt-3 mb-5 text-muted">{['Try one change, hear the difference, then try again.','A well-placed pause can make your point clearer.','Choose up to two. You can change them later.'][step]}</p>
    {step===2&&<Choices names={names} set={set}/>}
   </section>
   <footer className="flex items-center gap-4 pb-2">{step>0&&<button className="min-h-12 px-3" onClick={()=>move(step-1)}>Back</button>}<button className="min-h-12 flex-1 rounded-full bg-[#19305b] text-white font-semibold" onClick={()=>step<2?move(step+1):finish(names)}>{step===2?'Get started':'Next'}</button></footer>
 </main>
}
function Example({lesson,storageKey}:{lesson:readonly string[];storageKey:string}){
 const [open,setOpen]=useState(()=>{
   try{return localStorage.getItem(storageKey)!=='skip'}catch{return true}
 })
 function toggle(){
   setOpen(!open)
   try{if(open)localStorage.setItem(storageKey,'skip');else localStorage.removeItem(storageKey)}catch{}
 }
 return <section aria-label="Quick example" className="my-3 text-sm leading-snug">
   <button type="button" aria-expanded={open} onClick={toggle} className="flex min-h-10 w-full items-center justify-between text-left">
     <strong>{open?'Quick example':'Show example'}</strong><span className="text-xs text-muted">{open?'Skip':'⌄'}</span>
   </button>
   {open&&<div className="space-y-1">
     <p>{lesson[0]}</p>
     <p className="text-muted"><span className="font-medium">Before</span> · {lesson[1]}</p>
     <p><span className="font-medium">After</span> · {lesson[2]}</p>
   </div>}
 </section>
}

export function Goals({id,level,mode,round}:{id:string;level?:string;mode?:string;round?:string}){
 const lesson=lessonFor(id,id==='presentation'?undefined:mode,round,level)
 const key=JSON.stringify(['flowt.example',scope,id,mode,round,level])
 const items=goalsFor(id,level,mode,round)
 return <>{lesson&&<Example key={key} lesson={lesson} storageKey={key}/>}{items.length>0&&<section aria-label="Your goals" className="my-3 text-sm"><strong>Goals</strong><ul className="mt-1 list-disc pl-4 leading-snug">{items.map(label=><li key={label}>{label}</li>)}</ul></section>}</>
}

export function taskLevel(sessions:Result[],itemId:string,title:string){
 const attempts=sessions.filter(s=>s.config.itemId===itemId&&s.config.title===title&&learnable(s)&&s.score.goals?.length===3)
 const levels=['beginner','intermediate','advanced'] as const
 for(const [i,level] of levels.entries()){
   const recent=attempts.filter(s=>(s.config.level||'beginner')===level).sort((a,b)=>b.finishedAt-a.finishedAt).slice(0,2)
   if(recent.length<2||recent.some(s=>(s.score.overall||0)<(i?7:5)||s.score.goals?.some(g=>g.status!=='achieved')))return level
 }
 return 'advanced'
}
