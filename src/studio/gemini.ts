import {Capacitor} from "@capacitor/core";
import type { LiveSetup, Turn, VoiceSnapshot } from './services'

// The caller owns the microphone, recording and active clock. A socket can
// be replaced without destroying that capture or creating a new assessment.
type Events = { onInput?:(level:number)=>void; onTurns:(turns:Turn[])=>void; onError:(error:Error)=>void; onDisconnect:(error:Error)=>void; onCoachDone?:(turns:Turn[])=>void }
type Options = { quiet?:boolean; muted?:()=>boolean; interview?:boolean; now:()=>number; initial?:VoiceSnapshot; signal?:AbortSignal }
export type VoiceConnection = {
  begin:(continuation?:boolean)=>void
  pause:()=>void
  resume:()=>void
  prompt:(text?:string)=>void
  snapshot:()=>VoiceSnapshot
  finish:()=>Promise<VoiceSnapshot>
  close:()=>void
}
const worklets=new WeakMap<AudioContext,Promise<void>>()
export function prepareCapture(context:AudioContext){
  const active=worklets.get(context)
  if(active)return active
  const ready=context.audioWorklet.addModule(new URL(import.meta.env.BASE_URL+'flowt-mic.js',location.origin).href)
    .catch(error=>{worklets.delete(context);throw error})
  worklets.set(context,ready)
  return ready
}
function encode(bytes:Uint8Array) { let s='';for(let i=0;i<bytes.length;i+=0x4000)s+=String.fromCharCode(...bytes.subarray(i,i+0x4000));return btoa(s) }
export function pcm16(input:Float32Array,rate:number) {
  const count=Math.floor(input.length*16000/rate), data=new Uint8Array(count*2),view=new DataView(data.buffer)
  for(let i=0;i<count;i++){const pos=i*rate/16000,lo=Math.floor(pos),hi=Math.min(input.length-1,lo+1),v=Math.max(-1,Math.min(1,input[lo]+(input[hi]-input[lo])*(pos-lo)));view.setInt16(i*2,v<0?v*32768:v*32767,true)}
  return data
}
function playbackBuffer(context:AudioContext,encoded:string,rate:number) {
  const data=atob(encoded),bytes=Uint8Array.from(data,c=>c.charCodeAt(0)),view=new DataView(bytes.buffer),length=Math.floor(bytes.length/2),buffer=context.createBuffer(1,length,rate),samples=buffer.getChannelData(0)
  for(let i=0;i<length;i++)samples[i]=view.getInt16(i*2,true)/32768
  return buffer
}
export async function connectLive(ticket:LiveSetup,stream:MediaStream,context:AudioContext,readAloud:boolean,events:Events,options:Options):Promise<VoiceConnection> {
  if(options.signal?.aborted)throw new Error('Connection cancelled.')
  await prepareCapture(context)
  if(options.signal?.aborted)throw new Error('Connection cancelled.')
  const turns:Turn[]=options.initial?.turns.map(t=>({...t}))||[]
  let paused=true,closed=false,ready=false,settled=false,ending=false,begun=false
  let current:Turn|undefined, finishWaiting:(()=>void)|undefined
  let noise=.002, lostMs=options.initial?.activity.lostMs||0, coachSinceSpeech=false
  let playAt=0, speechMs=options.initial?.activity.speakingMs||0, listeningMs=options.initial?.activity.listeningMs||0
  let samplePower=0,sampleCount=0,lastSpeech=-1,lastLatencySpeech=-1,utteranceStart=options.now(),wasSpeaking=false,awaitingResponse=false
  const pausesMs=options.initial?.activity.pausesMs.slice()||[]
  const responseLatenciesMs=options.initial?.activity.responseLatenciesMs?.slice()||[]
  const playback=new Map<AudioBufferSourceNode,{start:number;duration:number}>()
  const url='wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token='+encodeURIComponent(ticket.token)
  const source=context.createMediaStreamSource(stream)
  const capture=new AudioWorkletNode(context,'flowt-mic')
  const silence=context.createGain();silence.gain.value=0
  const ws=new WebSocket(url);ws.binaryType='arraybuffer'
  let rejectSetup:(error:Error)=>void=()=>{}
  let timeout:number|undefined
  let coachDoneTimer:number|undefined
  let coachTurn=false
  let captionsTimer:number|undefined
  const android=Capacitor.getPlatform()==="android"
  let lastArrival=0,lastLength=0,jitter=0
  function publishTurns(){
    if(captionsTimer!==undefined)window.clearTimeout(captionsTimer)
    captionsTimer=undefined
    events.onTurns(turns.map(t=>({...t})))
  }
  function accountAudio(node:AudioBufferSourceNode){
    const chunk=playback.get(node);if(!chunk)return
    playback.delete(node)
    listeningMs+=Math.max(0,Math.min(chunk.duration,context.currentTime-chunk.start))*1000
    try{node.disconnect()}catch{}
  }
  function stopAudio(){
    for(const node of [...playback.keys()]){accountAudio(node);try{node.stop()}catch{}}
    playAt=0;lastArrival=0;lastLength=0;jitter=0
  }
  function snapshot():VoiceSnapshot{
    const queued=[...playback.values()].reduce((n,p)=>n+Math.max(0,Math.min(p.duration,context.currentTime-p.start))*1000,0)
    return {turns:turns.map(t=>({...t})),activity:{lostMs:Math.round(lostMs),speakingMs:Math.round(speechMs),listeningMs:Math.round(listeningMs+queued),pausesMs:[...pausesMs],responseLatenciesMs:[...responseLatenciesMs]}}
  }
  function resetSpeech(){samplePower=0;sampleCount=0;lastSpeech=-1;wasSpeaking=false;awaitingResponse=false;utteranceStart=options.now()}
  function caption(speaker:Turn['speaker'],text:string){
    if(!text.trim()){if(current?.speaker===speaker&&!current.text.endsWith(" "))current.text+=" ";return}
    const at=Math.max(0,Math.round(options.now()))
    if(current?.speaker!==speaker){
      current={speaker,text,startMs:speaker==='user'?Math.min(at,Math.max(0,Math.round(utteranceStart))):at,endMs:at};turns.push(current)
    }else if(text.startsWith(current.text)){current.text=text;current.endMs=at}
    else {current.text+=text;current.endMs=at}
    if(speaker==='user'&&lastSpeech>=0&&lastSpeech>lastLatencySpeech)awaitingResponse=true
    if(!android)publishTurns()
    else if(captionsTimer===undefined)captionsTimer=window.setTimeout(publishTurns,80)
  }
  function failSetup(error:Error){
    if(settled)return
    settled=true;window.clearTimeout(timeout);rejectSetup(error)
  }
  function disconnect(error:Error){
    if(closed)return
    if(!settled){failSetup(error);return}
    if(!ready)return
    ready=false;stopAudio();finishWaiting?.()
    if(!ending&&begun)events.onDisconnect(error)
  }
  function send(value:unknown){
    if(ws.readyState!==WebSocket.OPEN)return
    try{ws.send(JSON.stringify(value))}
    catch{disconnect(new Error('The voice connection was interrupted.'))}
  }
  function close(){
    if(closed)return
    if(!settled)failSetup(new Error('Connection cancelled.'))
    closed=true;ready=false;stopAudio();finishWaiting?.()
    options.signal?.removeEventListener('abort',close)
    if(captionsTimer!==undefined)window.clearTimeout(captionsTimer)
    window.clearTimeout(coachDoneTimer)
    capture.port.onmessage=null
    try{capture.disconnect();source.disconnect();silence.disconnect()}catch{}
    if(ws.readyState===WebSocket.OPEN||ws.readyState===WebSocket.CONNECTING)ws.close(1000)
  }
  try{
    const configured=new Promise<void>((resolve,reject)=>{
      rejectSetup=reject
      timeout=window.setTimeout(()=>failSetup(new Error('The voice connection timed out.')),15000)
      ws.onopen=()=>send({setup:ticket.setup})
      ws.onmessage=event=>{
        if(closed)return
        try{
          const msg=JSON.parse(typeof event.data==='string'?event.data:new TextDecoder().decode(event.data))
          if(msg.setupComplete&&!settled){settled=true;ready=true;window.clearTimeout(timeout);resolve()}
          const sc=msg.serverContent
          if(sc&&(begun||ending)){
            if(sc.interrupted){stopAudio();current=undefined}
            if(!options.quiet&&(sc.modelTurn||sc.outputTranscription)){coachSinceSpeech=true;coachTurn=true;window.clearTimeout(coachDoneTimer)}
            if(sc.inputTranscription?.text&&(!paused||ending))caption('user',sc.inputTranscription.text)
            if(!options.quiet&&sc.outputTranscription?.text)caption('coach',sc.outputTranscription.text)
            for(const p of sc.modelTurn?.parts||[]){
              if(!p.inlineData?.data||!p.inlineData.mimeType?.startsWith('audio/'))continue
              // This is an estimate from microphone activity to the first
              // returned audio, not provider/network telemetry.
              if(!options.quiet&&awaitingResponse&&lastSpeech>=0&&!paused&&!ending){
                const delay=Math.round(options.now()-lastSpeech)
                if(delay>=0&&delay<=30000&&responseLatenciesMs.length<200)responseLatenciesMs.push(delay)
                awaitingResponse=false;lastLatencySpeech=lastSpeech
              }
              if(options.quiet||!readAloud||paused||ending)continue
              const rate=Number(p.inlineData.mimeType.match(/rate=(\d+)/)?.[1]||24000)
              if(!Number.isFinite(rate)||rate<8000||rate>96000)continue
              const buffer=playbackBuffer(context,p.inlineData.data,rate),node=context.createBufferSource();node.buffer=buffer;node.connect(context.destination)
              const now=context.currentTime
              const arrival=performance.now()/1000
              if(lastArrival)jitter=.75*jitter+.25*Math.max(0,arrival-lastArrival-lastLength)
              lastArrival=arrival;lastLength=buffer.duration
              // Short lead on good connections. Allow extra lead on a bursty stream.
              const lead=android?Math.min(.14,.045+jitter*1.5):.085
              const start=playAt>now?playAt:now+lead
              playback.set(node,{start,duration:buffer.duration});node.onended=()=>accountAudio(node);node.start(start);playAt=start+buffer.duration
            }
            if(sc.turnComplete){
              if(coachTurn&&!paused&&!ending&&events.onCoachDone){
                const completed=snapshot().turns
                coachDoneTimer=window.setTimeout(()=>{if(!closed&&!paused&&!ending)events.onCoachDone?.(completed)},Math.max(0,(playAt-context.currentTime)*1000))
              }
              coachTurn=false
              if(!options.quiet)current=undefined
              if(captionsTimer!==undefined)publishTurns()
              finishWaiting?.()
            }
          }
          if(msg.goAway&&!ending)events.onError(new Error('Live practice may reconnect shortly. Your captured practice is retained.'))
        }catch{if(!closed)events.onError(new Error('The voice service returned an unreadable message.'))}
      }
      ws.onerror=()=>disconnect(new Error('The voice connection was interrupted.'))
      ws.onclose=()=>disconnect(new Error('Live practice disconnected.'))
    })
    void configured.catch(()=>{})
    options.signal?.addEventListener('abort',close,{once:true})
    if(options.signal?.aborted)close()
    // Keep native playback bandwidth. Limit aliasing before reducing input to 16 kHz.
    const filter=context.createBiquadFilter()
    filter.type='lowpass';filter.frequency.value=Math.min(7200,context.sampleRate*.44);filter.Q.value=-3
    source.connect(filter);filter.connect(capture);capture.connect(silence);silence.connect(context.destination)
    capture.port.onmessage=(event:MessageEvent<Float32Array>)=>{
      if(!ready||!begun||paused||closed||ending||ws.readyState!==WebSocket.OPEN)return
      if(ws.bufferedAmount>96000){lostMs+=1000*event.data.length/context.sampleRate;return}
      for(const sample of event.data)samplePower+=sample*sample
      sampleCount+=event.data.length
      if(sampleCount>=context.sampleRate/10){
        const level=Math.sqrt(samplePower/sampleCount)
        const threshold=Math.max(.004,Math.min(.025,noise*3))
        const speaking=!playback.size&&level>threshold*(wasSpeaking ? .72 : 1)
        if(!speaking&&!playback.size)noise=noise*.95+level*.05
        const now=options.now()
        if(speaking){
          speechMs+=sampleCount/context.sampleRate*1000
          if(!wasSpeaking){
            const gap=lastSpeech<0?Infinity:now-lastSpeech-sampleCount/context.sampleRate*1000
            if(lastSpeech<0||coachSinceSpeech)utteranceStart=Math.max(0,now-sampleCount/context.sampleRate*1000)
            if(!coachSinceSpeech&&gap>=350&&gap<6000&&pausesMs.length<2000&&!playback.size)pausesMs.push(Math.round(gap))
          }
          lastSpeech=now
          if(!playback.size)coachSinceSpeech=false
        }
        events.onInput?.(level)
        wasSpeaking=speaking;samplePower=0;sampleCount=0
      }
      send({realtimeInput:{audio:{data:encode(pcm16(event.data,context.sampleRate)),mimeType:'audio/pcm;rate=16000'}}})
    }
    await configured
    if(!ready||closed)throw new Error('Live practice disconnected before practice began.')
    return {
      begin(continuation=false){
        if(!ready||closed)throw new Error('Live practice disconnected before practice began.')
        begun=true;paused=false;resetSpeech()
        stream.getAudioTracks().forEach(t=>t.enabled=!options.muted?.())
        if(!options.quiet)send({realtimeInput:{text:continuation?'Continue the existing practice from the supplied conversation history; do not restart.':'Begin the practice now with your opening line.'}})
      },
      pause(){paused=true;stream.getAudioTracks().forEach(t=>t.enabled=false);send({realtimeInput:{audioStreamEnd:true}});stopAudio();resetSpeech()},
      resume(){if(!ready||closed)throw new Error('Reconnect to resume practice.');current=undefined;resetSpeech();paused=false;stream.getAudioTracks().forEach(t=>t.enabled=!options.muted?.())},
      prompt(text){if(text){current=undefined;utteranceStart=options.now()}if(!options.quiet&&!paused&&ready)send({realtimeInput:{text:text||(options.interview?'Continue with the next relevant interview question based on the job responsibilities and previous answer.':'Continue with the next appropriate coaching prompt or buyer objection.')}})},
      snapshot,
      async finish(){
        ending=true;paused=true;stopAudio()
        if(ready)await new Promise<void>(resolve=>{
          let done=false
          const timer=window.setTimeout(complete,2500)
          function complete(){if(done)return;done=true;window.clearTimeout(timer);finishWaiting=undefined;resolve()}
          finishWaiting=complete
          send({realtimeInput:{audioStreamEnd:true}})
        })
        const value=snapshot();close();return value
      },
      close,
    }
  }catch(e){close();throw e}
}
