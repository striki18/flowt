import type {Assessment, GoalCheck} from './services'
import {fillerClaim} from './comparison'

// The browser has model replay locations only. On Android, the scorecard also
// uses the independent on-device check before it shows a count.
export const confirmedFillerCount = (_score:Assessment):number|undefined => undefined

export function fillerSummary(count:number|undefined){
  return count===undefined?'Unverified':count===0?'None confirmed':String(count)
}

export function goalVerdict(goal:GoalCheck|undefined,fillers?:number){
  if(!goal||goal.status==='unobserved'||(fillers===undefined&&fillerClaim.test(goal.label+' '+(goal.note||''))))return 'Unverified'
  return goal.status==='achieved'?'Met':'Not yet'
}

export function coachingCopy(value:string|undefined,fillers?:number){
  const text=(value||'').split(/\s+Attempt \d+\s*\u00b7\s*\d+(?:\.\d+)?\s*\/\s*10/i)[0]
  return (fillers===undefined&&fillerClaim.test(text))||
    /\b(?:zero|0|no) (?:audible |detectable )?(?:fillers|hesitations)\b|\bfiller[- ]free\b/i.test(text)?'':text
}

export function assessmentLabel(score:Assessment){
  return score.status==='scored'&&score.goals?.some(g=>goalVerdict(g,confirmedFillerCount(score))!=='Unverified')
    ? 'Goals reviewed':'Unverified'
}
