import {useState,useEffect,useRef} from 'react'
import {Link} from 'react-router'
import {Icon,button,panel,dateKey} from './layout'
import {benchmarkState,benchmarkUrl,delta,fillers} from './benchmark'
import {RecordingPlayer} from './practice'
import {buildReviewPlans,languageReviews,type WordGoal} from './retention'
import {readReviews} from './practice-local'
import type {Result} from './services'
import {recommend} from './recommend'
import './growth.css'
type Rows={sessions:Result[]}
const url='/studio/track?section='
const stamp=(r:Result)=>new Date(r.finishedAt).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})
const score=(r?:Result)=>r?.score.overall?.toFixed(1)??'—'
const skill=(r:Result|undefined,k:string)=>r?.score.skills.find(s=>s.name===k)?.value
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
function Radar({first,last}:{first:Result;last:Result}){
 const keys=last.score.skills.map(s=>s.name).slice(0,8)
 const point=(i:number,r:number)=>[150+r*Math.sin(i*2*Math.PI/keys.length),98-r*Math.cos(i*2*Math.PI/keys.length)]
 const poly=(r?:Result,v=10)=>keys.map((k,i)=>point(i,6*(r?skill(r,k)??0:v))).join(' ')
 return <><small>● Latest　 <span style={{color:'#ad8132'}}>● Baseline</span></small>
 {keys.length>=3?<svg viewBox="0 0 300 200" role="img" aria-label={keys.map(k=>k+' '+skill(first,k)+' to '+skill(last,k)).join(', ')}>
 {[2,4,6,8,10].map(n=><polygon key={n} fill="none" stroke="currentColor" opacity=".15" points={poly(undefined,n)}/>)}
 <polygon points={poly(first)} stroke="#ba8b36" strokeDasharray="4 2" fill="#be8c3420"/>
 <polygon points={poly(last)} stroke="currentColor" strokeWidth="2" fill="#5379bb40"/>
 {keys.map((k,i)=>{const [x,y]=point(i,82);return <text key={k} x={x} y={y} textAnchor="middle" fill="currentColor" fontSize={k.length>15?9:11}>{k} {skill(last,k)}</text>})}</svg>:keys.map(k=><p key={k}>{k} · {skill(first,k)} → {skill(last,k)}</p>)}</>
}
function Plot({series,bars=false}:{series:Result[],bars?:boolean}){
 const values=series.slice(-7).map(r=>({r,v:bars?fillers(r):r.score.overall!}))
 const max=bars?Math.max(1,...values.map(x=>x.v??0)):10
 const xy=values.map(({v},i)=>[values.length===1?144:22+i*244/(values.length-1),125-105*(v??0)/max])
 return <svg viewBox="0 0 288 155" role="img" aria-label={values.map(({r,v})=>stamp(r)+' '+(v??'unavailable')).join(', ')}>
 {[20,72,125].map(y=><path key={y} d={'M10 '+y+'h268'} stroke="currentColor" opacity=".14"/>)}
 {!bars&&<polyline points={xy.join(' ')} fill="none" stroke="currentColor" strokeWidth="2.5"/>}
 {xy.map(([x,y],i)=><g key={i} fill={i===xy.length-1?'#21947f':'#6382af'}>{bars?<rect x={x-11} y={y} width="22" height={125-y} rx="4"/>:<circle cx={x} cy={y} r="4"/>}<text x={x} y={y-9} textAnchor="middle" fill="currentColor" fontSize="11">{values[i].v??'—'}</text><text x={x} y="144" textAnchor="middle" fontSize="10" fill="currentColor">{new Date(values[i].r.finishedAt).toLocaleDateString(undefined,{day:'numeric',month:'numeric'})}</text></g>)}</svg>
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
 const {latest,first,series,prior,label}=benchmarkState(sessions)
 const [i,show]=useState(0),start=useRef([0,0])
 const [due,set]=useState<number>()
 useEffect(()=>{void readReviews<WordGoal>().then(rows=>set(rows.filter(r=>r.kind==='word'&&!r.retired&&r.due<=Date.now()).length)).catch(()=>{})},[])
 const empty=<div className="my-8"><p>Take a speaking benchmark to start tracking progress.</p><Link className={button+' mt-4'} to={benchmarkUrl}>Start baseline</Link></div>
 return <div className="growth">
 <section className="growth-slide" aria-label="Progress charts" onTouchStart={e=>{const t=e.touches[0];start.current=[t.clientX,t.clientY]}} onTouchEnd={e=>{const t=e.changedTouches[0],dx=start.current[0]-t.clientX;if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(start.current[1]-t.clientY))show((i+(dx>0?1:4))%5)}}>
 <div className="flex items-center justify-between"><strong aria-live="polite">{titles[i]}</strong><div><button aria-label="Previous chart" onClick={()=>show((i+4)%5)}>‹</button><button aria-label="Next chart" onClick={()=>show((i+1)%5)}>›</button></div></div>
 {i===2?<Calendar sessions={spoken}/>:i===4?<Retained sessions={sessions}/>:!latest?empty:i===0?<><h2>{score(latest)} <small>/ 10</small></h2><div className="flex justify-between text-xs">{prior?<><b>{delta(latest,first)} since baseline</b><span>{delta(latest,prior)} vs prior</span></>:'First comparable result'}</div><Plot series={series}/></>:i===1?<Radar first={first} last={latest}/>:<><small>Detected fillers per speaking minute</small><Plot bars series={series}/><small>Speaking pace · {latest.score.analytics?.wordsPerMinute??'—'} words/min</small></>}
 <footer><Link to={url+['benchmark','skills','activity','trends','retention'][i]}>View details ›</Link><div>{titles.map((t,k)=><button key={t} aria-label={t} aria-pressed={i===k} onClick={()=>show(k)}><i/></button>)}</div></footer>
 </section>
 <nav className="settings-group" aria-label="Track details">{([['trend','benchmark','Weekly benchmark',label],['book','vocabulary','Active vocabulary',due?due+' due':''],['calendar','history','Session history',''],['audio','archive','Recordings','']] as const).map(([icon,k,name,hint])=><Link key={k} to={url+k}><Icon name={icon} size={19}/>{name}<small>{hint}</small></Link>)}</nav></div>
}
export function Report({sessions}:Rows){
 const {first,latest,prior}=benchmarkState(sessions)
 if(!latest)return null
 const rec=recommend(latest)
 const cols=[first,prior,latest]
 return <><section className={panel}><h2 className="font-display text-2xl">Your progress</h2><p className="my-2 text-sm">{prior?delta(latest,first)+' since baseline · '+delta(latest,prior)+' vs prior':'Baseline · '+stamp(latest)}</p>
 <table className="w-full text-right text-sm"><thead><tr><th className="text-left">Measure</th><th>Start</th><th>Prior</th><th>Now</th></tr></thead><tbody>
 {['Overall','Fillers/min','Words/min',...latest.score.skills.map(s=>s.name)].map((k,n)=><tr className="border-t border-border" key={k}><td className="py-2 text-left">{k}</td>{cols.map((r,j)=><td key={j}>{!r?'—':n===0?score(r):n===1?fillers(r)??'—':n===2?r.score.analytics?.wordsPerMinute??'—':skill(r,k)??'—'}</td>)}</tr>)}</tbody></table>
 {rec.weakest&&<Link className="mt-4 block font-medium underline" to={'/studio/train?drill='+rec.drill.id}>Next focus · {rec.drill.name}</Link>}</section>
 <Link className="return-link" to={url+'benchmark&compare=1'}>Compare recordings ›</Link></>
}
export function Benchmarks({sessions,compare}:Rows&{compare:boolean}){
 const {all,series,latest}=benchmarkState(sessions)
 const clips=series.filter(r=>r.recording)
 const [choice,select]=useState(['',''])
 if(compare)return <><Link to={url+'benchmark'}>‹ Benchmark history</Link><h2 className="font-display text-3xl">Compare recordings</h2>{clips.length<2?<p>Two saved, comparable recordings are needed.</p>:[0,1].map(i=>{
 const row=clips.find(r=>r.id===choice[i])??(i?clips.at(-1)!:clips[0])
 return <section className={panel} key={i} onPlayCapture={e=>document.querySelectorAll('audio').forEach(a=>{if(a!==e.target)a.pause()})}><select className="w-full bg-card" aria-label={'Recording '+(i+1)} value={row.id} onChange={e=>select(choice.map((v,n)=>n===i?e.target.value:v))}>{clips.map(r=><option key={r.id} value={r.id}>{new Date(r.finishedAt).toLocaleString()} · {score(r)}/10</option>)}</select><p className="my-2 text-sm">{row.config.prompts[0]}</p><RecordingPlayer key={row.id} id={row.id} transcript={row.transcript}/></section>})}</>
 return <><h1 className="font-display text-3xl">Benchmark history</h1><Link className={button} to={benchmarkUrl}>{latest?'Take benchmark':'Start baseline'}</Link><Report sessions={sessions}/>{all.length!==series.length&&<p>Growth compares matching assessments only.</p>}<div className="settings-group">{all.slice().reverse().map(r=><Link key={r.id} to={url+'history&session='+r.id}>{stamp(r)} {r===all[0]?'· Baseline':r===latest?'· Latest':''}<span className="ml-auto">{score(r)}</span></Link>)}</div></>
}
