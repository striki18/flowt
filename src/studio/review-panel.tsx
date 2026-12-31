import {goalReviews} from './retention'
import {openNexus,makeMemory,insertTranscript} from './nexus-store'
import {useEffect,useState} from 'react'
import {SoloPractice} from './solo'
import {readReviews,putReview} from './practice-local'
import {usageExamples,nextWordCheck,type WordGoal,reviewCycle,reviewEvidence,triggerFor,type JournalEntry} from './retention'
import { Link } from 'react-router'
import { buyers, drills } from './catalog'
import { button, h2, panel, secondary } from './layout'
import { freshObservations, buildReviewPlans, repeatPracticePath, retentionIntervals, type ReviewPlan } from './retention'
import type { Result } from './services'

function Playbook({plan,sessions,now}:{plan:ReviewPlan;sessions:Result[];now:number}){
  const [entries,setEntries]=useState<JournalEntry[]>([])
  const [note,setNote]=useState('')
  const [clip,setClip]=useState('')
  const [message,setMessage]=useState('')
  const [saving,setSaving]=useState(false)
  const [revealed,setRevealed]=useState(false)
  const cycle=reviewCycle(plan)
  useEffect(()=>{
    let alive=true
    void readReviews<JournalEntry>().then(rows=>{if(alive)setEntries(rows)}).catch(()=>setMessage('Review history unavailable.'))
    return ()=>{alive=false}
  },[cycle])
  const evidence=reviewEvidence(plan,entries,sessions,now)
  async function saveCorrection(){
    setSaving(true)
    try{
      const db=await openNexus()
      try{
        const item=makeMemory('note',plan.skill.correction||'',plan.skill.name+' · Practice correction')
        await insertTranscript(db,{...item,id:'playbook:'+plan.baseline.id+':'+plan.key})
        setMessage('Saved in Notes on this device.')
      }finally{db.close()}
    }catch{setMessage('Could not save to Notes.')}
    finally{setSaving(false)}
  }
  async function log(kind:JournalEntry['kind'],result:JournalEntry['result']){
    if(saving)return
    setSaving(true)
    const entry:JournalEntry={id:crypto.randomUUID(),cycle,at:Date.now(),kind,result,
      ...(kind==='mission'?{text:note.trim()}:kind==='recall'?{clip}:{})}
    try{
      await putReview(entry)
      setEntries(old=>[entry,...old])
      if(kind==='mission')setNote('')
      if(kind==='recall')setClip('')
      setMessage('Saved on this device. Scored checks are unchanged.')
    }catch{setMessage('Could not save this reflection. Try again before leaving.')}
    finally{setSaving(false)}
  }
  return <details className="mt-3 border-t border-border pt-3 text-sm">
    <summary className="cursor-pointer font-medium">Personal playbook · {plan.skill.name}</summary>
    <div className="mt-3 space-y-3">
      <p>Without looking, explain what you would change about {plan.skill.name.toLowerCase()}. Give an example.</p>
      <SoloPractice title={'Recall · '+plan.skill.name} prompt="Say the correction in your own words, then give an example." onSaved={row=>{setClip(row.id);setRevealed(false)}}/>
      <button className={secondary} onClick={()=>setRevealed(!revealed)}>{revealed?'Hide correction':'Compare with correction'}</button>
      {revealed&&<div className="space-y-2 rounded-xl bg-accent p-3">
        <p>{plan.skill.correction}</p>
        <button className={secondary} disabled={saving} onClick={()=>void saveCorrection()}>Save correction to Notes</button>
        <button className={secondary} disabled={saving} onClick={()=>void log('explanation','explained')}>I can explain this</button>
        {clip&&<div className="flex flex-wrap gap-2">
          <button className={secondary} disabled={saving} onClick={()=>void log('recall','remembered')}>I recalled it</button>
          <button className={secondary} disabled={saving} onClick={()=>void log('recall','prompted')}>I needed the tip</button>
        </div>}
        <p className="text-xs">Self-review only. Record a response above to log recall.</p>
      </div>}
      {plan.baseline.config.mode==="call"&&<p className="text-xs text-muted">For consistent practice, finish the scheduled checks and score 7+ in three new buyer situations at least a day apart, spanning 14 days. A lower first encounter resets this streak.</p>}
      <dl className="divide-y divide-border">{evidence.stages.map(([name,label])=><div key={name} className="flex justify-between gap-2 py-2"><dt>{name}</dt><dd className="text-right text-xs text-muted">{label}</dd></div>)}</dl>
      <SoloPractice title="Respond under pressure" prompt={triggerFor(plan.skill.name)}/>
      <p className="font-medium">Real-world mission</p>
      <p>Use this technique in your next conversation. What did you say, and how did the listener respond?</p>
      <textarea aria-label="Mission reflection" value={note} onChange={e=>setNote(e.target.value)} className="w-full rounded-xl border border-border bg-card p-3"/>
      <button className={secondary} disabled={!note.trim()||saving} onClick={()=>void log('mission','reflection')}>Save reflection</button>
      {message&&<p role="status">{message}</p>}
      {evidence.history.length>0&&<ol className="space-y-2 text-xs text-muted">{evidence.history.map(e=><li key={e.id} className="break-words">{new Date(e.at).toLocaleDateString()} · Self-reported · {e.text||e.result}</li>)}</ol>}
    </div>
  </details>
}

