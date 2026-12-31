import React,{useEffect,useState} from 'react'
import {buildReviewPlans,languageReviews} from '../src/studio/retention'
import {Link} from 'react-router'
import {comparableScores} from '../src/studio/comparison'
import {learnable as trusted} from '../src/studio/comparison'
import {trends,progress,recurring} from './recent.mjs'
import './activity-grid.css'

function Grid({spoken,dateKey}){
  const [now,refresh]=useState(()=>new Date())
  useEffect(()=>{
    const tick=()=>refresh(old=>dateKey(old)===dateKey(new Date())?old:new Date())
    const timer=setInterval(tick,30000)
    document.addEventListener('visibilitychange',tick)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',tick)}
  },[dateKey])
  const counts=new Map()
  for(const row of spoken){
    const key=dateKey(new Date(row.finishedAt))
    counts.set(key,(counts.get(key)||0)+1)
  }
  const grid=Array.from({length:91},(_,i)=>{
    const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()-84-(now.getDay()+6)%7+i)
    const key=dateKey(d)
    return {key,count:counts.get(key)||0,future:d>now}
  })
  return <div className="my-3">
    <small>{grid.filter(d=>d.count&&!d.future).length} active days · last 13 weeks</small>
    <div className="activity-grid">
      {grid.map(({key,count,future})=>{
        const intensity=count===0?0:count<=2?1:count<=4?2:count<=7?3:4
        return count&&!future
          ? <Link key={key} className="activity-cell" data-intensity={intensity}
              aria-label={key+' · '+count+(count===1?' session':' sessions')} to={history+'&day='+key}/>
          : <span key={key} className="activity-cell" data-intensity={0} data-future={future||undefined}/>
      })}
    </div>
    <div className="activity-legend" aria-label="Activity colour scale">
      <span>Less</span>{[0,1,2,3,4].map(level=><span key={level} aria-hidden="true" className="activity-cell" data-intensity={level}/>)}<span>More</span>
    </div>
  </div>
}

// SkillBar adapted from RepTrainer analytics. See assets/PROGRESS-LICENSES.txt.
function SkillBar({label,score,trend}){
  return <div className="my-2">
    <div className="flex items-center justify-between gap-2 text-sm">
      <span>{label}</span>
      <span>{trend&&<small>{trend.direction} {trend.delta>0?'+':''}{trend.delta.toFixed(1)} · </small>}{score.toFixed(1)}/10</span>
    </div>
    <div className="h-1.5 rounded bg-accent overflow-hidden" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={10} aria-valuenow={score}>
      <div className="h-full rounded bg-primary" style={{width:score*10+'%'}}/>
    </div>
  </div>
}

const titles=['Overall progress','Skill growth','Speech habits','Recurring weaknesses','Retention','Activity']
const history='/studio/track?section=history'
const date=r=>new Date(r.finishedAt).toLocaleDateString(undefined,{month:'short',day:'numeric'})
function Metric({label,value,before,unit=''}){
  const show=n=>Number.isFinite(n)?n+unit:'—'
  return <div className="flex justify-between gap-2 py-2 text-sm border-b border-border">
    <span>{label}</span><strong>{before!=null&&show(before)+' → '}{show(value)}</strong>
  </div>
}
function Speech({row,prior,read}){
  const now=read(row),prev=prior&&read(prior)
  const rate=m=>m?.active>0&&m?.acoustic?.length?+(60000*m.acoustic.length/m.active).toFixed(1):undefined
  return <>
    <small>{prior?'Previous → latest · same exercise':'Latest verified attempt'}</small>
    <Metric label="Pace" value={now.pace} before={prev?.pace} unit=" wpm"/>
    <Metric label="Pauses ≥ 0.36s" value={now.pauseCount} before={prev?.pauseCount}/>
    <Metric label="Adjacent repeats" value={now.repeats} before={prev?.repeats}/>
    <Metric label="Um / uh per speaking min" value={rate(now)} before={rate(prev)}/>
    {!rate(now)&&<small>No verified filler rate.</small>}
  </>
}

export function TrackInsights({sessions,spoken,dateKey,Plot,Retained,read}){
  const [selected,set]=useState(null)
  const touch=React.useRef(null)

  const {valid,series,current,prior}=progress(sessions,trusted,comparableScores)
  const diff=prior?Math.round((current.score.overall-prior.score.overall)*10)/10:null
  const weak=recurring(valid)
  const compare=trends(series.slice(0,8))
  const tabs=[]
  if(current)tabs.push(0)
  if(prior&&compare.length)tabs.push(1)
  if(current)tabs.push(2)
  if(weak.length)tabs.push(3)
  if(buildReviewPlans(valid).length||languageReviews(valid).length)tabs.push(4)
  tabs.push(5)
  const index=tabs.includes(selected)?selected:tabs[0]
  const move=n=>set(tabs[(tabs.indexOf(index)+n+tabs.length)%tabs.length])
  const detail=current?history+'&session='+encodeURIComponent(current.id):history
  const href=[detail,detail,detail,history,'/studio/track?section=retention','/studio/track?section=activity'][index]

  function view(){
    if(index===4)return <Retained sessions={valid}/>
    if(index===5)return <Grid spoken={spoken} dateKey={dateKey}/>
    if(index===3)return <>
      <small>Below 7/10 at least twice in the last {Math.min(5,valid.length)} verified sessions</small>
      {weak.length?weak.map(w=><Metric key={w.name} label={w.name} value={w.low} unit={' of '+w.total}/>):<p className="mt-5">{valid.length<2?'One more verified session is needed.':'No repeated low scores.'}</p>}
    </>
    return <>
      <p className="truncate font-medium">{current.config.title} · {date(current)}</p>
      {index===0?<><h2>{current.score.overall.toFixed(1)} <small>/ 10</small></h2>
        <p className="text-sm">{prior?(diff===0?'Unchanged':(diff>0?'+':'')+diff.toFixed(1))+' vs previous matching attempt':'First verified result for these conditions'}</p>
        {prior&&<Plot series={series.slice(0,7).reverse()}/>}</>:
       index===1?<><small>{prior?'Change between two groups of '+Math.floor(Math.min(8,series.length)/2)+' matching attempts':'Repeat under the same conditions to measure change.'}</small>
         {current.score.skills.map(s=><SkillBar key={s.name} label={s.name} score={s.value} trend={compare.find(c=>c.name===s.name)}/>)}</>:
       <Speech row={current} prior={prior} read={read}/>}
    </>
  }
  return <section className="growth-slide" aria-label="Progress charts"
    onTouchStart={e=>{const t=e.touches[0];touch.current=[t.clientX,t.clientY]}}
    onTouchEnd={e=>{if(!touch.current)return
      const [x,y]=touch.current,t=e.changedTouches[0],dx=x-t.clientX
      if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(t.clientY-y))move(dx>0?1:-1)
      touch.current=null}}>
    <div className="flex items-center justify-between"><strong aria-live="polite">{titles[index]}</strong>
      {tabs.length>1&&<div className="shrink-0"><button aria-label="Previous chart" onClick={()=>move(-1)}>‹</button><button aria-label="Next chart" onClick={()=>move(1)}>›</button></div>}
    </div>
    {view()}
    <footer><Link to={href}>{index===5?'Activity details':index===4?'Review':href===history?'Session history':'Scorecard'} ›</Link>
      {tabs.length>1&&<div>{tabs.map(i=><button key={i} aria-label={titles[i]} aria-pressed={index===i} onClick={()=>set(i)}><i/></button>)}</div>}
    </footer>
  </section>
}
