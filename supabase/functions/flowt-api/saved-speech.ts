export const cohereSource='cohere-transcribe-2-nano'
type Span=[number,number]
export type SavedWord={text:string;startMs:number;endMs:number}
type SpeechFiller={label:'uh'|'um';startMs:number;endMs:number}
type TrackAudio={clipped?:number;source:typeof cohereSource;durationMs:number;words:SavedWord[];quietGaps:Span[];voiceSpans:Span[];fillers:SpeechFiller[]}
type TimedTurn={speaker?:unknown;startMs?:unknown;endMs?:unknown}
type ObservedFiller={word:string;second:number}
const overlap=(a:Span,b:Span)=>Math.min(a[1],b[1])-Math.max(a[0],b[0])
const tokens=(s:string)=>s.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]
const filled=/^(?:u+h*m+|u+h+|a+h+m*|e+h+|e+r+m*|h+m+|m+h+m+|m{2,})$/
const contextual=new Set(['like','you know','i mean','basically','actually','so','right','okay','well','kind of','sort of'])
const label=(s:string)=>/^u+h*m+$/.test(s)?'um':/^u+h+$/.test(s)?'uh':s
const span=(w:{startMs:number;endMs:number}):Span=>[w.startMs,w.endMs]
const sorted=(a:SavedWord,b:SavedWord)=>a.startMs-b.startMs

export async function cohereRecording(audio:Blob,url:string,token:string):Promise<TrackAudio|undefined>{
  if(!url||token.length<24)return
  try{
    const endpoint=new URL(url)
    if(endpoint.username||endpoint.password||
       (endpoint.protocol!=='https:'&&!(endpoint.protocol==='http:'&&endpoint.hostname==='127.0.0.1')))return
    const response=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/octet-stream'},
      body:audio,signal:AbortSignal.timeout(180000),redirect:'error'})
    if(!response.ok)return
    const raw=await response.json()
    if(raw.source!==cohereSource||!Number.isInteger(raw.durationMs)||raw.durationMs<1||raw.durationMs>1210000)return
    const valid=(a:unknown,b:unknown)=>typeof a==='number'&&typeof b==='number'&&Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>a&&b<=raw.durationMs
    if(!Array.isArray(raw.words)||!raw.words.length||raw.words.length>15000||
       !['quietGaps','voiceSpans'].every(key=>Array.isArray(raw[key])&&raw[key].length<=30000&&raw[key].every((s:unknown)=>Array.isArray(s)&&s.length===2&&valid(s[0],s[1])))||
       !Array.isArray(raw.fillers)||raw.fillers.length>4000||
       (raw.clipped!==undefined&&(!Number.isFinite(raw.clipped)||raw.clipped<0||raw.clipped>1))||
       !raw.fillers.every((x:SpeechFiller)=>x&&['um','uh'].includes(x.label)&&valid(x.startMs,x.endMs)))return
    const words=raw.words.filter((w:SavedWord)=>w&&typeof w.text==='string'&&w.text.trim().length&&w.text.length<=200&&valid(w.startMs,w.endMs))
      .map(({text,startMs,endMs}:SavedWord)=>({text,startMs,endMs})).sort(sorted)
    if(!words.length||words.length<raw.words.length*.95)return
    return {...raw,words}
  }catch{return}
}

export function coachAfterRecording(turn:TimedTurn,durationMs:number){
  return turn.speaker==='coach'&&typeof turn.startMs==='number'&&Number.isFinite(turn.startMs)&&turn.startMs>=durationMs
}

