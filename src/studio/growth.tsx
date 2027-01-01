import {assessmentLabel,coachingCopy,confirmedFillerCount,goalVerdict} from './assessment-display'
import {useState} from 'react'
import {Link} from 'react-router'
import {Icon,button,panel,dateKey} from './layout'
import {benchmarkState,benchmarkUrl} from './benchmark'
import {RecordingPlayer} from './practice'
import {trackProgress} from './track-progress'
import {recentConversations} from './real-conversation'
import type {Result} from './services'
import {recommend} from './recommend'
import {onPhone} from './phone-reminders'
import './growth.css'
import './track-overview.css'
type Rows={sessions:Result[]}
const url='/studio/track?section='
const stamp=(r:Result)=>new Date(r.finishedAt).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})
function GoalsTable({latest,columns}:{latest:Result;columns:{label:string,row?:Result}[]}){
 const goals=latest.score.goals||[]
 if(!goals.length)return <p className="text-sm text-muted">Goals · Unverified</p>
 return <table className="w-full text-left text-sm">
 <thead><tr><th>Goal</th>{columns.map(({label})=><th key={label}>{label}</th>)}</tr></thead>
 <tbody>{goals.map(({label})=><tr key={label} className="border-t border-border">
 <th scope="row" className="py-2 font-normal">{label}</th>{columns.map(({label:column,row})=><td key={column}>{row?goalVerdict(row.score.goals?.find(g=>g.label===label),confirmedFillerCount(row.score)):'—'}</td>)}</tr>)}</tbody>
 </table>
}
export function Growth({sessions,spoken}:Rows&{spoken:Result[]}){
 const {label}=benchmarkState(sessions)
 const {met,retry,held}=trackProgress(sessions)
 const latest=[...spoken].sort((left,right)=>right.finishedAt-left.finishedAt)[0]
 const report=recentConversations().find(item=>item.report)
 const today=new Date()
 const monday=new Date(today.getFullYear(),today.getMonth(),today.getDate()-((today.getDay()+6)%7))
 const counts=new Map<string,number>()
 for(const row of spoken){
   const key=dateKey(new Date(row.finishedAt))
   counts.set(key,(counts.get(key)||0)+1)
 }
 const cells=Array.from({length:91},(_,i)=>{
   const date=new Date(monday.getFullYear(),monday.getMonth(),monday.getDate()-84+i)
   const key=dateKey(date),count=counts.get(key)||0
   return {key,count,intensity:date>today||!count?0:count<=2?1:count<=4?2:count<=7?3:4}
 })
 const sessionLink=(row:Result)=>url+'history&session='+encodeURIComponent(row.id)
 return <div className="track-overview" data-phone-track={onPhone||undefined}>
   <section className="settings-group track-summary" aria-label="Speaking progress">
   <div className="track-section track-hero"><h2>Latest session</h2>
     {latest?<><p className="track-change">{latest.config.title}</p>
       <p>{stamp(latest)} · {latest.config.track==='train'?'Practice':'Apply'}</p>
       {met?.row.id===latest.id&&<ul className="track-changes">{met.goals.slice(0,3).map(goal=><li key={goal.label}>{goal.label} · Met</li>)}</ul>}
       <p>{coachingCopy(latest.score.feedback,confirmedFillerCount(latest.score))}</p>
     </>:<p>Your completed sessions will appear here.</p>}
   </div>
   <div className="track-section"><h2>Improved on retry</h2>
     {retry?<><p>{retry.row.config.title} · {stamp(retry.row)}</p>
       {onPhone?<div className="track-retry-pair">
         <div><small>Earlier attempt</small><strong>{retry.before}<span> / {retry.total}</span></strong></div>
         <div><small>Retry</small><strong>{retry.after}<span> / {retry.total}</span></strong></div>
         <span className="track-pair-label">Verified goals met</span>
       </div>:<p className="track-change">{retry.before} of {retry.total} → {retry.after} of {retry.total} goals met</p>}
       <ul className="track-changes">{retry.gains.map(goal=><li key={goal.label}>
         <strong>{goal.label}</strong><small className="track-badge">Not yet → Met</small>
         {goal.note&&<p>{goal.note}</p>}
       </li>)}
       {retry.slipped.map(goal=><li key={goal.label}><strong>{goal.label}</strong><small>Met → Not yet</small></li>)}</ul>
       <div className="track-comparison-links"><Link to={sessionLink(retry.prior)}>Earlier attempt</Link><Link to={sessionLink(retry.row)}>Retry</Link></div>
     </>:<p>Changes appear after two comparable attempts with verified goals.</p>}
   </div>
   <div className="track-section"><h2>{onPhone?'Held up later':'Stuck later'}</h2>
     {held?<><Link to={sessionLink(held.row)} className="track-goal">{held.label} ›</Link>
       <p>Verified again {Math.floor((held.row.finishedAt-held.from)/86400000)} days later · {held.row.config.title}</p>
     </>:<p>No delayed match yet.</p>}
   </div>
   {report&&<div className="track-section"><h2>Real conversation</h2><div className="track-goal">{report.outcome}</div><p>Self-reported · {report.report?.result}</p>{report.report?.note&&<p>{report.report.note}</p>}</div>}
   <div className="track-section"><Link to={url+'history'}>View session history ›</Link></div>
   </section>
   <aside className="track-side">
     <section className="settings-group track-section" aria-label="Practice activity">
       <div className="track-activity-title"><h2>Activity</h2><small>Last 13 weeks</small></div>
       <div className="track-heatmap">{cells.map(({key,count,intensity})=>count?<Link className="track-cell" data-level={intensity} key={key} aria-label={key+' · '+count+' sessions'} to={url+'history&day='+key}/>:<span className="track-cell" data-level={0} key={key} title={key}/>)}</div>
       <div className="track-legend">Less {Array.from({length:5},(_,level)=><span key={level} className="track-cell" data-level={level}/>)} More</div>
     </section>
     <nav className="settings-group" aria-label="Track details"><Link to={url+'benchmark'}><Icon name="trend"/>Speaking benchmark<small>{label}</small></Link><Link to={url+'retention'}><Icon name="book"/>Retention reviews</Link></nav>
   </aside>
 </div>
}
export function Report({sessions}:Rows){
 const {first,latest,prior}=benchmarkState(sessions)
 if(!latest)return null
 const rec=recommend(latest)
 return <><section className={panel}><h2 className="font-display text-2xl">Benchmark goals</h2><p className="my-2 text-sm">{stamp(latest)}</p>
 <GoalsTable latest={latest} columns={[{label:'Start',row:first},{label:'Prior',row:prior},{label:'Now',row:latest}]}/>
 {rec.weakest&&<Link className="mt-4 block font-medium underline" to={'/studio/train?drill='+rec.drill.id}>Next focus · {rec.drill.name}</Link>}</section>
 <Link className="return-link" to={url+'benchmark&compare=1'}>Compare recordings ›</Link></>
}
export function Benchmarks({sessions,compare}:Rows&{compare:boolean}){
 const {all,series,latest}=benchmarkState(sessions)
 const clips=series.filter(r=>r.recording)
 const [choice,select]=useState(['',''])
 if(compare)return <><Link to={url+'benchmark'}>‹ Benchmark history</Link><h2 className="font-display text-3xl">Compare recordings</h2>{clips.length<2?<p>Two saved, comparable recordings are needed.</p>:[0,1].map(i=>{
 const row=clips.find(r=>r.id===choice[i])??(i?clips.at(-1)!:clips[0])
 return <section className={panel} key={i} onPlayCapture={e=>document.querySelectorAll('audio').forEach(a=>{if(a!==e.target)a.pause()})}><select className="w-full bg-card" aria-label={'Recording '+(i+1)} value={row.id} onChange={e=>select(choice.map((v,n)=>n===i?e.target.value:v))}>{clips.map(r=><option key={r.id} value={r.id}>{new Date(r.finishedAt).toLocaleString()}</option>)}</select><p className="my-2 text-sm">{row.config.prompts[0]}</p><RecordingPlayer key={row.id} id={row.id} transcript={row.transcript}/></section>})}</>
 return <><h1 className="font-display text-3xl">Benchmark history</h1><Link className={button} to={benchmarkUrl}>{latest?'Take benchmark':'Start baseline'}</Link><Report sessions={sessions}/>{all.length!==series.length&&<p>Growth compares matching assessments only.</p>}<div className="settings-group">{all.slice().reverse().map(r=><Link key={r.id} to={url+'history&session='+r.id}>{stamp(r)} {r===all[0]?'· Baseline':r===latest?'· Latest':''}<span className="ml-auto">{assessmentLabel(r.score)}</span></Link>)}</div></>
}
