import { Link } from 'react-router'
import { drills } from './catalog'
import { button, h2, panel, secondary } from './layout'
import { buildReviewPlans, repeatPracticePath, retentionIntervals, type ReviewPlan } from './retention'
import type { Result } from './services'

function ReviewCard({plan,now}:{plan:ReviewPlan;now:number}){
  const p=plan, due=p.dueAt!==null&&p.dueAt<=now
  const drill=drills.find(d=>d.id===p.skill.nextDrill&&d.id!=='benchmark-speaking')
  const date=p.dueAt===null?'Review sequence complete':due?'Ready to review':'Next check '+new Date(p.dueAt).toLocaleDateString(undefined,{month:'short',day:'numeric'})
  return <article className="rounded-xl border border-border bg-background p-3">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-sm font-semibold">{p.skill.name} · {p.baseline.config.track==='flow'?'Flow':'Train'}</h3><span className="text-xs font-medium text-primary">{date}</span></div>
    <p className="mt-1 text-sm text-muted">{p.baseline.config.title} · {p.baseline.config.subtitle}</p>
    <p className="mt-2 text-sm">Initial {p.baseline.score.skills.find(s=>s.name===p.skill.name)?.value.toFixed(1)} / 10 · Latest comparable {p.latestValue.toFixed(1)} / 10</p>
    <div className="mt-2 flex items-center gap-3"><div className="h-1.5 flex-1 rounded-full bg-secondary" role="progressbar" aria-label="Scheduled review passes" aria-valuemin={0} aria-valuemax={retentionIntervals.length} aria-valuenow={p.passes}><div className="h-full rounded-full bg-primary" style={{width:p.passes/retentionIntervals.length*100+'%'}}/></div><span className="text-xs text-muted">{p.passes}/{retentionIntervals.length} checks</span></div>
    {p.lastFailure&&<p className="mt-2 text-xs text-muted">The last repeat was below 7/10. Review intervals reset to practise the correction again.</p>}
    {p.transfer&&<p className="mt-2 text-xs text-muted">Also observed in a different {p.baseline.config.track==='flow'?'buyer situation':'drill'}: {p.transfer.result.config.title}, {p.transfer.value.toFixed(1)}/10. This is not a direct score comparison.</p>}
    {p.dueAt!==null?<><details className="mt-3 border-t border-border pt-2 text-sm"><summary className="cursor-pointer font-medium">Recall the correction, then reveal the tip</summary><p className="mt-2 text-muted">{p.skill.correction}</p></details><div className="mt-3 flex flex-wrap gap-2">{due?<Link className={button} to={repeatPracticePath(p.baseline.config)}>Review skill</Link>:<Link className={secondary} to={repeatPracticePath(p.baseline.config)}>Practise early</Link>}{drill&&<Link className={secondary} to={'/studio/train?drill='+encodeURIComponent(drill.id)}>Train: {drill.name}</Link>}</div></>:<p className="mt-2 text-xs text-muted">Repeated performance held across the scheduled checks. Real-world use still needs verification.</p>}
  </article>
}
export function ReviewPanel({sessions,now}:{sessions:Result[];now:number}){
  const plans=buildReviewPlans(sessions,now)
  const due=plans.filter(p=>p.dueAt!==null&&p.dueAt<=now).length
  return <section className={panel}>
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className={h2}>Skill retention</h2>{plans.length>0&&<span className="text-sm text-muted">{due} due</span>}</div>
    {!plans.length?<p className="mt-1 text-sm text-muted">Evidence-backed weaknesses will appear here for spaced practice after your first scored sessions.</p>:<><p className="mt-1 text-sm text-muted">Repeat under comparable conditions. A score of 7/10 or higher advances the schedule; reviewing early does not replace a scheduled check.</p><div className="mt-3 space-y-2">{plans.slice(0,3).map(p=><ReviewCard key={p.key} plan={p} now={now}/>)}</div>{plans.length>3&&<details className="mt-3"><summary className="cursor-pointer text-sm font-medium">Show {plans.length-3} more skills</summary><div className="mt-3 space-y-2">{plans.slice(3).map(p=><ReviewCard key={p.key} plan={p} now={now}/>)}</div></details>}</>}
  </section>
}
