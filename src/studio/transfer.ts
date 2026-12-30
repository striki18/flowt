import type {Result} from './services'

const norm=(s:string)=>s.toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim()
function evidence(row:Result,quote?:string,turn?:number){
  if(!quote||norm(quote).length<3)return -1
  return row.transcript.findIndex((t,i)=>(turn===undefined||turn===i)&&t.speaker==='user'&&norm(t.text).includes(norm(quote)))
}
export function retryMoment(row:Result){
  if(row.config.title.startsWith('Replay · '))return
  const candidates=[
    ...(row.score.goals||[]).map(g=>({...g,name:g.label,turn:g.turn})),
    ...(row.score.behaviours||[]).map(b=>({...b,name:b.id})),
    ...row.score.skills.filter(s=>s.value<7).sort((a,b)=>a.value-b.value)
      .flatMap(s=>(s.evidence||[]).map(quote=>({status:'developing',name:s.name,quote,note:s.correction,turn:undefined})))
  ]
  for(const item of candidates){
    if(item.status!=='developing'||!item.note)continue
    const index=evidence(row,item.quote,item.turn)
    if(index<0)continue
    const prompt=row.transcript.slice(0,index).reverse().find(t=>t.speaker==='coach')?.text||row.config.prompts[0]
    if(!prompt)continue
    const practice=prompt.slice(0,2500)+'\nRetry '+item.name+' — '+item.note.slice(0,800)+'\nRevise “'+item.quote!.slice(0,500)+'” in your own words.'
    return {index,name:item.name,correction:item.note,prompt,practice}
  }
}

// Transfer checks use another task. They never count towards a same-task review or unlock.
const targets:Record<string,string[]>={
 Precision:['workwords-precision','workwords-sentences','negotiation-close'],
 Structure:['presentation','workwords-executive','organize-thoughts'],
 Opener:['hook-practice','presentation'],
 Close:['persuade-me','one-minute-talk','presentation'],
 Explanation:['explain-simply','state-point-first'],
 'Content understanding':['explain-simply','support-opinion'],
 'Audience engagement':['hook-practice','adapt-to-listener'],
 'Question handling':['workwords-respond','handle-the-derail','answer-directly'],
 'Time management':['one-minute-talk','pace-control'],
 Transitions:['organize-thoughts','story-arc'],
 Persuasion:['persuade-me','presentation'],
 'Audience adaptation':['workwords-phrases','adapt-to-listener','presentation'],
 'Boundary setting':['business-disagree','negotiation-boundaries'],
 'Concession management':['negotiation-package','negotiation-concessions'],
 'Agreement clarity':['business-recap','negotiation-close'],
 confidence:['presentation','state-point-first','negotiation-anchor','business-brief'],
 assertiveness:['business-disagree','workwords-diplomacy','negotiation-boundaries','steer-the-conversation'],
 empathy:['business-apology','negotiation-interests','business-feedback'],
 composure:['handle-the-derail','negotiation-pressure','reset-mid-sentence'],
 awareness:['adapt-to-listener','negotiation-interests','business-scope'],
 influence:['presentation','persuade-me','negotiation-concessions','business-brief'],
 Articulation:['crisp-consonants','business-update','negotiation-anchor'],
 Fluency:['no-fillers','negotiation-close','impromptu-talk'],
 Pace:['pace-control','business-results','negotiation-package'],
 Pauses:['pause-practice','negotiation-anchor','one-minute-talk'],
 'Vocal variety':['pace-control','story-arc','negotiation-pressure','toast-and-thanks'],
 Vocabulary:['workwords-terms','workwords-phrases','better-verbs','negotiation-protect-value','business-feedback'],
 Control:['reset-mid-sentence','negotiation-pressure','business-disagree'],
 Clarity:['workwords-jargon','be-precise','negotiation-close','business-delegate'],
}
export function transferCue(id:string,key:string|null){
 if(!key||!Object.hasOwn(targets,key)||!targets[key].includes(id))return ''
 const actions:Record<string,string>={
   Explanation:'Explain the point in your own words.',
   'Content understanding':'Use one accurate example.',
   'Audience engagement':'Connect your point to a listener’s need.',
   'Question handling':'Answer the concern before returning to your point.',
   'Time management':'Keep one example and leave time to close.',
   Transitions:'Link each idea to the one before it.',
   Precision:'State a fact and make the limits of your claim clear.',
   Structure:'Use a clear opening, example and conclusion.',
   Opener:'Start with a question your audience cares about.',
   Close:'End with one specific request.',
   Persuasion:'Give one benefit and acknowledge a drawback.',
   'Audience adaptation':'Respond to the specific concern you hear.',
   'Boundary setting':'Hold your limit while offering an alternative.',
   'Concession management':'Say what you need in exchange before changing the offer.',
   'Agreement clarity':'Confirm the terms and the next action.',
   confidence:'State your point directly and give a reason.',
   assertiveness:'State your limit or request clearly and respectfully.',
   empathy:'Acknowledge the concern you hear before responding.',
   awareness:'Adapt your response to what the listener needs.',
   influence:'Explain the trade-off and leave room to decline.',
   Articulation:'Keep word endings clear when you speed up.',
   Fluency:'Replace a filler with a quiet beat.',
   Pace:'Slow down on the key detail.',
   Pauses:'Pause before the most important point.',
   'Vocal variety':'Change your emphasis on the key phrase.',
   Vocabulary:'Replace a vague word with a precise one.',
   Control:'If interrupted, return to your main point.',
   Clarity:'Make the central point in one sentence.'
 }
 return actions[key]
}
export function transferFor(scored:Result[],preferred:string[]=[]){
 const rows=scored.filter(r=>!r.config.benchmark&&!r.config.title.startsWith('Replay · ')).sort((a,b)=>b.finishedAt-a.finishedAt)
 const priorWeak=new Map<string,Result>()
 const pending=new Map<string,Result>()
 const observations=(r:Result)=>[
   ...(r.score.behaviours||[]).filter(b=>b.status!=='unobserved'&&evidence(r,b.quote,b.turn)>=0)
    .map(b=>({key:b.id,weak:b.status==='developing'})),
   ...r.score.skills.filter(s=>s.evidence?.some(q=>evidence(r,q)>=0)).map(s=>({key:s.name,weak:s.value<7}))
 ]
 for(const row of [...rows].reverse()){
   for(const {key,weak} of observations(row)){
     if(!Object.hasOwn(targets,key))continue
     const source=pending.get(key)
     if(weak){
       const prev=priorWeak.get(key)
       if(prev&&prev.id!==row.id&&prev.finishedAt<row.finishedAt&&prev.config.level===row.config.level&&prev.config.track===row.config.track&&prev.score.model===row.score.model&&prev.score.rubricVersion===row.score.rubricVersion)pending.set(key,row)
       priorWeak.set(key,row)
     }
     else if(source&&row.finishedAt>source.finishedAt&&source.config.itemId!==row.config.itemId&&
       source.score.model===row.score.model&&source.score.rubricVersion===row.score.rubricVersion&&
       !!source.score.audioAnalyzed===!!row.score.audioAnalyzed)pending.delete(key)
     if(!weak)priorWeak.delete(key)
   }
 }
 const choices=[...pending].flatMap(([key,row])=>targets[key].filter(id=>id!==row.config.itemId&&
   !rows.some(r=>r.finishedAt>row.finishedAt&&r.config.itemId===id)).map(id=>({id,key,row})))
 return choices.sort((a,b)=>Number(preferred.includes(b.id))-Number(preferred.includes(a.id))||
   b.row.finishedAt-a.row.finishedAt)[0]
}
