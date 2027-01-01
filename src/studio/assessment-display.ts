import type {Assessment, GoalCheck} from './services'

const fillerClaim = /\b(?:fillers?|hesitat\w*|filled pauses?|disfluenc\w*|um+|uh+|erm+|stall(?:ing|ed)?)\b/i

export function confirmedFillerCount(score:Assessment){
  const count=score.analytics?.fillers
  const events=score.coverage?.events
  if(!score.audioAnalyzed||!score.coverage||score.coverage.uncertain||score.coverage.reviewTimes?.length||
     count===undefined||!Number.isInteger(count)||count<0||!Array.isArray(events)||events.length!==count)return
  return count
}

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
