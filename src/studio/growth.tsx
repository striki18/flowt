import {ReportLine,ReportSlides} from './report-charts'
import {sessionReview} from './session-review'
import {excluded,learnable} from './comparison'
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
const verifiedFillersForTrack=(row:Result)=>confirmedFillerCount(row.score)
const formatDuration=(seconds:number)=>{
 const minutes=Math.round(seconds/60)
 return minutes>=60?`${Math.floor(minutes/60)}h ${minutes%60}m`:minutes?`${minutes}m`:`${Math.round(seconds)}s`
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
 const {latest,latestPair,daily,today:todayCount,words}=useMemo(()=>trackProgress(spoken,new Date()),[spoken,day])
 const today=new Date()
 const start=new Date(today.getFullYear(),today.getMonth(),today.getDate()-29)
 const recent=spoken.filter(row=>row.finishedAt>=+start&&row.finishedAt<=+today&&!row.config.benchmark&&!excluded(row.id))
 const verified=recent.filter(learnable)
 const outcomes=recent.map(row=>({row,goals:sessionReview(row,[],verifiedFillersForTrack).rows}))
 const groups=new Map<string,{title:string;met:number;total:number}>()
 const observations=new Map<string,{name:string;met:number;gap:number;metExample?:Result;gapExample?:Result}>()
 for(const {row,goals} of outcomes){
   const reviewed=goals.filter(goal=>goal.verdict!=='Unverified')
   if(!reviewed.length)continue
   const id=row.config.itemId
   const title=row.config.mode&&row.config.track==='flow'?'Sales calls':row.config.title
   const family=row.config.mode&&row.config.track==='flow'?'sales-calls':id
   const group=groups.get(family)??{title,met:0,total:0}
   group.total++
   if(reviewed.length===goals.length&&reviewed.every(goal=>goal.verdict==='Met'))group.met++
   groups.set(family,group)
   for(const {goal,verdict} of reviewed){
     const key=goal.label.trim().toLowerCase()
     const entry=observations.get(key)??{name:goal.label,met:0,gap:0}
     if(verdict==='Met'){entry.met++;entry.metExample=row}
     else{entry.gap++;entry.gapExample=row}
     observations.set(key,entry)
   }
 }
 const drillRows=[...groups.values()].sort((a,b)=>b.total-a.total).slice(0,5)
 const byFrequency=(field:'met'|'gap')=>[...observations.values()].filter(item=>item[field]>1)
   .sort((a,b)=>b[field]-a[field]).slice(0,2)
 const strengths=byFrequency('met')
 const gaps=byFrequency('gap')
 const linked=new Set(spoken.filter(row=>!excluded(row.id)).flatMap(row=>row.score.coachedFrom?[row.id]:[]))
 const cohorts=new Map<string,{label:string;points:{label:string;value:number;at:number}[]}>()
 for(const row of verified){
   if(linked.has(row.id))continue
   const analytics=row.score.analytics
   const count=verifiedFillersForTrack(row)
   if(count===undefined||analytics?.source!=='recording-estimate'||analytics.words<20)continue
   const c=row.config
   const key=JSON.stringify([c.track,c.itemId,c.mode,c.scenarioId,c.scenarioVersion,c.level,c.salesTier,c.context,c.prompts,row.score.model,row.score.rubricVersion])
   const set=cohorts.get(key)??{label:c.title,points:[]}
   const date=new Date(row.finishedAt)
   set.points.push({label:date.toLocaleDateString(undefined,{month:'short',day:'numeric'})+' · '+date.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'}),value:Number((count*100/analytics.words).toFixed(1)),at:row.finishedAt})
   cohorts.set(key,set)
 }
 const cohort=[...cohorts.values()].filter(entry=>entry.points.length>=2).sort((a,b)=>b.points.length-a.points.length)[0]
 const points=cohort?.points.sort((a,b)=>a.at-b.at).slice(-6)??[]
 const next=verified.slice().sort((a,b)=>b.finishedAt-a.finishedAt).map(recommend).find(entry=>entry.weakest)
 const total=recent.reduce((sum,row)=>sum+row.duration,0)
 const groupsByWeek=Array.from({length:4},()=>0)
 for(const row of recent){
   const age=Math.floor((+today-row.finishedAt)/86400000)
   groupsByWeek[3-Math.min(3,Math.max(0,Math.floor(age/7)))]+=row.duration
 }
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
 return <div className="report-stack track-dashboard">
   <div className="track-title"><div><h1>Track</h1><p>Communication progress</p></div><span className="track-period">Last 30 days</span></div>
   <ReportSlides label="Track charts" slides={[
     {label:'Speaking trends',content:<><h3>Verified fillers</h3><p className="text-xs text-muted">Per 100 learner words · comparable first takes</p>
       {cohort?<><p className="mt-2 text-sm font-semibold">{points[0].value} → {points.at(-1)?.value}</p><ReportLine points={points.map(({value},i)=>({label:'Take '+(i+1),value}))} label="Verified filler rate"/>
         <p className="mt-2 text-xs text-muted">{cohort.label} · {points.length} included · {cohort.points.length} comparable sessions</p></>:
         <p className="mt-3 text-sm text-muted">A trend appears once two comparable first takes have verified filler and word counts.</p>}</>},
     {label:'By drill',content:<><h3>By drill</h3><p className="text-xs text-muted">Sessions that met the exercise’s own goals</p>
       {drillRows.length?<ul className="report-stat-list">{drillRows.map(row=><li key={row.title}><strong>{row.title}</strong><span>{row.met} / {row.total}</span>
         <span className="report-bar" role="img" aria-label={row.met+' of '+row.total+' sessions met all goals'}><i style={{width:100*row.met/row.total+'%'}}/></span>
       </li>)}</ul>:<p className="mt-3 text-sm text-muted">Reviewed sessions appear here.</p>}</>},
     {label:'Activity',content:<><h3>Practice time</h3><p className="mt-1 font-semibold">{formatDuration(total)} total</p>
       {total>0&&<div className="report-week-bars" aria-label="Practice time by week">{groupsByWeek.map((seconds,index)=><span key={index}>
         <i style={{height:Math.round(52*seconds/Math.max(1,...groupsByWeek))+'px'}}/>{formatDuration(seconds)}</span>)}</div>}
       <div className="report-activity"><div><strong>{recent.length}</strong>Sessions</div><div><strong>{verified.length}</strong>With verified data</div><div><strong>{new Set(recent.map(row=>row.config.itemId)).size}</strong>Drills used</div></div>
       <details className="mt-3"><summary className="cursor-pointer text-sm">Activity by day</summary>
         <div className="track-heatmap mt-2">{cells.map(({key,count,intensity})=>count?<Link className="track-cell" data-level={intensity} key={key} aria-label={key+' · '+count+' sessions'} to={url+'history&day='+key}/>:<span className="track-cell" data-level={0} key={key} title={key}/>)}</div>
         <div className="track-legend">Less {Array.from({length:5},(_,level)=><span key={level} className="track-cell" data-level={level}/>)} More</div></details></>}
   ]}/>
   <div className="settings-group track-insight">
     <details className="p-3 text-sm"><summary className="cursor-pointer font-medium">Strengths</summary>
       {strengths.length?strengths.map(item=><p className="mt-2" key={item.name}>{item.name} · {item.met} sessions{item.metExample&&<> · <Link className="underline" to={sessionLink(item.metExample)}>See evidence</Link></>}</p>):<p className="mt-2 text-muted">Repeated strengths appear as you practise.</p>}</details>
     <details className="border-t border-border p-3 text-sm"><summary className="cursor-pointer font-medium">Gaps</summary>
       {gaps.length?gaps.map(item=><p className="mt-2" key={item.name}>{item.name} · {item.gap} sessions{item.gapExample&&<> · <Link className="underline" to={sessionLink(item.gapExample)}>See evidence</Link></>}</p>):<p className="mt-2 text-muted">Recurring gaps appear when a goal needs work across sessions.</p>}</details>
   </div>
   {next&&<section className="report-sheet report-coach flex items-center justify-between gap-3"><div><h3>Next focus</h3><p>{next.weakest?.correction||next.drill.name}</p></div><Link className={button} to={'/studio/train?drill='+encodeURIComponent(next.drill.id)}>Start practice</Link></section>}
   <nav className="settings-group" aria-label="Track details">
     <Link to={url+'history'}><Icon name="mic"/>Session history</Link>
     <Link to={url+'benchmark'}><Icon name="trend"/>Speaking check<small>{label}</small></Link>
     <Link to={url+'retention'}><Icon name="book"/>Review</Link>
     <Link to={url+'vocabulary'}><Icon name="book"/>Vocabulary</Link>
   </nav>
   {(latestPair.length>0||daily.length>0)&&<details className="report-sheet"><summary className="cursor-pointer font-medium">Attempt progress</summary>
     {latest&&latestPair.length>0&&<section className="mt-2"><Link to={sessionLink(latest)} className="font-semibold underline">{latest.config.title}</Link><ComparisonGraph rows={latestPair}/></section>}
     {daily.length>0&&<section className="mt-2"><h3>Today so far · {todayCount}</h3><ComparisonGraph rows={daily} daily/></section>}
   </details>}
   <NewWords words={words}/>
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
