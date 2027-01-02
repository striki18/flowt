import type { Result, Skill } from './services'
import { samePracticeConditions, learnable, targetOf, fillerClaim } from './comparison'
import { scenarioVersion } from './scenario-depth'

// This is a practice schedule, not a claim of scientifically validated mastery.
// Intervals roll from the last successful qualifying check; retries shorten them.
export const retentionIntervals=[0,1,3,7,14,30] as const
const target=7
const day=86_400_000
export type ReviewPlan = {
  key:string; baseline:Result; skill:Skill; latest:Result; latestValue:number
  passes:number; dueAt:number|null; lastFailure:boolean
  firstPassAt?:number
  transfer?:{result:Result;value:number}
}
const normalize=(s:string)=>s.toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim()
function evidenceSkill(result:Result,skill:Skill) {
  const learner=result.transcript.filter(t=>t.speaker==='user').map(t=>normalize(t.text))
  return Number.isFinite(skill.value)&&skill.value>=1&&skill.value<=10&&!fillerClaim.test([skill.issue,skill.correction,skill.impact].join(' '))&&
    !!skill.evidence?.some(e=>typeof e==='string'&&normalize(e).length>=3&&learner.some(t=>t.includes(normalize(e))))
}
function eligible(r:Result,now:number) {
  return learnable(r)&&r.finishedAt>0&&r.finishedAt<=now&&
    !!r.score.model&&!!r.config.level&&!r.config.benchmark&&
    (r.config.track==='train'||r.config.scenarioVersion===scenarioVersion)
}
function distinctTask(a:Result,b:Result){
  return a.config.track===b.config.track&&
    (a.config.itemId!==b.config.itemId||a.config.scenarioId!==b.config.scenarioId)&&
    a.config.mode===b.config.mode&&a.config.scenarioVersion===b.config.scenarioVersion&&
    a.score.model===b.score.model&&a.score.rubricVersion===b.score.rubricVersion&&
    a.score.transcriptEvidence?.source===b.score.transcriptEvidence?.source&&
    !!a.score.audioAnalyzed===!!b.score.audioAnalyzed
}
export function buildReviewPlans(sessions:Result[],now=Date.now()):ReviewPlan[]{
  const plans=new Map<string,ReviewPlan>()
  const seen=new Set<string>()
  const pending=new Map<string,Result>()
  const ordered=sessions.filter(r=>eligible(r,now)).sort((a,b)=>a.finishedAt-b.finishedAt||a.id.localeCompare(b.id))
  for(const r of ordered){
    if(seen.has(r.id))continue
    seen.add(r.id)
    for(const skill of r.score.skills.filter(s=>evidenceSkill(r,s))){
      const key=JSON.stringify([r.config.track,r.config.itemId,r.config.mode,r.config.scenarioId,r.config.level,skill.name,targetOf(r.config),...(r.score.transcriptEvidence?.source?[r.score.transcriptEvidence.source]:[])])+(['presentation','custom-conversation','remix','solo'].includes(r.config.itemId)?JSON.stringify([r.config.title,r.config.context]):'')
      // Cross-task observations never advance the original schedule.
      if(skill.value>=target&&!targetOf(r.config)){
        for(const other of plans.values()){
          if(other.skill.name!==skill.name||other.passes===0||targetOf(other.baseline.config))continue
          if(other.baseline.config.level!==r.config.level||!distinctTask(other.baseline,r))continue
          if(r.finishedAt<=(other.firstPassAt??other.baseline.finishedAt))continue
          other.transfer={result:r,value:skill.value}
        }
      }
      let p=plans.get(key)
      if(!p){
        // One low mark is a coaching observation, not a recurring weakness.
        const prior=pending.get(key)
        if(skill.value>=target){pending.delete(key);continue}
        if(!prior||!samePracticeConditions(prior,r)||r.finishedAt<=prior.finishedAt){
          pending.set(key,r);continue
        }
        pending.delete(key)
      }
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
          p.firstPassAt=undefined;p.passes=0;p.dueAt=r.finishedAt+day;p.lastFailure=true;p.transfer=undefined
          if(skill.correction?.trim())p.skill={...p.skill,correction:skill.correction,nextDrill:skill.nextDrill||p.skill.nextDrill}
        }else if(p.dueAt!==null&&r.finishedAt>=p.dueAt){
          p.firstPassAt??=r.finishedAt
          p.passes++
          p.dueAt=p.passes>=retentionIntervals.length?null:r.finishedAt+retentionIntervals[p.passes]*day
          p.lastFailure=false
        }
      }
    }
  }
  return [...plans.values()].sort((a,b)=>(a.dueAt??Infinity)-(b.dueAt??Infinity)||a.latestValue-b.latestValue||a.key.localeCompare(b.key))
}
export function repeatPracticePath(config:Result['config']){
  if(config.itemId==='interview')return '/studio/flow?interview=1'
  const query=new URLSearchParams()
  if(config.itemId==='custom-conversation')return '/studio/flow?custom=1'
  if(config.itemId==='solo'||config.itemId==='remix')return '/studio/flow?'+config.itemId+'=1'
  if(config.track==='flow'){
    if(config.mode)query.set('mode',config.mode)
    query.set('buyer',config.itemId)
    if(config.scenarioId)query.set('scenario',config.scenarioId)
    if(config.salesTier)query.set('tier',String(config.salesTier))
  }else query.set('drill',config.itemId)
  query.set('level',config.level||'beginner')
  return '/studio/'+(config.itemId==='presentation'?'flow':config.track)+'?'+query.toString()
}

