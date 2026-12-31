import React,{useEffect,useState} from 'react'
import {Link} from 'react-router'
import {comparableScores} from '../src/studio/comparison'
import {learnable as trusted} from '../src/studio/comparison'
import {progress} from './recent.mjs'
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

const titles=['Progress','Activity']
const history='/studio/track?section=history'
const date=r=>new Date(r.finishedAt).toLocaleDateString(undefined,{month:'short',day:'numeric'})

export function TrackInsights({sessions,spoken,dateKey,Plot}){
  const [selected,set]=useState(null)
  const touch=React.useRef(null)

  const {series,current,prior}=progress(sessions,trusted,comparableScores)
  const diff=prior?Math.round((current.score.overall-prior.score.overall)*10)/10:null
  const index=selected===1?1:0
  const move=()=>set(index===0?1:0)
  const href=index===1?'/studio/track?section=activity':current?history+'&session='+encodeURIComponent(current.id):history

  function view(){
    if(index===1)return <Grid spoken={spoken} dateKey={dateKey}/>
    if(!current)return <p className="my-6 text-sm text-muted">Verified scores appear here. Open Session history to see your feedback.</p>
    return <>
      <p className="truncate font-medium">{current.config.title} · {date(current)}</p>
      <h2>{current.score.overall.toFixed(1)} <small>/ 10</small></h2>
      <p className="text-sm">{prior?(diff===0?'Unchanged':(diff>0?'+':'')+diff.toFixed(1))+' vs previous matching attempt':'First verified result for these conditions'}</p>
      {prior&&<Plot series={series.slice(0,7).reverse()}/>}
    </>
  }
  return <section className="growth-slide" aria-label="Progress charts"
    onTouchStart={e=>{const t=e.touches[0];touch.current=[t.clientX,t.clientY]}}
    onTouchEnd={e=>{if(!touch.current)return
      const [x,y]=touch.current,t=e.changedTouches[0],dx=x-t.clientX
      if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(t.clientY-y))move(dx>0?1:-1)
      touch.current=null}}>
    <div className="flex items-center justify-between"><strong aria-live="polite">{titles[index]}</strong>
      <div className="shrink-0"><button aria-label="Previous chart" onClick={()=>move(-1)}>‹</button><button aria-label="Next chart" onClick={()=>move(1)}>›</button></div>
    </div>
    {view()}
    <footer>{href!==history&&<Link to={href}>{index===1?'Activity details':href===history?'Session history':'Scorecard'} ›</Link>}
      <div className="ml-auto">{titles.map((title,i)=><button key={i} aria-label={title} aria-pressed={index===i} onClick={()=>set(i)}><i/></button>)}</div>
    </footer>
  </section>
}
