import {rounds,remixPrompt,restoreRound} from './experiment'
import type {Solo} from './practice-local'
import {retryMoment} from './transfer'
import {Goals,nextPractice} from './learning'
import {scope} from './account-session'
import {recommend} from './recommend'
import {Link} from 'react-router'
import {buildReviewPlans,repeatPracticePath} from './retention'
import {drills} from './catalog'
import {useCallback,useState} from 'react'
import {SoloPractice} from './solo'
import { Icon,panel,secondary} from './layout'
import type {Result,SessionConfig} from './services'
import {learnable,samePracticeConditions,validScoredAttempt} from './comparison'

export function Remix({onRecording,previous,previousResult}:{onRecording:(value:boolean)=>void;previous?:SessionConfig;previousResult?:Result}){
  const saved=previous&&restoreRound(previous.title,previous.context)
  const [message,setMessage]=useState(saved?.message||'Let’s replace our daily status meeting with a written update.')
  const [audience,setAudience]=useState(saved?.audience||'a complete stranger')
  const [round,setRound]=useState(saved?.index??0)
  const [busy,setBusy]=useState(false)
  const recording=useCallback((value:boolean)=>{setBusy(value);onRecording(value)},[onRecording])
  const [takes,setTakes]=useState<Record<number,Solo>>({})
  const [scores,setScores]=useState<Record<number,Result>>({})
  const [generation,reset]=useState(0)
  const [name,style,prompt,seconds]=rounds[round]
  const recorded=!!takes[round]
  function restart(){setRound(0);setTakes({});setScores({});reset(n=>n+1)}
  const reviewing=generation===0&&round===saved?.index
  const references=Object.keys(scores).map(Number).filter(i=>i!==round&&scores[i].score.status==='scored'&&takes[i]).map(i=>({id:takes[i].id,style:rounds[i][1]}))
  return <details className={panel}>
    <summary className="cursor-pointer font-medium">Remix · One message, six deliveries</summary>
    <div className="mt-4 space-y-3 text-sm">
      <label className="block">Your message or scenario
        <textarea maxLength={3000} disabled={busy} className="mt-1 w-full rounded-xl border border-border bg-background p-3" value={message} onChange={e=>{setMessage(e.target.value);restart()}}/>
      </label>
      <label className="block">Audience
        <select disabled={busy} className="ml-2 max-w-full rounded-xl border border-border bg-background p-2" value={audience} onChange={e=>{setAudience(e.target.value);restart()}}>
          {['a complete stranger','a ten-year-old','a CEO','a sceptical customer','a technical expert'].map(a=><option key={a}>{a}</option>)}
        </select>
      </label>
      <h3 className="font-semibold">Round {round+1} of 6 · {name} · {style}</h3>
      <p>{prompt} · {seconds}s</p>
      <SoloPractice key={generation+'-'+round} initial={takes[round]} initialScore={scores[round]} references={references} previous={reviewing?previous:undefined} previousResult={reviewing?previousResult:undefined} onScored={result=>setScores(old=>({...old,[round]:result}))} label="Record this round" title={'Remix · '+name} seconds={seconds} disabled={!message.trim()}
        prompt={remixPrompt(message,audience,round)} onRecording={recording} onSaved={take=>{
          setTakes(old=>({...old,[round]:take}))
          setScores(old=>{const copy={...old};delete copy[round];return copy})
        }}/>
      {recorded&&<p>Listen back. Did you preserve the key fact and avoid adding unsupported claims?</p>}
      <div className="flex gap-2">
        <button className={secondary} disabled={busy||round===0} onClick={()=>setRound(round-1)}>Previous round</button>
        <button className={secondary} disabled={busy||!recorded} onClick={()=>round===5?restart():setRound(round+1)}>{round===5?'Start again':'Next round'}</button>
      </div>
    </div>
  </details>
}