export type JournalEntry = {
  id:string; cycle:string; at:number; kind:'recall'|'mission'|'explanation'
  result:'remembered'|'prompted'|'reflection'|'explained'; text?:string; clip?:string
}
export const reviewCycle=(plan:ReviewPlan)=>JSON.stringify([plan.key,plan.baseline.id,plan.skill.correction])
export function reviewEvidence(plan:ReviewPlan,entries:JournalEntry[],sessions:Result[]=[],now=Date.now()){
  const history=entries.filter(e=>e.cycle===reviewCycle(plan)).sort((a,b)=>b.at-a.at)
  const recall=history.filter(e=>e.kind==='recall')
  const latestRecall=recall[0]
  const mission=history.find(e=>e.kind==='mission')
  const explained=history.some(e=>e.kind==='explanation')
  const recalled=latestRecall?.result==='remembered'
  // These are separate observations. Neither a self-rating nor a strong
  // repeat alone can establish spontaneous transfer or internalisation.
  const sustained=independentPractice(plan,sessions,now)
  const stages=[
    ['Introduced','Correction recorded'],
    ['Understood',explained?'Self-assessed explanation':'Explain in your own words'],
    ['Recalled',recalled?'Self-reported recall':'Try without the tip'],
    ['Applied',plan.passes>0?plan.passes+' comparable checks passed':'Awaiting scored repeat'],
    ['Transferred',plan.transfer?'Observed on a different task':'Awaiting a different task'],
    ['Internalised',sustained.ready?'Consistent in practice · real-world use unverified':sustained.count?'Independent practice · '+sustained.count+' days over '+sustained.span+' days':'Needs repeated unprompted evidence'],
  ]
  return {history,latestRecall,mission,stages,sustained}
}

export function triggerFor(skill:string){
  if(/discovery|objection|selling|negotiat|persua/i.test(skill))return 'A buyer says “We already have a supplier.” Respond without a prepared script.'
  if(/pace|filler|pause|fluency/i.test(skill))return 'You lose your next word halfway through a sentence. Recover and finish the point.'
  if(/clarity|concise|structure|story/i.test(skill))return 'Someone interrupts with “What is your main point?” Respond in 15 seconds.'
  return 'Your listener challenges your last statement. Respond, then bring the conversation back to your goal.'
}

