import {goalVerdict} from './assessment-display'
import {excluded,sameReviewConditions} from './comparison'
import type {Result} from './services'

const normalize=(text:string)=>text.toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim()

export function hasLearnerSpeech(result:Result){
  return result.transcript.some(turn=>turn.speaker==='user'&&/[\p{L}\p{N}]/u.test(turn.text))
}

function reviewedGoals(result:Result,fillers?:number){
  return (result.score.goals||[]).slice(0,4).map(goal=>{
    const quote=normalize(goal.quote||'')
    const anchored=quote.length>=3&&result.transcript.some((turn,index)=>
      turn.speaker==='user'&&(goal.turn===undefined||goal.turn===index)&&normalize(turn.text).includes(quote))
    const verdict=anchored&&result.score.status!=='failed'?goalVerdict(goal,fillers):'Unverified' as const
    return {goal,verdict}
  })
}

const met=(rows:{verdict:string}[])=>rows.filter(row=>row.verdict==='Met').length

export function sessionReview(result:Result,sessions:Result[],confirmedFillers:(row:Result)=>number|undefined){
  const current=reviewedGoals(result,confirmedFillers(result))
  const verified=current.filter(row=>row.verdict!=='Unverified')
  const earlier=sessions.filter(row=>row.id!==result.id&&row.finishedAt<result.finishedAt&&!excluded(row.id)&&
    hasLearnerSpeech(row)&&sameReviewConditions(row,result))
    .sort((a,b)=>a.finishedAt-b.finishedAt)
  const first=earlier.find(row=>reviewedGoals(row,confirmedFillers(row)).some(item=>item.verdict!=='Unverified'))
  const firstGoals=first?reviewedGoals(first,confirmedFillers(first)):[]
  const paired=current.map(item=>({...item,before:firstGoals.find(old=>old.goal.label===item.goal.label)?.verdict}))
  const common=paired.filter(item=>item.verdict!=='Unverified'&&item.before!==undefined&&item.before!=='Unverified')
  return {
    rows:paired,
    first,
    total:common.length||verified.length,
    currentMet:met(common.length?common:verified),
    firstMet:common.length?common.filter(item=>item.before==='Met').length:undefined,
  }
}
