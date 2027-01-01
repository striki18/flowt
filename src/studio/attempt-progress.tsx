import {useState} from 'react'
import {Link} from 'react-router'
import {coachingTakes,scenarioSeconds} from '../../supabase/functions/flowt-api/coaching-rounds'
import {coachingCopy} from './assessment-display'
import {excluded} from './comparison'
import {takeRatings} from './track-progress'
import {cloud,getGeminiKey,type CoachingTakeReview,type Result} from './services'
import {useStudio,secondary} from './layout'
import {saveSession} from './practice-local'

export function AttemptProgress({result:original,sessions,fillers,showBest=false}:{result:Result;sessions:Result[];fillers?:number;showBest?:boolean}){
  const {update}=useStudio()
  const [recovered,setRecovered]=useState<Result>()
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const result=recovered?.id===original.id?recovered:original
  async function recover(){
    setBusy(true);setMessage('')
    try{
      const {result:updated}=await cloud.reviewAttempts(result.id)
      setRecovered(updated)
      update(workspace=>({...workspace,sessions:workspace.sessions.map(row=>row.id===updated.id?updated:row)}))
      void saveSession(updated).catch(()=>{})
    }catch(error){setMessage(error instanceof Error?error.message:'Review unavailable.')}
    finally{setBusy(false)}
  }
  if(result.config.benchmark)return null
  const byId=new Map(sessions.map(row=>[row.id,row]))
  const chain=[result]
  const seen=new Set([result.id])
  for(let parent=result.score.coachedFrom;parent&&!seen.has(parent);){
    const entry=byId.get(parent)
    if(!entry||excluded(parent))break
    chain.unshift(entry)
    seen.add(entry.id)
    parent=entry.score.coachedFrom
  }
  const rows=chain.flatMap((entry,round)=>{
    const takes:CoachingTakeReview[]=entry.score.coachingTakes??coachingTakes(entry.transcript,!!scenarioSeconds(entry.config))
    return takes.map((take,index)=>({entry,round,take,index}))
  })
  if(!rows.length)return null
  const last=rows.at(-1)!
  const group=rows.filter(row=>rows.length===chain.length||row.entry.id===last.entry.id&&row.take.prompt===last.take.prompt)
  const candidates=showBest&&!excluded(result.id)?group.map(row=>({
    row, ratings:takeRatings(row.entry,row.take)
  })).filter(({row},index)=>index===0||row.entry.score.model===result.score.model&&row.entry.score.rubricVersion===result.score.rubricVersion):[]
  const scored=candidates.slice(1).filter(item=>item.ratings.length)
  const shared=candidates[0]?.ratings.filter(rating=>scored.every(item=>item.ratings.some(r=>r.skill===rating.skill)))??[]
  const total=(item:typeof scored[number])=>shared.reduce((sum,skill)=>sum+(item.ratings.find(rating=>rating.skill===skill.skill)?.value??0),0)
  const best=shared.length&&scored.length?scored.reduce((leading,item)=>total(item)>total(leading)?item:leading).row:undefined
  let promptNumber=0
  let retries=0
  return <section className="my-4 border-y border-border py-3 text-sm" aria-label="Attempt progress">
    <h4 className="font-semibold">From first attempt to final</h4>
    <p className="mt-1 text-muted">{rows.length} {rows.length===1?'take':'takes'} captured</p>
    <ol className="mt-2 divide-y divide-border">
      {rows.map(({entry,round,take,index},i)=>{
        const newPrompt=round===0&&take.prompt>promptNumber
        if(newPrompt){promptNumber=take.prompt;retries=0}
        const label=i===0?'First attempt':newPrompt?'Next prompt':`Retry ${++retries}`
        const reviewed=take.note?coachingCopy(take.note,entry.id===result.id?fillers:undefined):''
        const advice=coachingCopy(take.advice,entry.id===result.id?fillers:undefined)
        const verdict=advice&&take.verdict
        const status=verdict==='applied'?'Applied':verdict==='partly-applied'?'Partly applied':verdict==='needs-practice'?'Needs another try':''
        return <li key={entry.id+'-'+index} className="py-2">
          <div className="flex items-baseline justify-between gap-3"><strong>{label}{i===rows.length-1&&i>0?' · Final':''}{best===rows[i]?' · Best retry':''}</strong>{status&&<span>{status}</span>}</div>
          {advice&&<p className="text-muted">{advice}</p>}
          <p>{reviewed||'No reliable comparison for this take.'}</p>
          {reviewed&&take.quote&&<p className="text-muted">“{take.quote}”</p>}
          {entry.id!==result.id&&<Link className="inline-flex min-h-11 items-center underline" to={'/studio/track?section=history&session='+encodeURIComponent(entry.id)}>Open attempt</Link>}
        </li>
      })}
    </ol>
    {rows.some(({entry,take})=>entry.id===result.id&&(!take.note||!take.ratings?.length||take.cue!==undefined&&!take.verdict))&&!!getGeminiKey()&&
      <button className={secondary} disabled={busy} onClick={()=>void recover()}>{busy?'Reviewing takes…':'Review captured takes'}</button>}
    {recovered?.id===result.id&&recovered.score.coaching&&<div className="mt-3 space-y-1"><strong>Try next</strong><p>{recovered.score.coaching.suggestion}</p>{recovered.score.coaching.why&&<p className="text-muted">{recovered.score.coaching.why}</p>}<p>“{recovered.score.coaching.example}”</p></div>}
    {message&&<p role="status" className="mt-2 text-muted">{message}</p>}
  </section>
}
