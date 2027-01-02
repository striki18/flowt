import {trackSkills,audioTrackSkills,type TrackSkill} from '../../supabase/functions/flowt-api/track-skills'
import {excluded,validScoredAttempt} from './comparison'
import {coachingCopy,confirmedFillerCount} from './assessment-display'
import type {Result} from './services'
import {sameCoachingScenario} from '../../supabase/functions/flowt-api/coaching-rounds'
import {sessionReview} from './session-review'

type Metric = TrackSkill | 'Speaking rate' | 'Pauses per minute'
export type Comparison = {skill:Metric;first:number;final:number;count:number}
type Rating = {skill:TrackSkill;value:number;quote:string}

const normalize = (text:string) => text.normalize('NFKC').toLowerCase().replace(/[‘’]/g,"'").replace(/[^\p{L}\p{N}']+/gu,' ').trim()
const includes = (text:string,phrase:string) => (' '+normalize(text)+' ').includes(' '+normalize(phrase)+' ')
const measured=(value:number|undefined):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>=0
const eligible=(row:Result)=>!row.config.benchmark&&!excluded(row.id)&&row.score.status!=='failed'&&!row.score.coverage?.assisted
const goodAudio=(row:Result)=>row.score.audioAnalyzed&&row.score.coverage?.eligible===true&&!row.score.coverage.uncertain&&!row.score.coverage.reviewTimes?.length

function anchored(row:Result,quote:string,first=0,last=row.transcript.length-1){
 return normalize(quote).length>=3&&row.transcript.slice(first,last+1).some(turn=>turn.speaker==='user'&&includes(turn.text,quote))
}
export function takeRatings(row:Result,take:NonNullable<Result['score']['coachingTakes']>[number]):Rating[]{
 return (take.ratings??[]).filter(r=>trackSkills.includes(r.skill)&&r.value>=1&&r.value<=10&&
   (!audioTrackSkills.has(r.skill)||row.score.audioAnalyzed===true)&&anchored(row,r.quote,take.first,take.last))
}

const skillNames:Partial<Record<string,TrackSkill>>={
 Articulation:'Articulation',Structure:'Sentence flow',Control:'Control','Story control':'Control',
 Pace:'Pace',Pauses:'Pauses',Fluency:'Fluency',Vocabulary:'Vocabulary'
}
function finalRatings(row:Result){
 if(!eligible(row))return []
 const latest=row.score.coachingTakes?.at(-1)
 const bySkill=new Map((latest?takeRatings(row,latest):[]).map(r=>[r.skill,r.value]))
 if(validScoredAttempt(row)&&(row.score.coachingTakes?.length??0)<2){
   for(const item of row.score.skills){
     const skill=skillNames[item.name]
     if(skill&&!bySkill.has(skill)&&item.value>=1&&item.value<=10&&(!audioTrackSkills.has(skill)||goodAudio(row))&&
       item.evidence?.some(quote=>anchored(row,quote)))bySkill.set(skill,item.value)
   }
 }
 return [...bySkill].map(([skill,value])=>({skill,value}))
}

function sameRubric(a:Result,b:Result){
 return a.score.model===b.score.model&&a.score.rubricVersion===b.score.rubricVersion&&!!a.score.model&&!!a.score.rubricVersion
}
function attemptPair(row:Result,byId:Map<string,Result>){
 if(!eligible(row))return
 const takes=row.score.coachingTakes??[]
 const finalTake=takes.at(-1)
 const firstTake=finalTake&&takes.find(t=>t.prompt===finalTake.prompt)
 let start:Result|undefined
 if(firstTake===finalTake&&takes.length<=1){
   const seen=new Set([row.id])
   for(let id=row.score.coachedFrom;id&&!seen.has(id);){
     seen.add(id)
     const previous=byId.get(id)
     if(!previous||!eligible(previous)||!sameRubric(previous,row)||previous.finishedAt>=row.finishedAt||
       !sameCoachingScenario(previous.config,row.config)||previous.config.scenarioVersion!==row.config.scenarioVersion||
       previous.config.variant!==row.config.variant||previous.config.recall!==row.config.recall||
       previous.config.recallCue!==row.config.recallCue)break
     start=previous
     id=previous.score.coachedFrom
   }
 }
 if(!start&&(!firstTake||!finalTake||firstTake===finalTake))return
 return {start,firstTake,finalTake}
}
function paired(row:Result,byId:Map<string,Result>):Comparison[]{
 const pair=attemptPair(row,byId)
 if(!pair)return []
 const {start,firstTake,finalTake}=pair
 const startTake=start?.score.coachingTakes?.[0]
 const before=start?((start.score.coachingTakes?.length??0)>1&&startTake?takeRatings(start,startTake):finalRatings(start)):
   firstTake?takeRatings(row,firstTake):[]
 const after=start?finalRatings(row):finalTake?takeRatings(row,finalTake):[]
 const result:Comparison[]=before.flatMap(({skill,value})=>{
   const match=after.find(r=>r.skill===skill)
   return match?[{skill,first:value,final:match.value,count:1}]:[]
 })
 const a=start?.score.analytics,b=row.score.analytics
 if(start&&goodAudio(start)&&goodAudio(row)&&a?.source==='recording-estimate'&&b?.source==='recording-estimate'){
   if(measured(a.elapsedPace)&&measured(b.elapsedPace))result.push({skill:'Speaking rate',first:a.elapsedPace,final:b.elapsedPace,count:1})
   if(measured(a.pauses?.perMinute)&&measured(b.pauses?.perMinute))result.push({skill:'Pauses per minute',first:a.pauses.perMinute,final:b.pauses.perMinute,count:1})
 }
 return result
}
function retryFeedback(row:Result,byId:Map<string,Result>){
 const pair=attemptPair(row,byId)
 if(!pair)return
 const final=pair.finalTake
 if(!final?.verdict||!final.quote||!anchored(row,final.quote,final.first,final.last))return
 const fillers=confirmedFillerCount(row.score)
 const note=coachingCopy(final.note,fillers)
 if(!note||!coachingCopy(final.advice,fillers))return
 const firstRow=pair.start??row
 const first=pair.start?.score.coachingTakes?.[0]??pair.firstTake
 const before=first?.quote&&anchored(firstRow,first.quote,first.first,first.last)
   ?coachingCopy(first.note,confirmedFillerCount(firstRow.score)):''
 const takes=(row.score.coachingTakes??[]).filter(take=>take.prompt===final.prompt)
 const steps=takes.flatMap((take,index)=>{
   if(take===first||take===final||!take.quote||!anchored(row,take.quote,take.first,take.last))return []
   const observation=coachingCopy(take.note,fillers)
   return observation?[{attempt:index+(pair.start?2:1),observation}]:[]
 })
 return {before,note,steps}
}
export type NewWord={key:string;term:string;meaning:string;quote:string;at:number;source:string}
export function sessionComparison(row:Result,sessions:Result[]){
 return paired(row,new Map(sessions.map(session=>[session.id,session])))
}
export function retryComparison(row:Result,sessions:Result[],fillers=(result:Result)=>confirmedFillerCount(result.score)){
 const byId=new Map(sessions.map(session=>[session.id,session]))
 const pair=attemptPair(row,byId)
 const communication:{skill:string;first:number;final:number;scale:number}[]=paired(row,byId)
   .filter(item=>item.skill!=='Speaking rate'&&item.skill!=='Pauses per minute').map(item=>({...item,scale:10}))
 const taskSkills=(row.score.breakdown?.task??[]).map(name=>skillNames[name]??name)
 let drill:{label:string;first:number;final:number;scale:number;unit:string}|undefined
 if(pair?.start){
   const first=pair.start
   const before=sessionReview(first,[],fillers).rows
   const after=sessionReview(row,[],fillers).rows
   const match=after.flatMap(item=>{
     const prior=before.find(old=>old.goal.label===item.goal.label)
     return prior&&prior.verdict!=='Unverified'&&item.verdict!=='Unverified'?[{first:prior.verdict,final:item.verdict}]:[]
   })
   if(match.length)drill={label:'Comparable goals met',first:match.filter(item=>item.first==='Met').length,
     final:match.filter(item=>item.final==='Met').length,scale:match.length,unit:'goals'}
   if((first.score.coachingTakes?.length??0)<=1&&(row.score.coachingTakes?.length??0)<=1&&validScoredAttempt(first)&&validScoredAttempt(row)){
     const clarity=(result:Result)=>result.score.skills.find(skill=>skill.name==='Clarity'&&skill.value>=1&&skill.value<=10&&
       skill.evidence?.some(quote=>anchored(result,quote)))
     const composure=(result:Result)=>result.score.behaviours?.find(item=>item.id==='composure'&&item.status!=='unobserved'&&
       item.quote&&anchored(result,item.quote))
     const oldClarity=clarity(first),newClarity=clarity(row)
     const oldComposure=composure(first),newComposure=composure(row)
     if(oldClarity&&newClarity)communication.push({skill:'Clarity',first:oldClarity.value,final:newClarity.value,scale:10})
     if(oldComposure&&newComposure)communication.push({skill:'Composure',first:Number(oldComposure.status==='achieved'),
       final:Number(newComposure.status==='achieved'),scale:1})
   }
 }
 // In-session goals were assessed once. Use the saved per-take coaching
 // criterion for the drill line when both ends have evidence for it.
 if(!drill&&pair){
   const tracked=communication.find(item=>taskSkills.includes(item.skill)&&item.scale===10)
   if(tracked)drill={...tracked,label:tracked.skill,unit:'rating'}
 }
 return {pair,drill,communication,feedback:retryFeedback(row,byId)}
}
export function trackProgress(sessions:Result[],now=new Date()){
 const midnight=new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime()
 const weekStart=new Date(now.getFullYear(),now.getMonth(),now.getDate()-6).getTime()
 const sorted=[...sessions].sort((a,b)=>a.finishedAt-b.finishedAt)
 const byId=new Map(sorted.map(row=>[row.id,row]))
 const parents=new Set(sorted.filter(eligible).flatMap(row=>row.score.coachedFrom?[row.score.coachedFrom]:[]))
 const today=sorted.filter(row=>row.finishedAt>=midnight&&row.finishedAt<=+now&&!row.config.benchmark&&!excluded(row.id))
 const latest=[...sorted].reverse().find(row=>!row.config.benchmark&&!excluded(row.id))
 const totals=new Map<Metric,Comparison>()
 let pairedSessions=0
 const coachedToday=[]
 for(const row of today){
   if(parents.has(row.id))continue
   const comparison=paired(row,byId)
   if(comparison.length)pairedSessions++
   const feedback=retryFeedback(row,byId)
   if(feedback)coachedToday.push({row,...feedback})
   for(const value of comparison){
     const old=totals.get(value.skill)
     totals.set(value.skill,old?{...old,first:old.first+value.first,final:old.final+value.final,count:old.count+1}:value)
   }
 }
 const recent=sorted.filter(r=>eligible(r)&&r.finishedAt>=weekStart&&r.finishedAt<=+now&&!parents.has(r.id)).slice(-25)
 const gaps=trackSkills.flatMap(skill=>{
   const values=recent.flatMap(row=>finalRatings(row).filter(rating=>rating.skill===skill).map(rating=>rating.value))
   const count=values.filter(value=>value<7).length
   return count?[{skill,count,total:values.length}]:[]
 }).sort((a,b)=>b.count-a.count||b.count/b.total-a.count/a.total)
 const words:NewWord[]=[]
 const seen=new Set<string>()
 const previous:Result[]=[]
 for(const row of sorted){
   if(!excluded(row.id)){
     if(row.finishedAt>=midnight&&row.finishedAt<=+now)for(const word of row.score.language??[]){
       const key=normalize(word.target)
       if(!key||!word.use||word.kind==='sentence'||seen.has(key)||!anchored(row,word.quote,word.turn,word.turn)||
         !includes(word.quote,word.target)||previous.some(old=>old.transcript.some(turn=>turn.speaker==='user'&&includes(turn.text,word.target))))continue
       seen.add(key)
       if(word.meaning)words.push({key,term:word.target,meaning:word.meaning,quote:word.quote,at:row.finishedAt,source:row.id})
     }
     previous.push(row)
   }
 }
 return {latest,latestPair:latest?paired(latest,byId):[],latestFeedback:latest?retryFeedback(latest,byId):undefined,
   today:today.length,pairedSessions,coachedToday:coachedToday.reverse(),
   daily:[...totals.values()].map(row=>({...row,first:row.first/row.count,final:row.final/row.count})),gaps,words:words.reverse()}
}