function ReviewCard({plan,now,sessions}:{plan:ReviewPlan;now:number;sessions:Result[]}){
  const p=plan, due=p.dueAt!==null&&p.dueAt<=now
  const drill=drills.find(d=>d.id===p.skill.nextDrill&&d.id!=='benchmark-speaking')
  const date=p.dueAt===null?'Review sequence complete':due?'Ready to review':'Next check '+new Date(p.dueAt).toLocaleDateString(undefined,{month:'short',day:'numeric'})
  return <article className="rounded-xl border border-border bg-background p-3">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-sm font-semibold">{p.skill.name} · {p.baseline.config.track==='flow'?'Apply':'Practice'}</h3><span className="text-xs font-medium text-primary">{date}</span></div>
    <p className="mt-1 text-sm text-muted">{p.baseline.config.title} · {p.baseline.config.subtitle}</p>
    <p className="mt-2 text-sm">Initial {p.baseline.score.skills.find(s=>s.name===p.skill.name)?.value.toFixed(1)} / 10 · Latest comparable {p.latestValue.toFixed(1)} / 10</p>
    <div className="mt-2 flex items-center gap-3"><div className="h-1.5 flex-1 rounded-full bg-secondary" role="progressbar" aria-label="Scheduled review passes" aria-valuemin={0} aria-valuemax={retentionIntervals.length} aria-valuenow={p.passes}><div className="h-full rounded-full bg-primary" style={{width:p.passes/retentionIntervals.length*100+'%'}}/></div><span className="text-xs text-muted">{p.passes}/{retentionIntervals.length} checks</span></div>
    {p.lastFailure&&<p className="mt-2 text-xs text-muted">The last repeat was below 7/10. Review intervals reset to practise the correction again.</p>}
    {p.transfer&&<p className="mt-2 text-xs text-muted">Also observed in a different {p.baseline.config.track==='flow'?'buyer situation':'drill'}: {p.transfer.result.config.title}, {p.transfer.value.toFixed(1)}/10. This is not a direct score comparison.</p>}
    {p.dueAt!==null?<><details className="mt-3 border-t border-border pt-2 text-sm"><summary className="cursor-pointer font-medium">Recall the correction, then reveal the tip</summary><p className="mt-2 text-muted">{p.skill.correction}</p></details><div className="mt-3 flex flex-wrap gap-2">{due?<Link className={button} state={{repeatId:p.baseline.id,customConfig:p.baseline.config.itemId==='custom-conversation'?p.baseline.config:undefined}} to={repeatPracticePath(p.baseline.config)}>Review skill</Link>:<Link className={secondary} state={{repeatId:p.baseline.id,customConfig:p.baseline.config.itemId==='custom-conversation'?p.baseline.config:undefined}} to={repeatPracticePath(p.baseline.config)}>Practise early</Link>}{drill&&<Link className={secondary} to={'/studio/train?drill='+encodeURIComponent(drill.id)}>Practice: {drill.name}</Link>}</div></>:<p className="mt-2 text-xs text-muted">Repeated performance held across the scheduled checks. Real-world use still needs verification.</p>}
    <Playbook sessions={sessions} now={now} key={reviewCycle(p)} plan={p}/>
  </article>
}
export function ReviewPanel({sessions,now}:{sessions:Result[];now:number}){
  const plans=buildReviewPlans(sessions,now)
  const objectives=goalReviews(sessions,now)
  const checks=plans.filter(p=>p.passes>0&&p.baseline.config.track==='flow'&&p.baseline.config.mode==='call')
  const unseen=buyers.flatMap(b=>b.scenarios.map(s=>({buyer:b.id,scenario:s.id})))
    .find(pair=>!sessions.some(row=>row.config.track==='flow'&&row.config.itemId===pair.buyer&&row.config.scenarioId===pair.scenario))
  const challenge=checks[0]
  const observations=checks.flatMap(plan=>freshObservations(plan,sessions,now).map(row=>({...row,skill:plan.skill.name})))

  const due=plans.filter(p=>p.dueAt!==null&&p.dueAt<=now).length
  return <section className={panel}>
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className={h2}>Skill retention</h2>{plans.length>0&&<span className="text-sm text-muted">{due} due</span>}</div>
    {objectives.length>0&&<div className="mt-4"><h3 className="font-medium">Goal reviews</h3>{objectives.map(p=><details key={p.key} className="border-b border-border text-sm">
      <summary className="py-3 cursor-pointer">{p.label}<span className="block mt-1 text-xs text-muted">{p.baseline.config.title} · {p.baseline.config.level} · {p.dueAt===null?'Completed':p.dueAt<=now?'Due now':new Date(p.dueAt).toLocaleDateString()} · {p.passes}/{retentionIntervals.length} checks</span></summary>
      <p>{p.note}</p>{p.misses>1&&<p className="my-2">Needs practice in {p.misses} attempts</p>}
      <Link className={secondary+' my-2'} state={{customConfig:p.baseline.config.itemId==='custom-conversation'?p.baseline.config:undefined,repeatId:p.baseline.id}} to={repeatPracticePath(p.baseline.config)}>Review goal</Link>
    </details>)}</div>}
    {challenge&&<div className="my-3 space-y-2 rounded-xl border border-border p-3 text-sm">
      <h3 className="font-medium">Unfamiliar buyer challenge</h3>
      <p className="text-xs text-muted">Try a full call without a coaching prompt. Scenarios already in your loaded history are excluded.</p>
      {unseen?<Link className={secondary} to={'/studio/flow?'+new URLSearchParams({mode:'call',...unseen,level:challenge.baseline.config.level||'beginner'}).toString()}>Try a new situation</Link>:<p>All available situations appear in your history.</p>}
      {observations.length>0&&<details><summary>First encounters since the latest repeat · {observations.length} observations</summary>
        {observations.map(o=><div className="mt-3" key={o.id+o.skill}>
          <p>{o.title} · {o.skill} {o.value.toFixed(1)}/10</p><blockquote className="text-xs text-muted">“{o.quote}”</blockquote>
        </div>)}
        <p className="mt-2 text-xs text-muted">These are separate observations. A new case alone cannot prove long-term mastery.</p>
      </details>}
    </div>}
    {!plans.length?objectives.length?null:<p className="mt-1 text-sm text-muted">Evidence-backed weaknesses will appear here for spaced practice after your first scored sessions.</p>:<><p className="mt-1 text-sm text-muted">Repeat under comparable conditions. A score of 7/10 or higher advances the schedule; reviewing early does not replace a scheduled check.</p><div className="mt-3 space-y-2">{plans.slice(0,3).map(p=><ReviewCard sessions={sessions} key={p.key} plan={p} now={now}/>)}</div>{plans.length>3&&<details className="mt-3"><summary className="cursor-pointer text-sm font-medium">Show {plans.length-3} more skills</summary><div className="mt-3 space-y-2">{plans.slice(3).map(p=><ReviewCard sessions={sessions} key={p.key} plan={p} now={now}/>)}</div></details>}</>}
  </section>
}

