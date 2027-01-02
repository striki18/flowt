import {assessmentLabel,confirmedFillerCount,goalVerdict} from './assessment-display'
import {useEffect,useMemo,useState} from 'react'
import {Link} from 'react-router'
import {Icon,button,panel,dateKey} from './layout'
import {benchmarkState,benchmarkUrl} from './benchmark'
import {trackProgress} from './track-progress'
import {ComparisonGraph,NewWords} from './track-graphs'
import type {Result} from './services'
import {recommend} from './recommend'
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
 const [day,setDay]=useState(()=>new Date().toDateString())
 useEffect(()=>{
   const refresh=()=>setDay(new Date().toDateString())
   const timer=window.setInterval(refresh,60_000)
   window.addEventListener('focus',refresh)
   return ()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh)}
 },[])
 const {latest,latestPair,latestFeedback,daily,pairedSessions,coachedToday,today:todayCount,gaps,words}=useMemo(()=>trackProgress(spoken,new Date()),[spoken,day])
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
 return <div className="track-overview">
   <div className="track-main">
     <section className="settings-group track-section">
       <h2>Latest session</h2>
       {latest?<><Link className="track-session-link" to={sessionLink(latest)}>{latest.config.title} ›</Link>
         <p>{stamp(latest)} · {latest.config.track==='train'?'Drills':'Scenarios'}</p>
         <ComparisonGraph rows={latestPair}/>
         {latestFeedback&&<div className="space-y-1 text-sm">
           {latestFeedback.before&&<p><strong>First attempt</strong> · {latestFeedback.before}</p>}
           {latestFeedback.steps.map(({attempt,observation})=><p key={attempt}><strong>Attempt {attempt}</strong> · {observation}</p>)}
           <p><strong>Final attempt</strong> · {latestFeedback.note}</p>
         </div>}
         {!latestPair.length&&<p className="text-xs text-muted">Skill comparison unavailable for this session.</p>}
       </>:<p className="text-xs text-muted">Finish what you started to see your progress.</p>}
     </section>
     <section className="settings-group track-section">
       <h2>Today so far</h2>
       {todayCount>0&&<p>{todayCount} {todayCount===1?'session':'sessions'}{pairedSessions>0&&<> · {pairedSessions} first-to-final {pairedSessions===1?'comparison':'comparisons'}</>}</p>}
       <ComparisonGraph rows={daily} daily/>
       {coachedToday.length>0&&<ul className="space-y-2 text-sm" aria-label="Today’s retry feedback">
         {coachedToday.map(({row,before,note})=><li key={row.id}>
           <Link className="font-medium underline" to={sessionLink(row)}>{row.config.title}</Link>
           {before&&<p><strong>First</strong> · {before}</p>}
           <p><strong>Final</strong> · {note}</p>
         </li>)}
       </ul>}
       {!daily.length&&!coachedToday.length&&<p className="text-xs text-muted">{todayCount?'No comparable skill ratings or retry feedback today.':'Finish what you started to see your progress.'}</p>}
     </section>
     <section className="settings-group track-section">
       <h2>Gaps</h2>
       {gaps.length?<><p>Final attempts below 7/10 · last 7 days</p>
         <ul className="track-chart" aria-label="Recurring skill gaps">{gaps.map(({skill,count,total})=><li key={skill}>
           <div className="track-row-label"><strong>{skill}</strong><span>{count} of {total}</span></div>
           <div className="track-gap"><div aria-hidden="true" style={{width:`${100*count/total}%`}}/></div>
         </li>)}</ul>
       </>:<p>Gaps appear as assessed sessions accumulate.</p>}
     </section>
   </div>
   <aside className="track-side">
     <NewWords words={words}/>
     <nav className="settings-group" aria-label="Track details">
       <Link to={url+'history'}><Icon name="mic"/>Session history</Link>
       <Link to={url+'benchmark'}><Icon name="trend"/>Speaking check<small>{label}</small></Link>
       <Link to={url+'retention'}><Icon name="book"/>Review</Link>
       <Link to={url+'vocabulary'}><Icon name="book"/>Vocabulary</Link>
     </nav>
     <section className="settings-group track-section" aria-label="Practice activity">
       <div className="track-activity-title"><h2>Activity</h2><small>Last 13 weeks</small></div>
       <div className="track-heatmap">{cells.map(({key,count,intensity})=>count?<Link className="track-cell" data-level={intensity} key={key} aria-label={key+' · '+count+' sessions'} to={url+'history&day='+key}/>:<span className="track-cell" data-level={0} key={key} title={key}/>)}</div>
       <div className="track-legend">Less {Array.from({length:5},(_,level)=><span key={level} className="track-cell" data-level={level}/>)} More</div>
     </section>

   </aside>
 </div>
}
export function Report({sessions}:Rows){
 const {first,latest,prior}=benchmarkState(sessions)
 if(!latest)return null
 const rec=recommend(latest)
 return <><section className={panel}><h2 className="font-display text-2xl">Speaking check goals</h2><p className="my-2 text-sm">{stamp(latest)}</p>
 <GoalsTable latest={latest} columns={[{label:'Start',row:first},{label:'Prior',row:prior},{label:'Now',row:latest}]}/>
 {rec.weakest&&<Link className="mt-4 block font-medium underline" to={'/studio/train?drill='+rec.drill.id}>Next focus · {rec.drill.name}</Link>}</section>
 </>
}
export function Benchmarks({sessions}:Rows){
 const {all,series,latest}=benchmarkState(sessions)
 return <><h1 className="font-display text-3xl">Speaking check history</h1><Link className={button} to={benchmarkUrl}>{latest?'Start speaking check':'Start baseline'}</Link><Report sessions={sessions}/>{all.length!==series.length&&<p>Growth compares matching assessments only.</p>}<div className="settings-group">{all.slice().reverse().map(r=><Link key={r.id} to={url+'history&session='+r.id}>{stamp(r)} {r===all[0]?'· Baseline':r===latest?'· Latest':''}<span className="ml-auto">{assessmentLabel(r.score)}</span></Link>)}</div></>
}
