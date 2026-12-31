import {Capacitor, registerPlugin} from '@capacitor/core'

type Word = {word:string;start:number;end:number;conf:number}
type Segment = {commandOnly?:boolean;timeOnly:boolean;id:string;index:number;pcm:string;last:boolean}
const speech=registerPlugin<{decode(segment:Segment):Promise<{text:string;words?:Word[]}>}>('DropSpeech')

// A saved clip and a fresh recording use the same offline path. Never send
// audio to a server if the decoder fails or the language is unsupported.
export async function transcribeDrop(audio:Blob){
  return (await recognizeDrop(audio)).text
}

export async function recognizeDrop(audio:Blob){
  if(Capacitor.getPlatform()!=='android')throw Error('Open Drop on Android to transcribe this recording.')
  const decoder=new OfflineAudioContext(1,1,16000)
  const buffer=await decoder.decodeAudioData(await audio.arrayBuffer())
  const samples=buffer.getChannelData(0)
  const first=await decode(samples,false)
  if(!first.text)throw Error('No English speech detected.')
  let text=first.text[0].toUpperCase()+first.text.slice(1)
  // A short, uncertain opening followed by a timed action can be a
  // misheard command. Only repair the opening on a second acoustic match.
  const to=first.tokens.findIndex(t=>t.word==='to')
  if(to>=2&&to<=5&&first.tokens[to+1]&&first.tokens.slice(0,to).some(t=>t.conf<.85)&&
    !/\b(?:remind|reminder|going|wanted|plan|used|agreed|decided|forgot|not|never|don't|went|need|have)\b/i.test(first.tokens.slice(0,to).map(t=>t.word).join(' '))&&
    /\b(?:tomorrow|today|tonight|[ap]\s*m|minutes?|hours?|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(text)){
    try{
      const until=first.tokens[to].end
      const prefix=await decode(samples.subarray(Math.max(0,Math.round((first.tokens[0].start-.25)*16000)),Math.ceil((until+.12)*16000)),false,true)
      if(/^(?:please )?(?:remind me|set (?:a )?reminder) to$/i.test(prefix.text)&&prefix.tokens.length>=3&&
        prefix.tokens.every(t=>t.conf>=.75)){
        text='Remind me to '+first.tokens.slice(to+1).map(t=>t.word).join(' ')
        first.tokens.splice(0,to+1,...prefix.tokens.map(t=>({...t,start:0,end:until})))
      }
    }catch{/* Keep the unconstrained transcript. */}
  }
  const result=(value:string)=>({
    text:value,
    timeHint:undefined as string|undefined,
    uncertain:first.tokens.length>0&&(
      first.tokens.filter(w=>w.conf<.75).length>=Math.max(1,first.tokens.length*.2)||
      first.tokens.some(w=>w.conf<.45)
    ),
  })
  const initial=result(text)
  const explicit=/^(?:(?:please|can you|could you|would you) )*(?:remind me|set (?:a )?reminder|reminder to)\b/i.test(text)
  const timeWords=/\b(?:today|tomorrow|tonight|(?:mon|tues|wednes|thurs|fri|satur|sun)day|[ap]\s*m|minutes?|hours?|noon|midnight)\b/i
  if(!first.tokens.length||samples.length>16000*45||
    (!explicit&&!(initial.uncertain&&timeWords.test(text))))return initial
  try{
    const timing=await decode(samples,true)
    const hint=clockPhrase(timing.tokens)
    if(!hint||text.toLowerCase().includes(hint.text))return initial
    const before=first.tokens.filter(w=>(w.start+w.end)/2<hint.start)
    const after=first.tokens.filter(w=>(w.start+w.end)/2>hint.end)
    // Keep any words after the time, including qualifiers and instructions.
    // Only rewrite clear commands whose first pass had no readable time.
    if(explicit&&before.length>=4&&!timeWords.test(text)){
      const fixed=[...before.map(w=>w.word),hint.text,...after.map(w=>w.word)].join(' ')
      return result(fixed[0].toUpperCase()+fixed.slice(1))
    }
    return {...initial,timeHint:hint.text}
  }catch{return initial}
}

const clockDay='(?:today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday)'
const clockNumber='(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)'
const absoluteClock=new RegExp('^'+clockDay+' (?:at )?(?:noon|midnight|'+clockNumber+
  '(?: (?:ten|fifteen|twenty|thirty|forty|fifty))? (?:am|pm|in the morning|in the evening|in the afternoon))$')
const relativeClock=/^in (?:one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|fifty) (?:minutes?|hours?)$/
function clockPhrase(tokens:Word[]){
  const candidates=new Map<string,{text:string;start:number;end:number}>()
  for(let start=0;start<tokens.length;start++){
    for(let end=start+2;end<=Math.min(start+10,tokens.length);end++){
      const span=tokens.slice(start,end)
      if(span[0].conf<.65||span.some(w=>w.conf<.55))continue
      const text=span.map(w=>w.word).join(' ').replace(/\b([ap]) m\b/g,'$1m')
      if(!absoluteClock.test(text)&&!relativeClock.test(text))continue
      candidates.set(text,{text,start:span[0].start,end:span[span.length-1].end})
    }
  }
  return candidates.size===1?candidates.values().next().value:undefined
}

// Both Drop and Flow share a single native recognizer. Serialize whole clips.
let pending:Promise<void>=Promise.resolve()
function decode(samples:Float32Array,timeOnly:boolean,commandOnly=false){
  const job=pending.then(()=>decodeClip(samples,timeOnly,commandOnly))
  pending=job.then(()=>{},()=>{})
  return job
}

export async function localWords(audio:Blob){
  if(Capacitor.getPlatform()!=='android')throw Error('Android only')
  const buffer=await new OfflineAudioContext(1,1,16000).decodeAudioData(await audio.arrayBuffer())
  return (await decode(buffer.getChannelData(0),false)).tokens
}

async function decodeClip(samples:Float32Array,timeOnly:boolean,commandOnly=false){
  const tokens:Word[]=[]
  const id=crypto.randomUUID()
  const words:string[]=[]
  const size=32000
  for(let offset=0,index=0;offset<samples.length;offset+=size,index++){
    const count=Math.min(size,samples.length-offset)
    const view=new DataView(new ArrayBuffer(count*2))
    for(let i=0;i<count;i++)view.setInt16(i*2,Math.round(Math.max(-1,Math.min(1,samples[offset+i]))*32767),true)
    const bytes=new Uint8Array(view.buffer)
    let raw=''
    for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192))
    const result=await speech.decode({commandOnly,timeOnly,id,index,pcm:btoa(raw),last:offset+count===samples.length})
    if(result.words)tokens.push(...result.words)
    if(result.text)words.push(result.text)
  }
  return {text:words.join(' ').trim(),tokens}
}