function evidenceIndex(result:Result,skill:Result['score']['skills'][number]){
  return result.transcript.findIndex(turn=>turn.speaker==='user'&&skill.evidence?.some(quote=>
    quote.trim().length>=3&&turn.text.toLowerCase().includes(quote.trim().toLowerCase())))
}
export function Replay({result}:{result:Result}){
  const [retry,setRetry]=useState(false)
  if(!validScoredAttempt(result))return null
  const moment=retryMoment(result)
  if(!moment)return null
  const {index,prompt,name,correction}=moment
  return <details className="mt-4 rounded-xl border border-border p-3 text-sm">
    <summary className="cursor-pointer font-medium">Replay · Retry this moment</summary>
    <p className="mt-3 font-medium">{prompt}</p>
    <blockquote className="my-3 border-l-2 border-primary pl-3">“{result.transcript[index].text}”</blockquote>
    <p>{name} · {correction}</p>
    <SoloPractice label="Record a revised answer" prompt={moment.practice} title={'Replay · '+name} onSaved={()=>setRetry(true)}/>
    {retry&&<p className="mt-2">Compare the recording with your original words above. What changed? A retry does not replace your assessment.</p>}
  </details>
}

export function SpeechPatterns({sessions}:{sessions:Result[]}){
  const latest=sessions.find(r=>learnable(r)&&!r.config.benchmark)
  if(!latest)return null
  const group=sessions.filter(r=>learnable(r)&&samePracticeConditions(latest,r)).slice(0,6)
  if(group.length<3)return null
  const observed=latest.score.skills.flatMap(skill=>{
    const measured=group.filter(r=>r.score.skills.some(s=>s.name===skill.name&&evidenceIndex(r,s)>=0))
    const low=measured.filter(r=>r.score.skills.some(s=>s.name===skill.name&&s.value<7&&evidenceIndex(r,s)>=0))
    if(measured.length<3||low.length<2)return []
    return [{skill:skill.name,total:measured.length,low:low.length}]
  })
  if(!observed.length)return null
  return <section className={panel}><h2 className="font-semibold">Recurring patterns · {latest.config.title}</h2>
    <p className="mt-2 text-xs text-muted">Up to six comparable attempts with matching transcript evidence.</p>
    {observed.map(row=><p key={row.skill} className="mt-2 text-sm">{row.skill} needed practice in {row.low} of {row.total} observed attempts.</p>)}
  </section>
}