export type WordGoal={id:string;kind:'word';phrase:string;at:number;due:number;passes:number;source?:string;meaning?:string;context?:string;retired?:boolean}
const lexical=(text:string)=>' '+(text.toLowerCase().normalize('NFC').match(/[\p{L}\p{M}\p{N}]+/gu)||[]).join(' ')+' '
export function usageExamples(word:WordGoal,sessions:Result[]){
  const target=lexical(word.phrase)
  if(!target.trim())return []
  const seen=new Set<string>()
  return sessions.flatMap(session=>{
    if(!learnable(session)||session.finishedAt<=word.at||seen.has(session.id)||session.config.itemId===word.source)return []
    seen.add(session.id)
    if([session.config.context,...session.config.prompts].some(text=>lexical(text).includes(target)))return []
    for(const turn of session.transcript){
      if(!lexical(turn.text).includes(target))continue
      if(turn.speaker!=='user')break
      return [{id:session.id,date:session.finishedAt,title:session.config.title,quote:turn.text}]
    }
    return []
  })
}
export function nextWordCheck(word:WordGoal,remembered:boolean,at:number):WordGoal{
  if(remembered&&at<word.due)return word
  const passes=remembered?Math.min(5,word.passes+1):0
  return {...word,passes,due:at+[1,3,7,14,30,30][passes]*day}
}

// Only the first encounter with a buyer situation can be a fresh test.
// A missing transcript, different rubric or an earlier coached encounter
// cannot establish independent use.
export function freshObservations(plan:ReviewPlan,sessions:Result[],now:number,since=plan.latest.finishedAt){
  const seen=new Set<string>()
  const observations:{id:string;title:string;date:number;value:number;quote:string}[]=[]
  const baseline=plan.baseline
  if(!plan.passes||baseline.config.track!=='flow'||baseline.config.mode!=='call')return observations
  for(const row of [...sessions].sort((a,b)=>a.finishedAt-b.finishedAt)){
    if(row.config.track!=='flow'||!row.config.scenarioId)continue
    const key=JSON.stringify([row.config.itemId,row.config.scenarioId])
    if(seen.has(key))continue
    seen.add(key)
    if(row.finishedAt<=since||row.finishedAt>now||!eligible(row,now)||
      !distinctTask(baseline,row)||row.config.level!==baseline.config.level)continue
    const skill=row.score.skills.find(s=>s.name===plan.skill.name&&evidenceSkill(row,s))
    if(!skill)continue
    const index=row.transcript.findIndex(t=>t.speaker==='user'&&skill.evidence?.some(e=>normalize(e).length>=3&&normalize(t.text).includes(normalize(e))))
    if(index<0)continue
    const before=row.transcript.slice(0,index).filter(t=>t.speaker==='coach').map(t=>normalize(t.text))
    const correction=normalize(plan.skill.correction||'')
    if(before.some(text=>text.includes('coach feedback')||(correction&&text.includes(correction))))continue
    observations.push({id:row.id,date:row.finishedAt,title:row.config.title+' · '+row.config.subtitle,value:skill.value,quote:row.transcript[index].text})
  }
  return observations
}

// Product evidence rule. Count distinct first encounters, never prompted repeats.
// Keep successes across later comparable passes, reset after a low fresh attempt.
export function independentPractice(plan:ReviewPlan,sessions:Result[],now:number){
  const rows=freshObservations(plan,sessions,now,plan.firstPassAt??plan.latest.finishedAt)
  const days:number[]=[]
  const used=new Set<string>()
  for(const row of rows){
    if(used.has(row.id))continue
    used.add(row.id)
    if(row.value<target){days.length=0;continue}
    if(!days.length||row.date-days[days.length-1]>=day)days.push(row.date)
  }
  const span=days.length?Math.floor((days[days.length-1]-days[0])/day):0
  return {count:days.length,span,ready:plan.passes>=retentionIntervals.length&&days.length>=3&&span>=14}
}

