import {useState} from 'react'
import {Link} from 'react-router'
import {button,secondary,panel} from './layout'
import {drills} from './catalog'
import {makeMemory,openNexus,putRecord} from './nexus-store'
import {recentConversations,saveConversation,situations,type RealConversation} from './real-conversation'
import type {SessionConfig} from './services'

const field='mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-base'
const name=(id:string)=>drills.find(drill=>drill.id===id)?.name||id
export function ConversationEntry({previous,disabled,start}:{previous?:SessionConfig;disabled:boolean;start:(config:SessionConfig)=>void}){
 const [item,choose]=useState(()=>recentConversations()[0])
 const [situation,setSituation]=useState(()=>previous?.context.replace(/^Situation: /,'').split('\nIntended outcome: ')[0]??'')
 const [outcome,setOutcome]=useState(()=>previous?.context.split('\nIntended outcome: ')[1]??'')
 const [kind,setKind]=useState(0)
 const [level,setLevel]=useState<NonNullable<SessionConfig['level']>>(previous?.level??'beginner')
 const [consent,setConsent]=useState(false)
 const [error,setError]=useState('')
 const [note,setNote]=useState('')
 const [result,setResult]=useState<NonNullable<RealConversation['report']>['result']>()
 const [oneLine,setLine]=useState('')
 const [dump,setDump]=useState('')
 const [pushback,setPushback]=useState('')
 const [prepLevel,setPrepLevel]=useState('Beginner')
 const [hidden,hide]=useState(false)
 const [saved,markSaved]=useState(false)
 function begin(){
   const context=situation.trim()
   if(context.length<10||disabled||!consent)return
   const goal=outcome.trim()
   const entry=item?.situation===context&&item.outcome===goal&&item.kind===kind?item:
     {id:crypto.randomUUID(),situation:context,outcome:goal,kind,createdAt:Date.now()}
   try{saveConversation(entry);choose(entry);if(entry!==item){setResult(undefined);setNote('')}setError('')}
   catch{setError('The follow-up could not be saved on this device.')}
   const prompt=previous?.context===context&&!goal?context:'Situation: '+context+(goal?'\nIntended outcome: '+goal:'')
   start({track:'train',itemId:'custom-conversation',title:'Conversation rehearsal',subtitle:'Custom roleplay',
     level,other:'Counterpart',context:prompt,prompts:['Open the exchange in character.']})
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
 return <details className={panel} open={previous?true:undefined}>
  <summary className="cursor-pointer font-medium">Conversation setup</summary>
  <div className="mt-3 space-y-3">
  <form className="space-y-2" onSubmit={e=>{e.preventDefault();begin()}}>
    <label className="block text-sm">Situation<textarea aria-label="Conversation situation" className={field} required maxLength={1500} rows={2} value={situation} onChange={e=>{setSituation(e.target.value);setConsent(false)}}/></label>
    <label className="block text-sm">Intended outcome <span className="text-muted">· Optional</span><input className={field} maxLength={380} value={outcome} onChange={e=>{setOutcome(e.target.value);setConsent(false)}}/></label>
    <label className="block text-sm">Conversation type<select className={field} value={kind} onChange={e=>setKind(Number(e.target.value))}>{situations.map(([label],index)=><option value={index} key={label}>{label}</option>)}</select></label>
    <label className="block text-sm">Conversation pressure<select className={field} value={level} onChange={e=>setLevel(e.target.value as typeof level)}>
      <option value="beginner">Supportive</option><option value="intermediate">Sceptical</option><option value="advanced">Under pressure</option>
    </select></label>
    <label className="block text-sm"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Allow online AI processing. Others in this workspace can see the saved scenario and transcript.</label>
    <p className="text-sm text-muted">Use fictional names and omit sensitive details.</p>
    <button className={button} disabled={disabled||situation.trim().length<10||!consent}>Start rehearsal</button>
  </form>
  {error&&<p role="alert" className="text-sm">{error}</p>}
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
   {item&&<details className="space-y-2 border-t border-border pt-3">
    <summary className="cursor-pointer font-semibold">How did it go? <span className="text-sm font-normal text-muted">· Optional</span></summary>
    <p className="text-sm">{item.situation}</p>{item.outcome&&<p className="text-sm text-muted">{item.outcome}</p>}
    {item.report?<p className="text-sm">Self-reported · {item.report.result}{item.report.note?' · '+item.report.note:''}</p>:<>
      <label className="block text-sm">{item.outcome?'Did you get the outcome?':'Were you satisfied with how it went?'}<select className={field} value={result||''} onChange={e=>setResult(e.target.value as NonNullable<RealConversation['report']>['result'])}>
       <option value="">Choose an outcome</option>{['Yes','Partly','Not yet','Didn’t happen'].map(choice=><option key={choice}>{choice}</option>)}
      </select></label>
      <label className="block text-sm">Where did it get hard, or what did they misunderstand?<textarea className={field} rows={2} maxLength={800} value={note} onChange={e=>setNote(e.target.value)}/></label>
      <button type="button" className={secondary} disabled={!result} onClick={reportBack}>Save follow-up</button>
    </>}
    {item.report&&<><p className="text-sm">Try the weak spot again in another situation in a few days.</p><Link className={secondary} to="/studio/notes">Set a reminder in Drop</Link></>}
   </details>}
   {item&&<details><summary className="cursor-pointer py-2">Related drills</summary>
     <div className="flex flex-wrap gap-2">
       {situations[item.kind]?.slice(1).map(id=><Link key={id} className={secondary} to={'/studio/train?drill='+id}>{name(id)}</Link>)}
     </div>
   </details>}
  </div>
 </details>
}