const goals=[
  ['Confidence','projection'],['English fluency','no-fillers'],['Cold calling','hook-practice'],
  ['Interview preparation','answer-directly'],['Public speaking','one-minute-talk'],
  ['Storytelling','story-with-a-point'],['Clear expression','state-point-first'],['Negotiation','negotiation-interests'],
] as const
const planKey='flowt.personal-workout.v1'+scope
type Plan={goal:string;days:number;minutes:number;started:number}
function savedPlan():Plan|undefined{
  try{
    const value=JSON.parse(localStorage.getItem(planKey)||'null')
    if(value&&goals.some(([goal])=>goal===value.goal)&&[7,30,90].includes(value.days)&&[5,10,20].includes(value.minutes)&&Number.isFinite(value.started))return value
  }catch{}
}
export function DailyWorkout({sessions,standalone}:{sessions:Result[],standalone?:boolean}){
  const [plan,setPlan]=useState(savedPlan)
  const [goal,setGoal]=useState(plan?.goal||'Clear expression')
  const [days,setDays]=useState(plan?.days||7)
  const [minutes,setMinutes]=useState(plan?.minutes||10)
  const [error,setError]=useState('')
  const now=Date.now()
  const review=buildReviewPlans(sessions,now).find(p=>p.dueAt!==null&&p.dueAt<=now)
  const goalDrill=goals.find(([name])=>name===goal)![1]
  const observed=sessions.filter(s=>!s.config.benchmark&&learnable(s))
  const since=plan?sessions.filter(s=>s.finishedAt>=plan.started&&s.finishedAt<=now):[]
  const daysPractised=new Set(since.filter(s=>s.duration>0&&s.turns>0).map(s=>new Date(s.finishedAt).toDateString())).size
  const practiced=(id:string)=>observed.filter(r=>r.config.itemId===id).length
  const thinking=['thinking-out-loud','impromptu-talk','handle-the-derail'].sort((a,b)=>practiced(a)-practiced(b))[0]
  const warmup=Math.max(1,Math.floor(minutes/5))
  const middle=Math.floor((minutes-2*warmup)/2)
  const drillLink=(id:string)=>((id.startsWith('negotiation-')||id.startsWith('workwords-'))?'/studio/flow':'/studio/train')+'?drill='+id
  const drillName=(id:string)=>drills.find(d=>d.id===id)?.name||'Speaking exercise'
  const baseline=sessions.find(s=>s.config.benchmark&&learnable(s))
  const basis=recommend(baseline)
  const recent=recommend(observed.find(r=>observed.some(other=>other.id!==r.id&&samePracticeConditions(r,other)&&other.score.skills.some(x=>x.value<7&&x.name===recommend(r).weakest?.name))))
  const dayIndex=Math.min(daysPractised,days-1)
  const stage=dayIndex<Math.ceil(days/3)?0:dayIndex<Math.ceil(days*2/3)?1:2
  const focus=stage===0&&basis.weakest?basis:recent.weakest?recent:basis
  const personal=nextPractice(sessions)
  const target=focus.weakest?focus.drill.id:goalDrill
  const apply=goalDrill===target?'adapt-to-listener':goalDrill
  const stretch=stage===2?'handle-the-derail':apply
  const milestone=!!plan&&daysPractised>=days
  const goalTask=goal==='Cold calling'?'/studio/flow':drillLink(stretch)
  const steps=[
    {minutes:warmup,title:'Warm up · '+drillName('crisp-consonants'),url:drillLink('crisp-consonants')},
    {minutes:warmup,title:'Think aloud · '+drillName(thinking),url:drillLink(thinking)},
    {minutes:middle,title:personal?personal.reason+' · '+personal.label:review?'Due review · '+review.skill.name:'Focus · '+drillName(target),url:personal?personal.url:review?repeatPracticePath(review.baseline.config):drillLink(target)},
    {minutes:minutes-2*warmup-middle,title:goal==='Cold calling'?'Scenarios · Buyer conversation':'Scenarios · '+drillName(stretch),url:goalTask}
  ]
  function save(){
    const next={goal,days,minutes,started:plan?.goal===goal?plan.started:Date.now()}
    try{localStorage.setItem(planKey,JSON.stringify(next));setPlan(next);setError('')}
    catch{setError('Plan storage unavailable. You can still follow this workout.')}
  }
  return <details open={standalone} className={panel}>
    <summary className="cursor-pointer font-medium"><span className="workout-icon"><Icon name="calendar"/></span>Daily workout · {minutes} minutes</summary>
    <div className="mt-4 space-y-3 text-sm">
      <Link className={secondary} to={drillLink('benchmark-speaking')}>Take a speaking baseline</Link>
      <div className="flex flex-wrap gap-2">
        <label>Goal<select aria-label="Practice goal" className="ml-2 rounded-lg border border-border bg-background p-2" value={goal} onChange={e=>setGoal(e.target.value)}>{goals.map(([g])=><option key={g}>{g}</option>)}</select></label>
        <select aria-label="Programme length" className="rounded-lg border border-border bg-background p-2" value={days} onChange={e=>setDays(Number(e.target.value))}>{[7,30,90].map(d=><option key={d} value={d}>{d} practice days</option>)}</select>
        <select aria-label="Available minutes" className="rounded-lg border border-border bg-background p-2" value={minutes} onChange={e=>setMinutes(Number(e.target.value))}>{[5,10,20].map(m=><option key={m} value={m}>{m} min</option>)}</select>
        <button className={secondary} onClick={save}>Save workout</button>
      </div>
      {error&&<p role="alert">{error}</p>}
      {plan&&<p>{plan.goal} · {daysPractised} coached practice days since starting · Target {plan.days}</p>}
      {plan&&<details className="text-sm"><summary className="cursor-pointer">{daysPractised>=days?'Programme complete':['Build the foundation','Apply feedback','Practise under pressure'][stage]} · Day {dayIndex+1} of {days}</summary>
        <ol className="my-3 space-y-2">
          <li>Days 1–{Math.ceil(days/3)} · {basis.weakest?'Benchmark focus · '+basis.weakest.name+' · '+drillName(basis.drill.id):'Build your baseline · '+drillName(goalDrill)}</li>
          <li>Days {Math.ceil(days/3)+1}–{Math.ceil(days*2/3)} · {recent.weakest?'Latest focus · '+recent.weakest.name:'Practise your goal and revisit corrections'}</li>
          <li>Days {Math.ceil(days*2/3)+1}–{days} · {goal==='Cold calling'?'Apply in a buyer conversation':'Handle a change of direction under pressure'}</li>
        </ol>
        <Link className={secondary} to={drillLink('benchmark-speaking')}>{milestone?'Take a closing benchmark':'Repeat benchmark'}</Link>
      </details>}
      <p className="text-xs text-muted">Suggested time per exercise. Due reviews take priority. Changing goals starts a new count and keeps your history.</p>
      <ol className="divide-y divide-border">{steps.map((step,i)=><li key={i}><Link state={i===2&&personal?{repeatId:personal.repeatId}:review&&step.url===repeatPracticePath(review.baseline.config)?{repeatId:review.baseline.id,customConfig:review.baseline.config.itemId==="custom-conversation"?review.baseline.config:undefined}:undefined} className="flex min-h-12 items-center justify-between gap-2" to={step.url}><span>{step.title}</span><span className="shrink-0 text-xs text-muted">{step.minutes} min →</span></Link></li>)}</ol>
    </div>
  </details>
}

