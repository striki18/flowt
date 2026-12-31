import React,{useEffect,useState} from 'react'
import {Link} from 'react-router'
import {comparableScores} from '../src/studio/comparison'
import {trusted} from './phone-evidence.jsx'
import {recentDays} from './recent.mjs'

export function Recent({spoken,dateKey}){
  const [today,set]=useState(()=>dateKey(new Date()))
  useEffect(()=>{
    const tick=()=>set(dateKey(new Date()))
    const timer=setInterval(tick,30000)
    document.addEventListener('visibilitychange',tick)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',tick)}
  },[dateKey])
  const {days,change}=recentDays(spoken,new Date(),dateKey,trusted,comparableScores)
  return <section aria-label="Recent progress" key={today} className="rounded-2xl border border-border bg-card p-4 mb-3">
    <div className="grid grid-cols-2 gap-3">{days.map(({date,count,seconds,verified},i)=>
      <Link key={date} to={'/studio/track?section=history&day='+date}>
        <strong>{i?'Yesterday':'Today'} ›</strong>
        <div className="text-2xl font-display my-1">{Math.floor(seconds/60)}m {seconds%60}s</div>
        <small>{count} {count===1?'session':'sessions'} · {verified.length} verified</small>
      </Link>)}</div>
    <div className="border-t border-border mt-3 pt-2 text-sm">
      {change?<p>{change.title} · {change.delta>0?'+':''}{change.delta.toFixed(1)} vs yesterday</p>:null}
      <Link className="flex justify-between" to="/studio/track?section=history">Session history <span>{spoken.length} total ›</span></Link>
    </div>
  </section>
}