export function learnerRecording(audio:TrackAudio|undefined,turns:TimedTurn[],lost=false){
  if(!audio||lost||(audio.clipped??0)>.01)return
  const timed=(t:TimedTurn)=>typeof t.startMs==='number'&&typeof t.endMs==='number'&&
    Number.isFinite(t.startMs)&&Number.isFinite(t.endMs)&&t.startMs>=0&&t.endMs>t.startMs
  // A trailing coach caption can arrive after the microphone has stopped.
  // Only exclude a caption when its start is demonstrably outside the file.
  const coach=turns.filter(t=>t.speaker==='coach'&&!coachAfterRecording(t,audio.durationMs))
  const learner=turns.map((t,i)=>({t,i})).filter(({t})=>t.speaker==='user')
  if(!learner.length||coach.some(t=>!timed(t))||(learner.length>1||coach.length)&&learner.some(({t})=>!timed(t)))return
  const within=(s:Span)=>{
    if(coach.some(t=>overlap(s,[Number(t.startMs),Number(t.endMs)])>0))return undefined
    const hits=learner.filter(({t})=>timed(t)?s[0]>=Number(t.startMs)&&s[1]<=Number(t.endMs):
      !coach.length&&learner.length===1&&s[0]>=0&&s[1]<=audio.durationMs)
    return hits.length===1?hits[0].i:undefined
  }
  const audible=(s:Span)=>audio.voiceSpans.some(v=>overlap(s,v)>=Math.min(50,(s[1]-s[0])*.5))
  const wordsByTurn=new Map<number,SavedWord[]>()
  for(const word of audio.words){
    const turn=within(span(word))
    if(turn===undefined||!audible(span(word)))continue
    const list=wordsByTurn.get(turn)||[]
    list.push(word)
    wordsByTurn.set(turn,list)
  }
  const words=[...wordsByTurn.values()].flat().sort(sorted)
  if(!words.length)return
  const pauses:Span[]=[]
  let elapsedMs=0,activeMs=0,completeTiming=true
  for(const [turn,list] of wordsByTurn){
    const response:Span=[list[0].startMs,Math.max(...list.map(w=>w.endMs))]
    if(within(response)!==turn){completeTiming=false;continue}
    elapsedMs+=response[1]-response[0]
    activeMs+=audio.voiceSpans.reduce((sum,s)=>sum+Math.max(0,overlap(s,response)),0)
    for(const gap of audio.quietGaps){
      if(gap[1]-gap[0]<360||gap[0]<response[0]||gap[1]>response[1]||within(gap)!==turn)continue
      const left=list.find(w=>Math.abs(w.endMs-gap[0])<=250&&w.startMs<gap[0])
      const right=list.find(w=>Math.abs(w.startMs-gap[1])<=250&&w.endMs>gap[1])
      if(left&&right&&left!==right&&right.startMs-left.endMs>=200)pauses.push(gap)
    }
  }
  const waveform=audio.fillers.filter(hit=>within(span(hit))!==undefined&&audible(span(hit)))
  const estimate=(reviews:ObservedFiller[],listenerAvailable:boolean)=>{
    const events:ObservedFiller[]=[]
    const used=new Set<number>()
    let uncertain=!listenerAvailable
    for(const list of wordsByTurn.values()){
      for(let i=0;i<list.length;i++){
        const w=list[i]
        const one=label(tokens(w.text).join(' '))
        if(filled.test(one)){
          const matches=waveform.map((hit,index)=>({hit,index})).filter(({hit,index})=>!used.has(index)&&
            within(span(hit))===within(span(w))&&overlap(span(hit),span(w))>=30)
          if(one==='um'||one==='uh'){
            const same=matches.find(({hit})=>hit.label===one)
            if(same){used.add(same.index);events.push({word:one,second:w.startMs/1000})}
            else uncertain=true
          }else if(reviews.some(r=>label(tokens(r.word).join(' '))===one&&r.second*1000>=w.startMs-150&&r.second*1000<=w.endMs+150)){
            events.push({word:one,second:w.startMs/1000})
          }else uncertain=true
          continue
        }
        for(let count=1;count<=3&&i+count<=list.length;count++){
          const last=list[i+count-1],phrase=tokens(list.slice(i,i+count).map(t=>t.text).join(' ')).join(' ')
          if(last.endMs-w.startMs<=1600&&contextual.has(phrase)&&reviews.some(r=>tokens(r.word).join(' ')===phrase&&
            r.second*1000>=w.startMs-150&&r.second*1000<=last.endMs+150))events.push({word:phrase,second:w.startMs/1000})
        }
      }
    }
    if(used.size!==waveform.length||reviews.some(review=>!events.some(e=>label(tokens(review.word).join(' '))===e.word&&Math.abs(review.second-e.second)<=.65)))uncertain=true
    return {events:events.sort((a,b)=>a.second-b.second),uncertain}
  }
  const learnerTime=(second:number)=>Number.isFinite(second)&&within([Math.max(0,second*1000-40),second*1000+40])!==undefined
  return {words,wordsByTurn,learnerTime,text:words.map(w=>w.text).join(' '),pauses,elapsedMs,activeMs,completeTiming,estimate}
}