export function CustomConversation({previous,disabled,start}:{previous?:SessionConfig;disabled:boolean;start:(config:SessionConfig)=>void}){
  const [situation,setSituation]=useState(previous?.context||'')
  const [level,setLevel]=useState<NonNullable<SessionConfig['level']>>(previous?.level||'beginner')
  const [consent,setConsent]=useState(false)
  return <details className={panel} open={previous?true:undefined}>
    <summary className="cursor-pointer font-medium">Rehearse a real conversation</summary>
    <div className="mt-3 space-y-3 text-sm">
      <label className="block">Who will you speak to, what is at stake and what outcome do you want?
        <textarea aria-label="Conversation situation" maxLength={1500} rows={4} className="mt-2 w-full rounded-xl border border-border bg-background p-3" placeholder="I need to ask my manager for a deadline extension. The launch is in two days…" value={situation} onChange={e=>{setSituation(e.target.value);setConsent(false)}}/>
      </label>
      <select className="rounded-xl border border-border bg-background p-2" aria-label="Conversation pressure" value={level} onChange={e=>setLevel(e.target.value as typeof level)}>
        <option value="beginner">Supportive</option><option value="intermediate">Sceptical</option><option value="advanced">Under pressure</option>
      </select>
      <Goals id="custom-conversation" level={level}/>
      <label className="block"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Allow online AI processing. Others in this workspace can see the saved scenario and transcript.</label><p className="text-sm text-muted">Use fictional names and omit sensitive details.</p>
      <button className={secondary} disabled={!consent||situation.trim().length<10||disabled} onClick={()=>start({
        track:'train',itemId:'custom-conversation',title:'Conversation rehearsal',subtitle:'Custom roleplay',level,other:'Counterpart',context:situation.trim(),prompts:['Open the exchange in character.']
      })}>Start live rehearsal</button>
    </div>
  </details>
}
