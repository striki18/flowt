import {useEffect,useState} from 'react'
import {putReview,readReviews} from './practice-local'
import type {WordGoal} from './retention'
import type {Comparison,NewWord} from './track-progress'

const format=(n:number)=>new Intl.NumberFormat(undefined,{maximumFractionDigits:1}).format(n)

export function ComparisonGraph({rows,daily=false}:{rows:Comparison[];daily?:boolean}){
 if(!rows.length)return <p>Paired measurements appear after a comparable retry.</p>
 return <div className="track-comparison">
  <p className="track-keys"><span>First attempt</span><span>Final attempt</span></p>
  <ul className="track-chart" aria-label={daily?'Today’s skill comparison':'Session skill comparison'}>
    {rows.map(({skill,first,final,count})=>{
      const points=skill!=='Speaking rate'&&skill!=='Pauses per minute'
      const scale=points?10:Math.max(first,final,1)
      const suffix=points?'/10':skill==='Speaking rate'?' wpm':'/min'
      const change=Number((final-first).toFixed(1))
      return <li key={skill}>
        <div className="track-row-label"><strong>{skill}</strong><span>{daily?`${count} ${count===1?'session':'sessions'} · `:''}{change>0?'+':''}{format(change)}{points?' pts':suffix}</span></div>
        <div className="track-bars">
          <div><span aria-hidden="true" style={{width:`${100*first/scale}%`}}/><small aria-label={`First attempt ${format(first)}${suffix}`}>{format(first)}{suffix}</small></div>
          <div><span aria-hidden="true" style={{width:`${100*final/scale}%`}}/><small aria-label={`Final attempt ${format(final)}${suffix}`}>{format(final)}{suffix}</small></div>
        </div>
      </li>
    })}
  </ul>
 </div>
}

export function NewWords({words}:{words:NewWord[]}){
 const [saved,setSaved]=useState<Set<string>>(new Set())
 const [failed,setFailed]=useState(false)
 const [retry,retrySave]=useState(0)
 useEffect(()=>{
  if(!words.length)return
  let active=true
  async function add(){
    const existing=await readReviews<WordGoal>()
    const done=new Set<string>()
    for(const word of words){
      if(!active)return
      const prior=existing.find(entry=>entry.kind==='word'&&entry.phrase.toLowerCase().trim()===word.term.toLowerCase().trim())
      const entry:WordGoal={
        ...(prior??{id:'spoken-word:'+word.key,kind:'word' as const,phrase:word.term,at:word.at,due:word.at,passes:0,source:word.source}),
        meaning:prior?.meaning||word.meaning,context:prior?.context||word.quote
      }
      if(!prior||!prior.meaning||!prior.context)await putReview(entry)
      if(!prior?.retired)done.add(word.key)
    }
    if(active){setSaved(done);setFailed(false)}
  }
  void add().catch(()=>{if(active)setFailed(true)})
  return ()=>{active=false}
 },[words,retry])
 return <section className="settings-group track-section">
   <h2>New words used today</h2>
   {words.length?<ul className="track-words">{words.map(word=><li key={word.key}>
     <strong>{word.term}</strong><p>{word.meaning}</p><blockquote>“{word.quote}”</blockquote>
     {saved.has(word.key)&&<small>Added to vocabulary</small>}
   </li>)}</ul>:<p>New words and phrases appear here after they’re used in a reviewed session.</p>}
   {failed&&<button type="button" className="mt-2 underline" onClick={()=>retrySave(n=>n+1)}>Retry vocabulary save</button>}
 </section>
}
