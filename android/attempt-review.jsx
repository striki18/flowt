import React from 'react'
import {Link,useNavigate} from 'react-router'
import {repeatPracticePath} from '../src/studio/retention'
import {excluded} from '../src/studio/comparison'
import {read,checking,useChecks} from './phone-evidence.jsx'
import {attemptMetrics,reviewMoment,sameRetryPrompt} from './attempt-metrics.mjs'
import {confirmedFillerCount} from '../src/studio/assessment-display'

const action='inline-flex min-h-11 items-center rounded-xl border border-border px-3 font-medium'
const time=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')
const stops=new WeakMap()
export function playMoment(audio,start,end){
  if(!audio)return
  if(stops.has(audio))audio.removeEventListener('timeupdate',stops.get(audio))
  const stop=()=>{
    if(audio.currentTime<end)return
    audio.pause()
    audio.removeEventListener('timeupdate',stop)
    stops.delete(audio)
  }
  stops.set(audio,stop)
  audio.addEventListener('timeupdate',stop)
  audio.currentTime=start
  void audio.play().catch(()=>{})
}

export function AttemptReview({row,sessions,repeat,replay,retryFrom,beforeRetry,feedbackPlaying}){
  const navigate=useNavigate()
  useChecks()
  const measured=read(row)
  const moment=reviewMoment(row,measured,Boolean(replay))
  const paired=retryFrom&&!excluded(retryFrom.id)&&sameRetryPrompt(retryFrom,row,true)
  const previous=excluded(row.id)?undefined:paired?retryFrom:sessions
    .filter(prior=>!excluded(prior.id)&&sameRetryPrompt(prior,row))
    .sort((a,b)=>b.finishedAt-a.finishedAt)[0]
  const before=previous&&attemptMetrics(previous,read(previous))
  const now=attemptMetrics(row,measured)
  const reviewed=now.fills===undefined?confirmedFillerCount(row.score):undefined
  const play=()=>{
    const range=measured?.windows?.find(w=>w.start<=moment.at&&w.end>moment.at)
    const start=Math.max(range?.start??0,moment.at-800)/1000
    const end=Math.min(range?.end??Infinity,Math.max(start*1000+1000,moment.end+900))/1000
    if(replay)replay(start,end)
    else window.dispatchEvent(new CustomEvent('flowt:seek',{detail:{id:row.id,time:start,end}}))
  }
  const metrics=[
    ['Confirmed um / uh', 'fills'],
    ['Pace with pauses (words/min)', 'pace'],
    ['Pauses ≥1.8s', 'pauses']
  ]
  return <section className="my-4 rounded-xl border border-border p-3 text-sm" aria-label="Review and retry">
    <h4 className="font-semibold">Review and retry</h4>
    {moment?<button className={action+' mt-2'} onClick={play}>Hear {time(moment.at)} · {moment.label}</button>:
      <p className="mt-2 text-muted" role="status">{checking(row)?'Checking your recording…':'No verified replay point yet.'}</p>}
    {moment?.correction&&<p className="my-2">{moment.correction}</p>}
    {repeat?<button className={action+' bg-primary text-white'} disabled={feedbackPlaying} onClick={()=>{
      const start=()=>repeat(row.config)
      if(beforeRetry)beforeRetry(start);else start()
    }}>Retry this exercise</button>:
      <Link className={action} to={repeatPracticePath(row.config)}
        state={{repeatId:row.id,reviewRetry:true,customConfig:row.config.itemId==='custom-conversation'?row.config:undefined}}
        onClick={beforeRetry?event=>{event.preventDefault();beforeRetry(()=>navigate(repeatPracticePath(row.config),{state:{repeatId:row.id,reviewRetry:true,
          customConfig:row.config.itemId==='custom-conversation'?row.config:undefined}}))}:undefined}>Retry this exercise</Link>}
    <details className="mt-2"><summary className="cursor-pointer py-2">Speech measurements</summary>
    <table className="w-full text-left">
      <thead><tr><th scope="col" className="sr-only">Measurement</th>{previous&&<th scope="col">Previous</th>}<th scope="col">This try</th></tr></thead>
      <tbody>{metrics.map(([label,key])=><tr key={key}>
        <th scope="row" className="py-1 font-normal">{label}</th>
        {previous&&<td>{key==='fills'&&before[key]===0?'None confirmed':before[key]??'—'}</td>}<td>{key==='fills'&&now[key]===0?'None confirmed':now[key]??'—'}</td>
      </tr>)}</tbody>
    </table>
    {reviewed!==undefined&&<p className="mt-1 text-xs text-muted">The two server audio reviews found {reviewed} {reviewed===1?'filler':'fillers'}. The phone hasn’t confirmed the count for progress.</p>}
    {row.score.coverage?.fillersVerified===undefined&&now.fills>0&&measured?.words&&!measured.words.consistent&&
      <p className="mt-1 text-xs text-muted">Both audio checks agree. The on-device transcript disagrees, so this count is excluded from adaptive practice.</p>}
    {row.score.coverage?.fillersVerified===undefined&&now.fills>0&&!measured?.words&&
      <p className="mt-1 text-xs text-muted">Both audio checks agree. The on-device transcript check is unavailable, so this count is excluded from adaptive practice.</p>}
    <p className="mt-1 text-xs text-muted">A dash means the recording did not verify that measurement.</p>
    </details>
  </section>
}