// Goal evidence stays categorical. Never convert a checklist result into a skill score.
export type GoalPlan={key:string;label:string;baseline:Result;latest:Result;note:string;passes:number;misses:number;dueAt:number|null}
export function goalReviews(sessions:Result[],now=Date.now()){
  const plans=new Map<string,GoalPlan>()
  const firstMiss=new Map<string,Result>()
  const seen=new Set<string>()
  for(const row of [...sessions].sort((a,b)=>a.finishedAt-b.finishedAt)){
    if(!learnable(row)||row.config.benchmark||row.finishedAt>now||!row.score.model||seen.has(row.id))continue
    seen.add(row.id)
    const c=row.config
    for(const goal of row.score.goals||[]){
      if(goal.status==='unobserved'||!goal.quote||!goal.note||normalize(goal.quote).length<3||fillerClaim.test([goal.label,goal.note].join(' ')))continue
      if(!row.transcript.some(t=>t.speaker==='user'&&normalize(t.text).includes(normalize(goal.quote!))))continue
      const key=JSON.stringify([c.track,c.itemId,targetOf(c),c.level,c.mode,c.scenarioId,c.scenarioVersion,['presentation','custom-conversation','remix','solo'].includes(c.itemId)?[c.title,c.context]:'',goal.label,row.score.rubricVersion,row.score.model,!!row.score.audioAnalyzed,...(row.score.transcriptEvidence?.source?[row.score.transcriptEvidence.source]:[])])
      const plan=plans.get(key)
      const phrase=c.itemId==='natural-phrasing'&&!!targetOf(c)
      const targetWord=phrase?'':targetOf(c)
      if(phrase&&plan&&goal.status==='achieved'&&!c.context.includes('Recall check.'))continue
      if(goal.status==='achieved')firstMiss.delete(key)
      if(goal.status==='developing'&&(!plan||plan.dueAt===null)&&!targetWord&&!phrase){
        const prior=firstMiss.get(key)
        if(!prior||prior.id===row.id||prior.finishedAt>=row.finishedAt){firstMiss.set(key,row);continue}
        firstMiss.delete(key)
      }
      const uses=row.transcript.flatMap((t,i)=>t.speaker==='user'&&targetWord&&lexical(t.text).includes(lexical(targetWord))?[i]:[])
      const used=uses.length>0
      if(targetWord&&plan&&goal.status==='achieved'){
        if(!c.context.includes('Recall check.')||row.transcript.slice(0,uses[0]).some(t=>t.speaker==='coach'&&lexical(t.text).includes(lexical(targetWord))))continue
        const original=new Set([plan.baseline,plan.latest].flatMap(r=>r.transcript.filter(t=>t.speaker==='user').map(t=>lexical(t.text))))
        const distinct=uses.flatMap(i=>row.transcript[i].text.split(/[.!?]+/).filter(line=>lexical(line).includes(lexical(targetWord))).map(lexical))
        if(!uses.some(i=>!original.has(lexical(row.transcript[i].text)))||new Set(distinct).size<2)continue
      }
      if(targetWord&&goal.status==='achieved'&&!used)continue
      if((targetWord||phrase)&&goal.status==='achieved'&&row.score.goals?.some(g=>g.status!=='achieved'))continue
      // Even a successful introduction is due for delayed recall.
      if((targetWord||phrase)&&!plan&&goal.status==='achieved'&&goal===row.score.goals?.[0]){
        plans.set(key,{key,label:goal.label,baseline:row,latest:row,note:goal.note,misses:0,passes:0,dueAt:row.finishedAt+day})
      }else if(goal.status==='developing'){
        const misses=(plan?.misses||(targetWord||phrase?0:1))+1
        plans.set(key,{key,label:goal.label,baseline:row,latest:row,note:goal.note,misses,passes:0,dueAt:row.finishedAt+(plan?.dueAt!=null?day:0)})
      }else if(plan&&plan.dueAt!==null&&row.finishedAt>plan.latest.finishedAt&&row.finishedAt>=plan.dueAt){
        plan.latest=row
        plan.passes++
        plan.dueAt=plan.passes>=retentionIntervals.length?null:row.finishedAt+retentionIntervals[plan.passes]*day
      }
    }
  }
  return [...plans.values()].sort((a,b)=>Number(b.dueAt!==null&&b.dueAt<=now)-Number(a.dueAt!==null&&a.dueAt<=now)||b.misses-a.misses||(a.dueAt??Infinity)-(b.dueAt??Infinity))
}

