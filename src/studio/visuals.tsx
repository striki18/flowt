import {useEffect,useRef,useState,type RefObject} from 'react'
import {validScoredAttempt} from './comparison'
import {buildReviewPlans} from './retention'
import type {Result} from './services'

const shades=['#28998c','#5974bc','#cd8138','#9e69be']
const date=(n:number)=>new Date(n).toLocaleDateString(undefined,{month:'short',day:'numeric'})
const key=(d:Date)=>[d.getFullYear(),d.getMonth(),d.getDate()].join('-')
export function ProgressView({sessions,spoken}:{sessions:Result[];spoken:Result[]}){
  const [days,range]=useState(30)
  const now=new Date()
  const first=new Date(now.getFullYear(),now.getMonth(),now.getDate()-days+1)
  const scores=sessions.filter(r=>!r.config.benchmark&&validScoredAttempt(r)&&r.finishedAt>=+first&&r.finishedAt<=+now).sort((a,b)=>a.finishedAt-b.finishedAt)
  const points=scores.map(r=>[16+286*(r.finishedAt-first.getTime())/Math.max(1,+now-+first),114-10*r.score.overall!])
  const path=points.map(([x,y],i)=>(i?'L':'M')+x+' '+y).join(' ')
  const activity=new Map<string,number>()
  spoken.forEach(r=>{const k=key(new Date(r.finishedAt));activity.set(k,(activity.get(k)||0)+1)})
  const retained=buildReviewPlans(sessions).filter(r=>r.passes>0).sort((a,b)=>b.latest.finishedAt-a.latest.finishedAt).slice(0,4)
  const last=scores.at(-1)
  return <section className="insights" aria-label="Practice overview">
    <div>
      <div className="flex items-center justify-between gap-2">
        <div><p className="kicker">Latest score</p><strong className="font-display text-5xl">{last?.score.overall?.toFixed(1)??'—'}</strong><span className="text-sm text-muted"> / 10</span></div>
        <div className="periods">{[7,30,90].map(n=><button key={n} aria-pressed={days===n} onClick={()=>range(n)}>{n}D</button>)}</div>
      </div>
      {last?<><p className="truncate text-sm text-muted">{last.config.title} · {date(last.finishedAt)}</p>
      <svg className="w-full" role="img" aria-label={'Scored sessions in time order: '+scores.map(s=>s.score.overall).join(', ')} viewBox="0 0 320 127">
        {[0,5,10].map(v=><g key={v}><text x="0" y={117-v*10} fill="var(--color-muted)" fontSize="10">{v}</text><path stroke="var(--color-border)" d={'M16 '+(114-v*10)+'h290'}/></g>)}
        <path d={path+'V114H'+points[0][0]+'Z'} fill="var(--color-primary)" opacity=".07"/>
        <path d={path} fill="none" stroke="var(--color-primary)" strokeWidth="2.5" strokeLinejoin="round"/>
        {points.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={i===points.length-1?4:2.4} fill={i===points.length-1?shades[0]:'var(--color-primary)'}><title>{date(scores[i].finishedAt)} · {scores[i].config.title} · {scores[i].score.overall}</title></circle>)}
      </svg>
      <div className="flex justify-between text-xs text-muted"><span>{date(+first)}</span><span>{scores.length} scored · All exercises</span><span>Today</span></div></>:<p className="my-4 text-sm text-muted">No scored practice in the last {days} days.</p>}
    </div>
    <div>
      <div className="flex justify-between"><p className="kicker">Practice calendar</p><span className="text-xs text-muted">Last 16 weeks</span></div>
      <div className="heat">{Array.from({length:112},(_,i)=>{
        const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()-111+i)
        const count=activity.get(key(d))||0
        const label=date(+d)+' · '+count+' sessions'
        return <i key={i} role="img" aria-label={label} title={label} style={{background:count?shades[0]:'var(--color-accent)',opacity:count?Math.min(1,.35+count*.22):1}}/>
      })}</div>
      <div className="flex justify-between text-xs text-muted"><span>Fewer sessions</span><span className="inline-flex gap-1">{[0,.3,.55,.8,1].map(n=><i key={n} className="size-3 rounded-xs" style={{background:n?shades[0]:'var(--color-accent)',opacity:n||1}}/>)}</span><span>More sessions</span></div>
      {retained.length>0&&<><p className="kicker mt-5">Retention checks passed</p>{retained.map((r,i)=><div key={r.key} className="my-2 flex items-center gap-3 text-sm"><span className="w-1/3">{r.skill.name}</span><div className="metric"><i style={{width:Math.min(100,r.passes/6*100)+'%',background:shades[i]}}/></div>{r.passes}</div>)}</>}
    </div>
  </section>
}
export function ScoreGauge({score}:{score:number}){
 return <div className="gauge"><svg viewBox="0 0 110 110" aria-hidden="true"><circle cx="55" cy="55" r="49" fill="none" stroke="var(--color-accent)" strokeWidth="7"/><circle cx="55" cy="55" r="49" fill="none" stroke="var(--color-primary)" strokeWidth="7" strokeLinecap="round" pathLength="100" strokeDasharray={score*10+' 100'} transform="rotate(-90 55 55)"/></svg><div><strong>{score.toFixed(1)}</strong><span>/ 10</span></div></div>
}
export function Signal({meter,live}:{meter:RefObject<HTMLMeterElement|null>;live:boolean}){
 const line=useRef<HTMLDivElement>(null)
 useEffect(()=>{
   const bars=Array.from(line.current?.children||[]) as HTMLElement[]
   const samples=bars.map(()=>0)
   function draw(){
     samples.shift();samples.push(live?meter.current?.value||0:0)
     bars.forEach((bar,i)=>bar.style.height=(4+samples[i]*92)+'%')
   }
   draw()
   if(!live||matchMedia('(prefers-reduced-motion: reduce)').matches)return
   const id=setInterval(draw,65)
   return ()=>clearInterval(id)
 },[live,meter])
 return <div ref={line} className="wave" aria-hidden="true">{Array.from({length:46},(_,i)=><i key={i}/>)}</div>
}
