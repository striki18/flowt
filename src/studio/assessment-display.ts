import type {Assessment, GoalCheck} from './services'
import {fillerClaim} from './comparison'

// The server publishes only events corroborated by both audio reviews.
// Empty evidence is not enough for the web scorecard to claim a clean take.
export function confirmedFillerCount(score:Assessment):number|undefined{
  const coverage=score.coverage
  if(coverage?.fillersVerified!==undefined){
    const events=coverage.events
    if(coverage.fillersVerified&&score.audioAnalyzed&&Array.isArray(events)&&events.length===score.analytics?.fillers&&
        events.every(e=>Number.isFinite(e.second)&&e.second>=0&&!!e.word))return events.length
    return
  }
  if(!score.audioAnalyzed||!coverage||coverage.uncertain||coverage.reviewTimes?.length)return
  const events=coverage.events
  if(!events?.length||events.length!==score.analytics?.fillers||
    events.some(event=>!Number.isFinite(event.second)||event.second<0||!event.word))return
  return events.length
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