type Expression=NonNullable<Result['score']['language']>[number]
export type RecallPlan={entry:Expression;source:Result;due:number|null;passes:number;transferred:boolean;last:string}
const tokens=(s:string)=>s.toLowerCase().replace(/[’']/g,'').match(/[\p{L}\p{N}]+/gu)?.join(' ')||''
const contains=(text:string,key:string)=>(' '+tokens(text)+' ').includes(' '+key+' ')
const recallSteps=[1,3,7,14,30]
export function languageReviews(rows:Result[],now=Date.now()){
 const plans=new Map<string,RecallPlan>()
 const seen=new Set<string>()
 for(const r of [...rows].sort((a,b)=>a.finishedAt-b.finishedAt)){
   if(!learnable(r)||r.config.benchmark||r.finishedAt>now||seen.has(r.id))continue
   seen.add(r.id)
   const task=[r.config.context,...r.config.prompts||[]].join(' ')
   const heard=(r.score.language||[]).filter(x=>{
     const t=r.transcript[x.turn]
     return t?.speaker==='user'&&x.quote?.trim()&&t.text.includes(x.quote)&&tokens(x.target).length>=3&&x.hint?.trim()&&
       contains(x.quote,tokens(x.target))===x.use
   })
   const observed=new Set<string>()
   // A natural use needs a verified, appropriate learner quote. A model suggestion
   // or reading the answer from the drill never counts as retrieval.
   for(const e of heard){
     const key=tokens(e.target)
     if(observed.has(key))continue
     observed.add(key)
     const plan=plans.get(key)
     if(!plan){
       plans.set(key,{entry:e,source:r,due:r.finishedAt+recallSteps[0]*day,passes:0,transferred:false,last:r.id})
       continue
     }
     if(!e.use){
       plan.due=r.finishedAt+day;plan.passes=0;plan.entry=e;plan.last=r.id;plan.source=r;plan.transferred=false
       continue
     }
     if(plan.due===null||r.finishedAt<plan.due||contains(task,key)||
       r.transcript.slice(0,e.turn).some(t=>t.speaker==='coach'&&contains(t.text,key)))continue
     const different=plan.source.config.itemId!==r.config.itemId||plan.source.config.scenarioId!==r.config.scenarioId
     if(!different&&tokens(e.quote)===tokens(plan.entry.quote))continue
     plan.transferred ||= different
     plan.last=r.id
     plan.passes=Math.min(recallSteps.length,plan.passes+1)
     plan.due=plan.passes===recallSteps.length&&plan.transferred?null:r.finishedAt+day*recallSteps[Math.min(plan.passes,recallSteps.length-1)]
   }
 }
 return [...plans.values()].sort((a,b)=>(a.due??Infinity)-(b.due??Infinity))
}
export function sessionVariation(rows:Result[],id:string,level:string|undefined,now=Date.now()){
 const count=rows.filter(r=>r.config.itemId===id&&r.config.level===level&&r.turns>0).length
 const due=languageReviews(rows,now).filter(p=>p.due!==null&&p.due<=now)
 const preferred=due.filter(p=>p.source.config.itemId!==id)
 const pool=preferred.length?preferred:due
 const entry=pool[(rows.length+Math.floor(now/day))%(pool.length||1)]?.entry
 return {variant:count%15,recall:entry?.intent,recallCue:entry?.hint}
}

// Only send targets already present in the current learner transcript for a
// contextual check. Past quotes, notes and examples never enter a new call.
export function spokenTargets(rows:Result[],turns:Result['transcript'],now=Date.now()){
 const speech=turns.filter(t=>t.speaker==='user').map(t=>tokens(t.text))
 return languageReviews(rows,now).filter(p=>p.due!==null&&p.due<=now&&speech.some(s=>contains(s,tokens(p.entry.target))))
   .slice(0,3).map(p=>p.entry.target)
}

const soloSituations=[
 'a colleague hearing the idea for the first time','a manager with only a minute','a team worried about delays',
 'a friend who wants a concrete example','a listener unfamiliar with the terminology','someone who disagrees with the main point',
 'a client who needs a practical next step','a new teammate who missed the background','a group choosing between options',
 'a colleague who misunderstood you','someone asking why this matters','a team that needs encouragement',
 'a listener concerned about risk','a busy person asking for the short version','a newcomer who needs a clear takeaway'
]
export function recordingVariation(rows:Result[],id:string,title:string,level:string){
 const count=rows.filter(r=>r.config.itemId===id&&r.config.title===title&&r.config.level===level&&r.turns>0).length
 const {recall,recallCue}=sessionVariation(rows,id,level)
 const request=recall?' If relevant: '+(recallCue||recall):''
 const aim=level==='advanced'?'Anticipate an objection from':level==='intermediate'?'Adapt one detail for':'Address'
 return aim+' '+soloSituations[count%soloSituations.length]+'.'+request
}