export function VocabularyPractice({sessions}:{sessions:Result[]}){
  const [goals,setGoals]=useState<WordGoal[]>([])
  const [phrase,setPhrase]=useState('')
  const [message,setMessage]=useState('')
  const [attempt,setAttempt]=useState('')
  const recent=sessions.find(s=>s.score.alternatives?.length&&s.score.status==='scored')
  const repeats=new Map<string,number>()
  for(const session of sessions.slice(0,20)){
    for(const row of session.score.analytics?.repeatedWords||[]){
      if(row.count>0)repeats.set(row.word,(repeats.get(row.word)||0)+1)
    }
  }
  const frequent=[...repeats].filter(([,count])=>count>=2).sort((a,b)=>b[1]-a[1]).slice(0,4)
  useEffect(()=>{void readReviews<WordGoal>().then(rows=>setGoals(rows.filter(e=>e.kind==='word'&&!e.retired))).catch(()=>setMessage('Could not load vocabulary.'))},[])
  async function save(row:WordGoal){
    try{
      await putReview(row)
      setGoals(old=>[...old.filter(w=>w.id!==row.id),...(row.retired?[]:[row])].sort((a,b)=>a.due-b.due))
      setAttempt('');setPhrase('');setMessage('Vocabulary saved locally.')
    }catch{setMessage('Could not save vocabulary on this device.')}
  }
  return <details open className={panel}>
    <summary className="cursor-pointer font-medium">Active vocabulary · {goals.filter(g=>g.due<=Date.now()).length} due</summary>
    <div className="mt-3 space-y-3 text-sm">
      {frequent.length>0&&<p>Adjacent repetitions in recent sessions · {frequent.map(([term,n])=>term+' ('+n+' sessions)').join(', ')}</p>}
      {recent&&<div className="flex flex-wrap gap-2"><span>From {recent.config.title}</span>{recent.score.alternatives?.slice(0,4).map((a,i)=><button key={i} className={secondary} onClick={()=>setPhrase(a)}>{a}</button>)}</div>}
      <form className="flex flex-wrap gap-2" onSubmit={e=>{
        e.preventDefault()
        const text=phrase.trim()
        if(!text||goals.some(w=>w.phrase.toLowerCase()===text.toLowerCase())){setMessage('Enter a new word or phrase.');return}
        void save({id:crypto.randomUUID(),kind:'word',phrase:text,at:Date.now(),passes:0,due:Date.now(),
          source:recent?.score.alternatives?.includes(text)?recent.config.itemId:undefined})
      }}>
        <input aria-label="Word or phrase" className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3" placeholder="Word or phrase" maxLength={100} value={phrase} onChange={e=>setPhrase(e.target.value)}/>
        <button className={secondary}>Add phrase</button>
      </form>
      {message&&<p role="status">{message}</p>}
      {goals.map(word=>{
        const examples=usageExamples(word,sessions)
        return <article key={word.id} className="space-y-2 border-t border-border pt-3">
          <h3 className="break-words font-medium">{word.phrase}</h3>
          <p>{word.due<=Date.now()?'Ready to practise':'Next review '+new Date(word.due).toLocaleDateString()}</p>
          <SoloPractice label="Practise a sentence" title="Vocabulary" prompt={'Use “'+word.phrase+'” in an everyday situation. Say the same thing again in simpler words. Which version fits the listener?'} onSaved={()=>setAttempt(word.id)}/>
          {attempt===word.id&&<div className="flex flex-wrap gap-2">
            <button className={secondary} disabled={word.due>Date.now()} onClick={()=>void save(nextWordCheck(word,true,Date.now()))}>I used it naturally</button>
            <button className={secondary} onClick={()=>void save(nextWordCheck(word,false,Date.now()))}>Try tomorrow</button>
          </div>}
          <p className="text-xs text-muted">Self-rated schedule · {examples.length} later transcripts used this phrase before a matching prompt. This does not assess correctness.</p>
          {examples.slice(0,3).map(e=><blockquote key={e.id} className="break-words text-xs">{e.title} · “{e.quote}”</blockquote>)}
          <button className={secondary} onClick={()=>void save({...word,retired:true})}>Retire phrase</button>
        </article>
      })}
    </div>
  </details>
}
