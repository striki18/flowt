import {assessmentLabel,confirmedFillerCount,goalVerdict} from './assessment-display'
import {useState,useEffect,useRef} from 'react'
import {Link} from 'react-router'
import {Icon,button,panel,dateKey} from './layout'
import {benchmarkState,benchmarkUrl,fillers} from './benchmark'
import {RecordingPlayer} from './practice'
import {buildReviewPlans,languageReviews,type WordGoal} from './retention'
import {readReviews} from './practice-local'
import type {Result} from './services'
import {recommend} from './recommend'
import './growth.css'
type Rows={sessions:Result[]}
const url='/studio/track?section='
const stamp=(r:Result)=>new Date(r.finishedAt).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})
const titles=['Speaking progress','Skill profile','Activity','Speech habits','Retention']
function Calendar({sessions}:Rows){
 const [offset,move]=useState(0),now=new Date(),start=new Date(now.getFullYear(),now.getMonth()+offset,1)
 const days=Array.from({length:new Date(start.getFullYear(),start.getMonth()+1,0).getDate()},(_,i)=>dateKey(new Date(start.getFullYear(),start.getMonth(),i+1)))
 const month=sessions.filter(r=>days.includes(dateKey(new Date(r.finishedAt))))
 const active=new Set(month.map(r=>dateKey(new Date(r.finishedAt))))
 return <><div className="flex items-center justify-between"><button aria-label="Previous month" onClick={()=>move(offset-1)}>‹</button>{start.toLocaleDateString(undefined,{month:'long',year:'numeric'})}<button aria-label="Next month" disabled={!offset} onClick={()=>move(offset+1)}>›</button></div>
 <small>{active.size} practice days · {Math.round(month.reduce((n,r)=>n+r.duration,0)/60)} min</small>
 <div className="growth-month">{[...'MTWTFSS'].map((d,i)=><b key={i}>{d}</b>)}{days.map((d,i)=><Link key={d} style={i?{}:{gridColumnStart:1+(start.getDay()+6)%7}} aria-label={d} className={active.has(d)?'played':''} to={url+'history&day='+d}>{i+1}</Link>)}</div></>
}
function GoalsTable({latest,columns}:{latest:Result;columns:{label:string,row?:Result}[]}){
 const goals=latest.score.goals||[]
 if(!goals.length)return <p className="text-sm text-muted">Goals · Unverified</p>
 return <table className="w-full text-left text-sm">
 <thead><tr><th>Goal</th>{columns.map(({label})=><th key={label}>{label}</th>)}</tr></thead>
 <tbody>{goals.map(({label})=><tr key={label} className="border-t border-border">
 <th scope="row" className="py-2 font-normal">{label}</th>{columns.map(({label:column,row})=><td key={column}>{row?goalVerdict(row.score.goals?.find(g=>g.label===label),confirmedFillerCount(row.score)):'—'}</td>)}</tr>)}</tbody>
 </table>
}
function Plot({series}:{series:Result[]}){
 const values=series.map(r=>({r,v:fillers(r)})).filter(({v})=>v!==undefined).slice(-7)
 if(!values.length)return <p className="text-sm text-muted">Filler rate · Unverified</p>
 const max=Math.max(1,...values.map(({v})=>v!))
 return <svg viewBox="0 0 288 155" role="img" aria-label={values.map(({r,v})=>stamp(r)+' '+v).join(', ')}>
 {values.map(({v,r},i)=>{const x=22+i*244/Math.max(1,values.length-1),y=125-105*v!/max;return <g key={r.id} fill="#6382af"><rect x={x-11} y={y} width="22" height={125-y} rx="4"/><text x={x} y={y-9} textAnchor="middle" fill="currentColor" fontSize="11">{v}</text><text x={x} y="144" textAnchor="middle" fontSize="10" fill="currentColor">{new Date(r.finishedAt).toLocaleDateString(undefined,{day:'numeric',month:'numeric'})}</text></g>})}</svg>
}
function Retained({sessions}:Rows){
 const lang=languageReviews(sessions),skills=buildReviewPlans(sessions)
 const groups=[['Words','word'],['Phrases','phrase'],['Sentences','sentence'],['Skills','skill']].map(([name,k])=>{
 const items=k==='skill'?skills:lang.filter(p=>p.entry.kind===k)
 return {name,n:items.length,passed:items.filter(p=>p.passes>("firstPassAt" in p?1:0)).length}})
 const total=groups.reduce((a,g)=>a+g.n,0),passed=groups.reduce((a,g)=>a+g.passed,0)
 return <><h2>{total?Math.round(100*passed/total)+'%':'—'}</h2><small>{total?passed+' of '+total+' items with a delayed pass':'Complete reviews to see retention.'}</small>
 {groups.map(g=><div key={g.name} className="mt-2 text-xs">{g.name}<span className="float-right">{g.passed} of {g.n}</span><div className="mt-1 rounded-full bg-accent"><div className="h-1.5 rounded-full" style={{background:g.name==='Skills'?'#bc8734':'#268b80',width:100*g.passed/(g.n||1)+'%'}}/></div></div>)}</>
}
export function Growth({sessions,spoken}:Rows&{spoken:Result[]}){
 const {latest,first,series,label}=benchmarkState(sessions)
 const [i,show]=useState(0),start=useRef([0,0])
 const [due,set]=useState<number>()
 useEffect(()=>{void readReviews<WordGoal>().then(rows=>set(rows.filter(r=>r.kind==='word'&&!r.retired&&r.due<=Date.now()).length)).catch(()=>{})},[])
 const empty=<div className="my-8"><p>Take a speaking benchmark to start tracking progress.</p><Link className={button+' mt-4'} to={benchmarkUrl}>Start baseline</Link></div>
 return <div className="growth">
 <section className="growth-slide" aria-label="Progress charts" onTouchStart={e=>{const t=e.touches[0];start.current=[t.clientX,t.clientY]}} onTouchEnd={e=>{const t=e.changedTouches[0],dx=start.current[0]-t.clientX;if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(start.current[1]-t.clientY))show((i+(dx>0?1:4))%5)}}>
 <div className="flex items-center justify-between"><strong aria-live="polite">{titles[i]}</strong><div><button aria-label="Previous chart" onClick={()=>show((i+4)%5)}>‹</button><button aria-label="Next chart" onClick={()=>show((i+1)%5)}>›</button></div></div>
 {i===2?<Calendar sessions={spoken}/>:i===4?<Retained sessions={sessions}/>:!latest?empty:i===0?<GoalsTable latest={latest} columns={[{label:'Baseline',row:first},{label:'Latest',row:latest}]}/>:i===1?<GoalsTable latest={latest} columns={[{label:'Latest',row:latest}]}/>:<><small>Confirmed fillers per speaking minute</small><Plot series={series}/><small>Speaking pace · {latest.score.analytics?.wordsPerMinute??'—'} words/min</small></>}
 <footer><Link to={url+['benchmark','skills','activity','trends','retention'][i]}>View details ›</Link><div>{titles.map((t,k)=><button key={t} aria-label={t} aria-pressed={i===k} onClick={()=>show(k)}><i/></button>)}</div></footer>
 </section>
 <nav className="settings-group" aria-label="Track details">{([['trend','benchmark','Weekly benchmark',label],['book','vocabulary','Active vocabulary',due?due+' due':''],['calendar','history','Session history',''],['audio','archive','Recordings','']] as const).map(([icon,k,name,hint])=><Link key={k} to={url+k}><Icon name={icon} size={19}/>{name}<small>{hint}</small></Link>)}</nav></div>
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
