import {Link} from 'react-router'
import {coachingTakes,scenarioSeconds} from '../../supabase/functions/flowt-api/coaching-rounds'
import {coachingCopy} from './assessment-display'
import {excluded} from './comparison'
import type {CoachingTakeReview,Result} from './services'

export function AttemptProgress({result,sessions,fillers}:{result:Result;sessions:Result[];fillers?:number}){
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
          <div className="flex items-baseline justify-between gap-3"><strong>{label}{i===rows.length-1&&i>0?' · Final':''}</strong>{status&&<span>{status}</span>}</div>
          {advice&&<p className="text-muted">{advice}</p>}
          <p>{reviewed||'No reliable comparison for this take.'}</p>
          {reviewed&&take.quote&&<p className="text-muted">“{take.quote}”</p>}
          {entry.id!==result.id&&<Link className="inline-flex min-h-11 items-center underline" to={'/studio/track?section=history&session='+encodeURIComponent(entry.id)}>Open attempt</Link>}
        </li>
      })}
    </ol>
  </section>
}
