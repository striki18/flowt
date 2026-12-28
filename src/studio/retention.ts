import type { Result, Skill } from './services'
import { samePracticeConditions, validScoredAttempt } from './comparison'
import { scenarioVersion } from './scenario-depth'

// This is a practice schedule, not a claim of scientifically validated mastery.
// Intervals roll from the last successful qualifying check; retries shorten them.
export const retentionIntervals=[0,1,3,7,14,30] as const
const target=7
const day=86_400_000
export type ReviewPlan = {
  key:string; baseline:Result; skill:Skill; latest:Result; latestValue:number
  passes:number; dueAt:number|null; lastFailure:boolean
  transfer?:{result:Result;value:number}
}
const normalize=(s:string)=>s.toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim()
function evidenceSkill(result:Result,skill:Skill) {
  const learner=result.transcript.filter(t=>t.speaker==='user').map(t=>normalize(t.text))
  return Number.isFinite(skill.value)&&skill.value>=1&&skill.value<=10&&
    !!skill.evidence?.some(e=>typeof e==='string'&&normalize(e).length>=3&&learner.some(t=>t.includes(normalize(e))))
}
function eligible(r:Result,now:number) {
  return validScoredAttempt(r)&&r.finishedAt>0&&r.finishedAt<=now&&
    r.score.rubricVersion==='flowt-v2'&&!!r.score.model&&!!r.config.level&&!r.config.benchmark&&
    (r.config.track==='train'||r.config.scenarioVersion===scenarioVersion)
}
function distinctTask(a:Result,b:Result){
  return a.config.track===b.config.track&&
    (a.config.itemId!==b.config.itemId||a.config.scenarioId!==b.config.scenarioId)&&
    a.config.mode===b.config.mode&&a.config.scenarioVersion===b.config.scenarioVersion&&
    a.score.model===b.score.model&&a.score.rubricVersion===b.score.rubricVersion&&
    !!a.score.audioAnalyzed===!!b.score.audioAnalyzed
}
export function buildReviewPlans(sessions:Result[],now=Date.now()):ReviewPlan[]{
  const plans=new Map<string,ReviewPlan>()
  const seen=new Set<string>()
  const ordered=sessions.filter(r=>eligible(r,now)).sort((a,b)=>a.finishedAt-b.finishedAt||a.id.localeCompare(b.id))
  for(const r of ordered){
    if(seen.has(r.id))continue
    seen.add(r.id)
    for(const skill of r.score.skills.filter(s=>evidenceSkill(r,s))){
      const key=r.config.track+':'+skill.name
      let p=plans.get(key)
      if((!p||p.dueAt===null)&&skill.value<target){
        // A new observed weakness starts a new review cycle, including after a completed cycle.
        if(!skill.correction?.trim())continue
        p={key,baseline:r,skill,latest:r,latestValue:skill.value,passes:0,dueAt:r.finishedAt,lastFailure:false}
        plans.set(key,p)
        continue
      }
      if(!p||r.finishedAt<=p.baseline.finishedAt)continue
      if(samePracticeConditions(p.baseline,r)){
        p.latest=r;p.latestValue=skill.value
        if(skill.value<target){
          p.passes=0;p.dueAt=r.finishedAt+day;p.lastFailure=true;p.transfer=undefined
          if(skill.correction?.trim())p.skill={...p.skill,correction:skill.correction,nextDrill:skill.nextDrill||p.skill.nextDrill}
        }else if(p.dueAt!==null&&r.finishedAt>=p.dueAt){
          p.passes++
          p.dueAt=p.passes>=retentionIntervals.length?null:r.finishedAt+retentionIntervals[p.passes]*day
          p.lastFailure=false
        }
      }else if(p.passes>0&&skill.value>=target&&distinctTask(p.baseline,r)){
        // Independent scenario/exercise observation, not a comparable score or a claim of real-world transfer.
        p.transfer={result:r,value:skill.value}
      }
    }
  }
  return [...plans.values()].sort((a,b)=>(a.dueAt??Infinity)-(b.dueAt??Infinity)||a.latestValue-b.latestValue||a.key.localeCompare(b.key))
}
export function repeatPracticePath(config:Result['config']){
  const query=new URLSearchParams()
  if(config.track==='flow'){
    if(config.mode)query.set('mode',config.mode)
    query.set('buyer',config.itemId)
    if(config.scenarioId)query.set('scenario',config.scenarioId)
  }else query.set('drill',config.itemId)
  query.set('level',config.level||'beginner')
  return '/studio/'+config.track+'?'+query.toString()
}
