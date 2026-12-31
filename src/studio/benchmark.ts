import type {Result} from './services'
import {comparableScores,excluded,validScoredAttempt} from './comparison'

export const benchmarkUrl='/studio/train?drill=benchmark-speaking'
const topics=['A habit worth keeping','A skill worth learning','A routine worth changing','An activity worth trying','A useful way to save time','A simple way to help others','A way to make learning easier','A way to make meetings better']
export function benchmarkState(rows:Result[],now=Date.now()){
 const all=rows.filter(r=>r.config.benchmark&&r.config.itemId==='benchmark-speaking'&&r.duration>=15&&validScoredAttempt(r)&&!excluded(r.id)&&!r.score.coverage?.uncertain&&(r.score.coverage?.baseline??(r.score.coverage?.eligible!==false))).sort((a,b)=>a.finishedAt-b.finishedAt)
 const latest=all.at(-1)
 const series=latest?all.filter(r=>comparableScores(r,latest)):[]
 const topic=topics[all.length%topics.length]
 const due=latest?Math.max(0,Math.ceil((latest.finishedAt+7*86400000-now)/86400000)):0
 const prompt='Speak for up to two minutes about '+topic.toLowerCase()+'. State your point, give two reasons, include one real example, and finish with a concise conclusion.'
 return {all,series,latest,first:series[0],prior:series.at(-2),topic,prompt,due,label:!latest?'Start baseline':due?'In '+due+(due===1?' day':' days'):'Due now'}
}
export function delta(now:Result,then?:Result){
 if(!then||then.id===now.id)return '—'
 const diff=Math.round((now.score.overall!-then.score.overall!)*10)/10
 return (diff>0?'+':'')+diff.toFixed(1)
}
export function fillers(r?:Result){
 const a=r?.score.analytics
 if(!a?.speakingSeconds||!r?.score.audioAnalyzed||!r.score.coverage?.eligible||!Number.isFinite(a.fillers))return
 return +(a.fillers*60/a.speakingSeconds).toFixed(1)
}
