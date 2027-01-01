import {corroborates} from './acoustic.mjs'

export function attemptMetrics(row,m){
  if(!m?.ok||m.reconstructed)return {}
  const words=m.words
  const pace=words?.aligned&&words.matched>=.8*Math.max(words.total,words.heard)&&
    Math.abs(words.total-words.heard)<=Math.max(1,words.total*.1)?m.pace:undefined
  const coverage=row.score.coverage
  const fills=row.score.audioAnalyzed&&coverage&&!coverage.uncertain&&!coverage.reviewTimes?.length&&words?.consistent&&Array.isArray(m.acoustic)&&
    corroborates(m.acoustic,row.score.coverage?.events)?m.acoustic.length:undefined
  return {pace,fills,pauses:m.longPauseCount}
}

export function sameRetryPrompt(a,b,sameBrief=false){
  const x=a.config,y=b.config
  return (x.itemId!=='interview'||sameBrief)&&a.id!==b.id&&a.finishedAt<b.finishedAt&&
    ['track','itemId','title','context','mode','scenarioId','scenarioVersion','level','benchmark','variant','recall','recallCue']
      .every(key=>x[key]===y[key])&&JSON.stringify(x.prompts)===JSON.stringify(y.prompts)
}

export function reviewMoment(row,m,localAudio=false){
  if(!row.recording&&!localAudio)return null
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
    at:gap.at,end:gap.at+gap.length,label:'Pause · '+(gap.length/1000).toFixed(1)+' s',
    correction:'Finish the thought in a shorter sentence before taking your next breath.'
  }
  if(!m?.ok||m.reconstructed||!Number.isFinite(m.first))return null
  return {at:m.first,end:m.first+3500,label:'Your opening',correction:'Lead with your main point in one short sentence.'}
}
