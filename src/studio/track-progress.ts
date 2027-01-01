import {goalVerdict,confirmedFillerCount} from './assessment-display'
import {excluded,learnable,sameReviewConditions} from './comparison'
import {needsAudio} from '../../supabase/functions/flowt-api/goals'
import {goalReviews,languageReviews} from './retention'
import type {GoalCheck,Result} from './services'

const detailsOnly = /\b(?:filler(?:s| words?)?|syllables?|wpm|words per minute|consonants?|pitch|volume)\b/i
const normalize = (text:string) => text.toLowerCase().replace(/[‘’]/g,"'").replace(/\s+/g,' ').trim()
function verifiedVerdict(row:Result,goal?:GoalCheck){
 if(!goal||row.score.coverage?.assisted||needsAudio(row.config.itemId,goal.label)&&
   (!row.score.audioAnalyzed||row.score.coverage?.uncertain))return 'Unverified'
 const quote=normalize(goal?.quote||'')
 if(quote.length<3||!row.transcript.some((turn,i)=>turn.speaker==='user'&&
   (goal?.turn===undefined||goal.turn===i)&&normalize(turn.text).includes(quote)))return 'Unverified'
 return goalVerdict(goal,confirmedFillerCount(row.score))
}

export function trackProgress(sessions:Result[]){
 const rows=sessions.filter(row=>!excluded(row.id)&&row.score.goals?.length).sort((a,b)=>b.finishedAt-a.finishedAt)
 const verifiedRows=rows.filter(learnable)
 const focused=(r:Result)=>(r.score.goals||[]).filter(g=>!detailsOnly.test(g.label))
 const goals=rows.find(r=>focused(r).some(g=>verifiedVerdict(r,g)==='Met'))
 const met=goals&&{row:goals,goals:focused(goals).filter(g=>verifiedVerdict(goals,g)==='Met')}
 let retry
 for(const [i,now] of rows.entries()){
   const previous=rows.slice(i+1).filter(row=>sameReviewConditions(row,now)&&
      row.config.context===now.config.context&&row.config.variant===now.config.variant&&
      JSON.stringify(row.config.prompts)===JSON.stringify(now.config.prompts))
   for(const prior of previous){
     const comparisons=focused(now).flatMap(goal=>{
       const before=verifiedVerdict(prior,prior.score.goals?.find(g=>g.label===goal.label))
       const after=verifiedVerdict(now,goal)
       return before==='Unverified'||after==='Unverified'?[]:[{goal,before,after}]
     })
     const gains=comparisons.filter(g=>g.before==='Not yet'&&g.after==='Met').map(g=>g.goal)
     if(!gains.length)continue
     retry={row:now,prior,gains,slipped:comparisons.filter(g=>g.before==='Met'&&g.after==='Not yet').map(g=>g.goal),total:comparisons.length,
       before:comparisons.filter(g=>g.before==='Met').length,
       after:comparisons.filter(g=>g.after==='Met').length}
     break
   }
   if(retry)break
 }
 const held=[
   ...goalReviews(verifiedRows).filter(plan=>plan.passes>0&&verifiedVerdict(plan.latest,plan.latest.score.goals?.find(goal=>goal.label===plan.label))==='Met')
     .map(plan=>({row:plan.latest,label:plan.label,from:plan.baseline.finishedAt})),
   ...languageReviews(verifiedRows).filter(plan=>plan.passes>0&&plan.transferred).flatMap(plan=>{
     const row=verifiedRows.find(r=>r.id===plan.last)
     return row?[{row,label:plan.entry.target,from:plan.source.finishedAt}]:[]
   })
 ].filter(x=>x.row.finishedAt-x.from>=86400000&&!detailsOnly.test(x.label)).sort((a,b)=>b.row.finishedAt-a.row.finishedAt)[0]
 return {met,retry,held}
}
