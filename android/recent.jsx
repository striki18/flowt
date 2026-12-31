import React,{useEffect,useState} from 'react'
import {Link} from 'react-router'
import {comparableScores} from '../src/studio/comparison'
import {trusted} from './phone-evidence.jsx'
import {recentDays,trends} from './recent.mjs'

export function Recent({spoken,dateKey}){
  const [today,set]=useState(()=>dateKey(new Date()))
  useEffect(()=>{
    const tick=()=>set(dateKey(new Date()))
    const timer=setInterval(tick,30000)
    document.addEventListener('visibilitychange',tick)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',tick)}
  },[dateKey])
  const {days,change}=recentDays(spoken,new Date(),dateKey,trusted,comparableScores)
  const week=Array.from({length:7},(_,i)=>{
    const date=new Date()
    date.setDate(date.getDate()-6+i)
    const key=dateKey(date)
    const seconds=spoken.reduce((sum,r)=>sum+(dateKey(new Date(r.finishedAt))===key?r.duration:0),0)
    return {key,seconds,day:date.toLocaleDateString(undefined,{weekday:'short'})}
  })
  const max=Math.max(1,...week.map(d=>d.seconds))
  return <section aria-label="Recent progress" key={today} className="rounded-2xl border border-border bg-card p-4 mb-3">
    <div className="grid grid-cols-2 gap-3">{days.map(({date,count,seconds,verified},i)=>
      <Link key={date} to={'/studio/track?section=history&day='+date}>
        <strong>{i?'Yesterday':'Today'} ›</strong>
        <div className="text-2xl font-display my-1">{Math.floor(seconds/60)}m {seconds%60}s</div>
        <small>{count} {count===1?'session':'sessions'} · {verified.length} verified</small>
      </Link>)}</div>
    <div className="mt-3 border-t border-border pt-2 text-sm">Practice &amp; Apply · last 7 days</div>
    <div className="flex mt-2" aria-label="Session time by day">{week.map(d=>
      <Link className="flex-1 flex flex-col items-center justify-end text-xs" key={d.key}
        aria-label={d.key+' · '+Math.round(d.seconds)+' seconds'} to={'/studio/track?section=history&day='+d.key}>
        <span>{!d.seconds?'—':d.seconds<60?Math.round(d.seconds)+'s':Math.round(d.seconds/60)+'m'}</span>
        <div className="rounded my-1 bg-primary" style={{width:'55%',height:d.seconds?Math.max(4,Math.round(54*d.seconds/max)):2,opacity:d.seconds?1:.15}}/>
        <span>{d.day}</span>
      </Link>)}</div>
    <div className="border-t border-border mt-3 pt-2 text-sm">
      {change?<p>{change.title} · {change.delta>0?'+':''}{change.delta.toFixed(1)} vs yesterday</p>:null}
      <Link className="flex justify-between" to="/studio/track?section=history">Session history <span>{spoken.length} total ›</span></Link>
    </div>
  </section>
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

export function SkillSnapshot({recent}){
  const row=recent.find(r=>r.score.status==='scored'&&r.score.skills.some(s=>Number.isFinite(s.value)))
  if(!row)return <p>Finish a scored exercise to see your skills.</p>
  const matches=trusted(row)?recent.filter(r=>trusted(r)&&comparableScores(row,r)).slice(0,8):[]
  const compared=trends(matches)
  const skills=row.score.skills.filter(s=>Number.isFinite(s.value)).sort((a,b)=>a.value-b.value)
  const visible=skills.length>4?[...skills.slice(0,2),...skills.slice(-2)]:skills
  const size=Math.floor(matches.length/2)
  return <div className="mt-2">
    <Link className="block truncate font-medium" to={'/studio/track?section=history&session='+row.id}>{row.config.title} ›</Link>
    <small>{trusted(row)?size?'Last '+size+' vs previous '+size+' matching attempts':'No earlier verified match':'Estimates only · no verified trend'}</small>
    {visible.map(s=><SkillBar key={s.name} label={s.name} score={s.value} trend={compared.find(c=>c.name===s.name)}/>)}
  </div>
}
