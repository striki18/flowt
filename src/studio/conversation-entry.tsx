import {useState} from 'react'
import {Link} from 'react-router'
import {button,secondary,panel,Icon} from './layout'
import {drills} from './catalog'
import {makeMemory,openNexus,putRecord} from './nexus-store'
import {recentConversations,saveConversation,situations,type RealConversation} from './real-conversation'
import type {SessionConfig} from './services'

const field='mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-base'
const details='/studio/flow?conversation=1'
const name=(id:string)=>drills.find(drill=>drill.id===id)?.name||id
function rehearsal(item:RealConversation):SessionConfig{
 return {track:'train',itemId:'custom-conversation',title:'Conversation rehearsal',subtitle:'Custom roleplay',
   level:'beginner',other:'Counterpart',context:'Situation: '+item.situation+'\nIntended outcome: '+item.outcome,
   prompts:['Open the exchange in character.']}
}
export function NextConversationLink(){
 return <Link className="growth-link feature conversation-link" to={details}><span>What’s coming up?<small>Rehearse a real conversation</small></span><Icon name="arrow"/></Link>
}
export function ConversationEntry(){
 const [item,choose]=useState(()=>recentConversations()[0])
 const [situation,setSituation]=useState('')
 const [outcome,setOutcome]=useState('')
 const [kind,setKind]=useState(0)
 const [error,setError]=useState('')
 const [note,setNote]=useState('')
 const [result,setResult]=useState<NonNullable<RealConversation['report']>['result']>()
 const [oneLine,setLine]=useState('')
 const [dump,setDump]=useState('')
 const [pushback,setPushback]=useState('')
 const [prepLevel,setPrepLevel]=useState('Beginner')
 const [hidden,hide]=useState(false)
 const [saved,markSaved]=useState(false)
 function find(){
   const entry={id:crypto.randomUUID(),situation:situation.trim(),outcome:outcome.trim(),kind,createdAt:Date.now()}
   try{saveConversation(entry);choose(entry);setResult(undefined);setNote('');setLine('');setDump('');setPushback('');hide(false);markSaved(false);setError('')}
   catch{setError('Could not save this conversation on this device.');return}
 }
 function reportBack(){
   if(!item||!result)return
   const updated={...item,report:{result,note:note.trim(),at:Date.now()}}
   try{saveConversation(updated);choose(updated);setError('')}
   catch{setError('Could not save your follow-up.')}
 }
 async function saveLine(){
   try{
     const db=await openNexus()
     try{await putRecord(db,'items',makeMemory('note',oneLine.trim(),'One line, then say it'))}finally{db.close()}
     markSaved(true)
   }catch{setError('Could not save your line to Drop.')}
 }
 return <section className={panel+' space-y-3'} aria-label="Your next conversation">
  <h2 className="text-lg font-semibold">What’s coming up?</h2>
  <form className="space-y-2" onSubmit={e=>{e.preventDefault();find()}}>
    <label className="block text-sm">Situation<textarea className={field} required maxLength={820} rows={2} value={situation} onChange={e=>setSituation(e.target.value)}/></label>
    <label className="block text-sm">What do you want to happen?<input className={field} required maxLength={380} value={outcome} onChange={e=>setOutcome(e.target.value)}/></label>
    <label className="block text-sm">Conversation type<select className={field} value={kind} onChange={e=>setKind(Number(e.target.value))}>{situations.map(([label],index)=><option value={index} key={label}>{label}</option>)}</select></label>
    <button className={button} disabled={!situation.trim()||!outcome.trim()}>Find a rehearsal</button>
  </form>
  {error&&<p role="alert" className="text-sm">{error}</p>}
  {item&&<>
   <div className="space-y-2 border-t border-border pt-3">
    <h3 className="font-medium">{item.situation}</h3><p className="text-sm text-muted">{item.outcome}</p>
    <Link to="/studio/flow?custom=1" state={{customConfig:rehearsal(item)}} className={button}>Open Rehearse</Link>
    <div className="flex flex-wrap gap-2">
      {situations[item.kind]?.slice(1).map(id=><Link key={id} className={secondary} to={(id.startsWith('negotiation-')?'/studio/flow':'/studio/train')+'?drill='+id}>{name(id)}</Link>)}
    </div>
   </div>
   <details><summary className="cursor-pointer py-2 font-medium">One line, then say it</summary>
      {!hidden&&<div className="space-y-2">
       <label className="block text-sm">Level<select className={field} value={prepLevel} onChange={e=>setPrepLevel(e.target.value)}>{["Beginner","Intermediate","Advanced"].map(level=><option key={level}>{level}</option>)}</select></label>
       <label className="block text-sm">Get your thoughts down<textarea className={field} rows={2} value={dump} onChange={e=>setDump(e.target.value)}/></label>
       <label className="block text-sm">Write the ask and reason in one sentence<textarea className={field} maxLength={500} value={oneLine} onChange={e=>{setLine(e.target.value);markSaved(false)}}/></label>
       {prepLevel!=='Beginner'&&<label className="block text-sm">What might they push back on, and what would you say?<textarea className={field} rows={2} value={pushback} onChange={e=>setPushback(e.target.value)}/></label>}
      </div>}
      <div className="my-2 flex flex-wrap gap-2"><button type="button" className={secondary} disabled={!oneLine.trim()} onClick={()=>hide(!hidden)}>{hidden?'Show your notes':'Hide notes and say it'}</button>
      <button type="button" className={secondary} disabled={!oneLine.trim()||saved} onClick={()=>void saveLine()}>{saved?'Saved to Drop':'Save the one line to Drop'}</button></div>
      {hidden&&<p className="text-sm">{prepLevel==='Advanced'?'Say it to two different listeners. Change the emphasis while keeping the facts.':prepLevel==='Intermediate'?'Say it in your own words, then answer the likely pushback.':'Say the ask and reason in your own words.'}</p>}
   </details>
   <div className="space-y-2 border-t border-border pt-3">
    <h3 className="font-semibold">How did it go?</h3>
    {item.report?<p className="text-sm">Self-reported · {item.report.result}{item.report.note?' · '+item.report.note:''}</p>:<>
      <label className="block text-sm">Did you get the outcome?<select className={field} value={result||''} onChange={e=>setResult(e.target.value as NonNullable<RealConversation['report']>['result'])}>
       <option value="">Choose an outcome</option>{['Yes','Partly','Not yet','Didn’t happen'].map(choice=><option key={choice}>{choice}</option>)}
      </select></label>
      <label className="block text-sm">Where did it get hard, or what did they misunderstand?<textarea className={field} rows={2} maxLength={800} value={note} onChange={e=>setNote(e.target.value)}/></label>
      <button type="button" className={secondary} disabled={!result} onClick={reportBack}>Save follow-up</button>
    </>}
    {item.report&&<><p className="text-sm">Try the weak spot again in another situation in a few days.</p><Link className={secondary} to="/studio/notes">Set a reminder in Drop</Link></>}
   </div>
  </>}
 </section>
}
