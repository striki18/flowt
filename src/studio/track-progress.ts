import {goalVerdict,confirmedFillerCount} from './assessment-display'
import {learnable,samePracticeConditions} from './comparison'
import {buildReviewPlans,goalReviews,languageReviews} from './retention'
import type {Result} from './services'

export function trackProgress(sessions:Result[]){
 const rows=sessions.filter(learnable).sort((a,b)=>b.finishedAt-a.finishedAt)
 const verdict=(r:Result,label:string)=>goalVerdict(r.score.goals?.find(g=>g.label===label),confirmedFillerCount(r.score))
 const goals=rows.find(r=>r.score.goals?.some(g=>verdict(r,g.label)==='Met'))
 const goal=goals?.score.goals?.find(g=>verdict(goals,g.label)==='Met')
 const retry=rows.flatMap((now,i)=>{
   const prior=rows.slice(i+1).find(row=>samePracticeConditions(row,now)&&
      row.config.context===now.config.context&&row.config.variant===now.config.variant&&
      JSON.stringify(row.config.prompts)===JSON.stringify(now.config.prompts))
   const goal=prior&&now.score.goals?.find(g=>verdict(now,g.label)==='Met'&&verdict(prior,g.label)==='Not yet')
   return goal?[{row:now,label:goal.label,note:goal.note}]:[]
 })[0]
 const held=[
   ...goalReviews(rows).filter(plan=>plan.passes>0).map(plan=>({row:plan.latest,label:plan.label,from:plan.baseline.finishedAt})),
   ...buildReviewPlans(rows).flatMap(plan=>plan.transfer?[{row:plan.transfer.result,label:plan.skill.name,from:plan.baseline.finishedAt}]:[]),
   ...languageReviews(rows).filter(plan=>plan.passes>0&&plan.transferred).flatMap(plan=>{
     const row=rows.find(r=>r.id===plan.last)
     return row?[{row,label:plan.entry.target,from:plan.source.finishedAt}]:[]
   })
 ].filter(x=>x.row.finishedAt-x.from>=86400000).sort((a,b)=>b.row.finishedAt-a.row.finishedAt)[0]
 return {met:goals&&goal?{row:goals,label:goal.label,note:goal.note}:undefined,retry,held}
}
