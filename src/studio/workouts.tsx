import {useCallback,useState} from 'react'
import {SoloPractice} from './solo'
import {panel,secondary} from './layout'
import type {Result} from './services'
import {samePracticeConditions,validScoredAttempt} from './comparison'

const rounds=[
  ['Make the case','State your idea, a reason and a concrete example.',60],
  ['Compress it','Keep the central claim and the most useful detail.',15],
  ['Drop the jargon','Explain it using everyday language.',30],
  ['Win trust','Your listener doubts the benefit. Acknowledge the doubt and explain the trade-off.',45],
  ['Recover','You get interrupted with “Why should I care?” Pick up from there.',20],
  ['Tell a story','Show the problem, the turning point and what changed.',60],
] as const

export function Remix({onRecording}:{onRecording:(value:boolean)=>void}){
  const [message,setMessage]=useState('Explain a change that would make your day easier.')
  const [audience,setAudience]=useState('a complete stranger')
  const [round,setRound]=useState(0)
  const [busy,setBusy]=useState(false)
  const recording=useCallback((value:boolean)=>{setBusy(value);onRecording(value)},[onRecording])
  const [recorded,setRecorded]=useState(false)
  const [name,prompt,seconds]=rounds[round]
  function change(index:number){setRound(index);setRecorded(false)}
  return <details className={panel}>
    <summary className="cursor-pointer font-medium">Remix · One message, six deliveries</summary>
    <div className="mt-4 space-y-3 text-sm">
      <label className="block">Your message or scenario
        <textarea disabled={busy} className="mt-1 w-full rounded-xl border border-border bg-background p-3" value={message} onChange={e=>{setMessage(e.target.value);change(0)}}/>
      </label>
      <label className="block">Audience
        <select disabled={busy} className="ml-2 max-w-full rounded-xl border border-border bg-background p-2" value={audience} onChange={e=>{setAudience(e.target.value);setRecorded(false)}}>
          {['a complete stranger','a ten-year-old','a CEO','a sceptical customer','a technical expert'].map(a=><option key={a}>{a}</option>)}
        </select>
      </label>
      <h3 className="font-semibold">Round {round+1} of 6 · {name}</h3>
      <p>{prompt} · {seconds}s</p>
      <SoloPractice key={round} label="Record this round" title={'Remix · '+name} seconds={seconds} disabled={!message.trim()}
        prompt={message+' Speak to '+audience+'. '+prompt} onRecording={recording} onSaved={()=>setRecorded(true)}/>
      {recorded&&<p>Listen back. Did you preserve the key fact and avoid adding unsupported claims?</p>}
      <div className="flex gap-2">
        <button className={secondary} disabled={busy||round===0} onClick={()=>change(round-1)}>Previous round</button>
        <button className={secondary} disabled={busy||!message.trim()} onClick={()=>change((round+1)%6)}>{round===5?'Start again':'Next round'}</button>
      </div>
    </div>
  </details>
}

function evidenceIndex(result:Result,skill:Result['score']['skills'][number]){
  return result.transcript.findIndex(turn=>turn.speaker==='user'&&skill.evidence?.some(quote=>
    quote.trim().length>=3&&turn.text.toLowerCase().includes(quote.trim().toLowerCase())))
}
export function Replay({result}:{result:Result}){
  const [retry,setRetry]=useState(false)
  if(!validScoredAttempt(result))return null
  const skill=[...result.score.skills].filter(s=>s.value<7&&s.correction&&evidenceIndex(result,s)>=0).sort((a,b)=>a.value-b.value)[0]
  if(!skill)return null
  const index=evidenceIndex(result,skill)
  const prompt=result.transcript.slice(0,index).reverse().find(t=>t.speaker==='coach')?.text||result.config.prompts[0]
  if(!prompt)return null
  return <details className="mt-4 rounded-xl border border-border p-3 text-sm">
    <summary className="cursor-pointer font-medium">Replay · Retry this moment</summary>
    <p className="mt-3 font-medium">{prompt}</p>
    <blockquote className="my-3 border-l-2 border-primary pl-3">“{result.transcript[index].text}”</blockquote>
    <p>{skill.issue||skill.name} · {skill.correction}</p>
    <SoloPractice label="Record a revised answer" prompt={prompt} title={'Replay · '+skill.name} onSaved={()=>setRetry(true)}/>
    {retry&&<p className="mt-2">Compare the recording with your original words above. What changed? A retry does not replace your assessment.</p>}
  </details>
}

export function SpeechPatterns({sessions}:{sessions:Result[]}){
  const latest=sessions.find(r=>validScoredAttempt(r)&&!r.config.benchmark)
  if(!latest)return null
  const group=sessions.filter(r=>samePracticeConditions(latest,r)).slice(0,6)
  if(group.length<3)return null
  const observed=latest.score.skills.flatMap(skill=>{
    const measured=group.filter(r=>r.score.skills.some(s=>s.name===skill.name&&evidenceIndex(r,s)>=0))
    const low=measured.filter(r=>r.score.skills.some(s=>s.name===skill.name&&s.value<7&&evidenceIndex(r,s)>=0))
    if(measured.length<3||low.length<2)return []
    return [{skill:skill.name,total:measured.length,low:low.length}]
  })
  if(!observed.length)return null
  return <section className={panel}><h2 className="font-semibold">Recurring patterns · {latest.config.title}</h2>
    <p className="mt-2 text-xs text-muted">Up to six comparable attempts with matching transcript evidence.</p>
    {observed.map(row=><p key={row.skill} className="mt-2 text-sm">{row.skill} was below 7/10 in {row.low} of {row.total} observed attempts.</p>)}
  </section>
}
