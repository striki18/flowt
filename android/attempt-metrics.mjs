import {corroborates} from './acoustic.mjs'

function fillerType(word){
  const text=typeof word==='string'?word.trim().toLowerCase():''
  return /^u+h*m+$/.test(text)?'um':/^u+h+$/.test(text)?'uh':undefined
}

function confirmedPhoneFillers(row,m){
  const coverage=row.score.coverage
  if(!m?.ok||m.reconstructed||!row.score.audioAnalyzed||!coverage||coverage.uncertain||coverage.reviewTimes?.length||
    !Array.isArray(m.acoustic)||!Array.isArray(coverage.events))return
  const events=coverage.events
  const serverCount=row.score.analytics?.fillers
  if((Number.isInteger(serverCount)&&serverCount!==events.length)||
    !events.every(event=>fillerType(event?.word))||!corroborates(m.acoustic,events))return
  if(events.length===0)return m.words?.aligned&&m.words.consistent&&!m.words.review?.length?0:undefined
  const byTime=[...events].sort((a,b)=>a.second-b.second)
  if(m.acoustic.every((event,i)=>event.label===fillerType(byTime[i].word)))return events.length
}

export function attemptMetrics(row,m){
  if(row.score.coverage?.fillersVerified!==undefined){
    const {coverage,analytics}=row.score
    if(analytics?.source!=='recording-verified')return {}
    const events=coverage.events
    return {pace:analytics.elapsedPace,pauses:analytics.pauses?coverage.verifiedPauses?.filter(([a,b])=>b-a>=1800).length:undefined,
      fills:coverage.fillersVerified&&Array.isArray(events)&&events.length===analytics.fillers?events.length:undefined}
  }
  if(!m?.ok||m.reconstructed)return {}
  const words=m.words
  const pace=words?.aligned&&words.matched>=.8*Math.max(words.total,words.heard)&&
    Math.abs(words.total-words.heard)<=Math.max(1,words.total*.1)?m.pace:undefined
  return {pace,fills:confirmedPhoneFillers(row,m),pauses:m.longPauseCount}
}

export function sameRetryPrompt(a,b,sameBrief=false){
  const x=a.config,y=b.config
  return (x.itemId!=='interview'||sameBrief)&&a.id!==b.id&&a.finishedAt<b.finishedAt&&
    ['track','itemId','title','context','mode','scenarioId','scenarioVersion','level','salesTier','benchmark','variant','recall','recallCue']
      .every(key=>x[key]===y[key])&&JSON.stringify(x.prompts)===JSON.stringify(y.prompts)
}

export function reviewMoment(row,m,localAudio=false){
  if(!row.recording&&!localAudio)return null
  if(row.score.coverage?.fillersVerified!==undefined){
    const event=row.score.coverage.events?.[0]
    if(event&&Number.isFinite(event.second))return {at:event.second*1000,end:event.second*1000+400,label:'Filler'}
    const gap=row.score.coverage.verifiedPauses?.find(([a,b])=>b-a>=1800)
    return gap?{at:gap[0],end:gap[1],label:'Pause · '+((gap[1]-gap[0])/1000).toFixed(1)+' s'}:null
  }
  const filler=m?.acoustic?.[0]
  if(filler){
    const confirmed=attemptMetrics(row,m).fills>0
    return {
      at:filler.at,end:filler.until,
      label:confirmed?'Filler':'Possible filler',
      correction:confirmed?'When you need a word, take one silent beat before you continue.':undefined
    }
  }
  const gap=m?.ok&&!m.reconstructed&&m.gaps.find(g=>g.length>=1800)
  if(gap)return {
    at:gap.at,end:gap.at+gap.length,label:'Pause · '+(gap.length/1000).toFixed(1)+' s'
  }
  if(!m?.ok||m.reconstructed||!Number.isFinite(m.first))return null
  return {at:m.first,end:m.first+3500,label:'Your opening'}
}
