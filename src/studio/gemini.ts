import type { LiveSetup, Turn } from './services'
// Browser uses a one-session token, never the permanent Gemini API key.
type Events = { onTurns: (turns: Turn[]) => void; onError: (error: Error) => void }
export type VoiceConnection = { pause: () => void; resume: () => void; prompt: () => void; finish: () => Promise<{ turns: Turn[]; activity: { speakingMs: number; listeningMs: number; pausesMs: number[] } }>; close: () => void }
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
export async function connectLive(ticket:LiveSetup,stream:MediaStream,context:AudioContext,readAloud:boolean,events:Events):Promise<VoiceConnection> {
  const turns:Turn[]=[]
  let paused=false,closed=false,ready=false,settled=false,ending=false
  let current:Turn|undefined
  let playAt=0
  let sessionStart=performance.now(), speechMs=0, listeningMs=0, samplePower=0, sampleCount=0, lastSpeech=-1, utteranceStart=0, wasSpeaking=false
  const pausesMs:number[]=[]
  const playback=new Set<AudioBufferSourceNode>()
  const url='wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token='+encodeURIComponent(ticket.token)
  const ws=new WebSocket(url);ws.binaryType='arraybuffer'
  const source=context.createMediaStreamSource(stream)
  let capture:AudioWorkletNode|undefined
  let silence:GainNode|undefined
  function send(value:unknown) { if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(value)) }
  function stopAudio(){for(const active of playback){try{active.stop()}catch{}}playback.clear();playAt=0}
  function snapshot(){return turns.map(t=>({...t}))}
  function flush(){current=undefined}
  function caption(speaker:Turn['speaker'],text:string) {
    if(!text.trim())return
    const at=Math.max(0,Math.round(performance.now()-sessionStart))
    if(current?.speaker!==speaker){current={speaker,text,startMs:speaker==='user'?Math.max(0,Math.round(utteranceStart)):at,endMs:at};turns.push(current)}
    else if(text.startsWith(current.text)){current.text=text;current.endMs=at}
    else if(!current.text.endsWith(text)){current.text+=text;current.endMs=at}
    events.onTurns(snapshot())
  }
  function close() {
    if(closed)return;closed=true;ready=false;stopAudio()
    try{capture?.disconnect();source.disconnect();silence?.disconnect()}catch{}
    stream.getTracks().forEach(t=>t.stop());if(context.state!=='closed')void context.close().catch(()=>{})
    if(ws.readyState===WebSocket.OPEN||ws.readyState===WebSocket.CONNECTING)ws.close(1000)
  }
  try {
    const configured=new Promise<void>((resolve,reject)=>{
      const timeout=window.setTimeout(()=>{if(!settled){settled=true;reject(new Error('Gemini Live connection timed out.'))}},15000)
      ws.onopen=()=>send({setup:ticket.setup})
      ws.onmessage=(event)=>{
        try{
          const msg=JSON.parse(typeof event.data==='string'?event.data:new TextDecoder().decode(event.data))
          if(msg.setupComplete && !settled){settled=true;ready=true;clearTimeout(timeout);resolve()}
          const sc=msg.serverContent
          if(sc){
            if(sc.interrupted)stopAudio()
            if(sc.inputTranscription?.text)caption('user',sc.inputTranscription.text)
            if(sc.outputTranscription?.text)caption('coach',sc.outputTranscription.text)
            if(sc.turnComplete)flush()
            if(readAloud&&!paused&&!ending)for(const p of sc.modelTurn?.parts||[]){
              if(!p.inlineData?.data||!p.inlineData.mimeType?.startsWith('audio/'))continue
              const rate=Number(p.inlineData.mimeType.match(/rate=(\d+)/)?.[1]||24000)
              if(!Number.isFinite(rate)||rate<8000||rate>96000)continue
              const buffer=playbackBuffer(context,p.inlineData.data,rate),node=context.createBufferSource();node.buffer=buffer;node.connect(context.destination)
               playAt=Math.max(context.currentTime+0.03,playAt);node.start(playAt);playAt+=buffer.duration;listeningMs+=buffer.duration*1000;playback.add(node);node.onended=()=>{playback.delete(node);node.disconnect()}
            }
          }
          if(msg.goAway&&!ending)events.onError(new Error('Gemini Live is about to disconnect. End and score this session.'))
        }catch{if(!closed)events.onError(new Error('Gemini returned an unreadable message.'))}
      }
      function error(){if(!settled){settled=true;clearTimeout(timeout);reject(new Error('Gemini Live could not connect. Check the key, model availability and quota.'))}else if(!closed&&!ending){ready=false;events.onError(new Error('Gemini Live disconnected. You can finish and score captured speech.'));stopAudio()}}
      ws.onerror=error;ws.onclose=error
    })
    // Attach rejection immediately even while the worklet downloads.
    void configured.catch(()=>{})
    await context.audioWorklet.addModule(new URL(import.meta.env.BASE_URL+'flowt-mic.js',window.location.origin).href)
    capture=new AudioWorkletNode(context,'flowt-mic')
    silence=context.createGain();silence.gain.value=0
    source.connect(capture);capture.connect(silence);silence.connect(context.destination)
    capture.port.onmessage=(event:MessageEvent<Float32Array>)=>{
      if(!ready||paused||closed||ending||ws.bufferedAmount>512000)return
      for(const sample of event.data)samplePower+=sample*sample
      sampleCount+=event.data.length
      if(sampleCount>=context.sampleRate/10){
        const speaking=Math.sqrt(samplePower/sampleCount)>0.018
        const now=performance.now()-sessionStart
        if(speaking){speechMs+=sampleCount/context.sampleRate*1000;if(!wasSpeaking){const gap=lastSpeech<0?Infinity:now-lastSpeech;if(gap>=1500)utteranceStart=now;if(gap>=350&&gap<10000)pausesMs.push(Math.round(gap))}lastSpeech=now}
        wasSpeaking=speaking;samplePower=0;sampleCount=0
      }
      send({realtimeInput:{audio:{data:encode(pcm16(event.data,context.sampleRate)),mimeType:'audio/pcm;rate=16000'}}})
    }
    await configured
    sessionStart=performance.now()
    send({realtimeInput:{text:'Begin the practice now with your opening line.'}})
    return {
      pause(){paused=true;stream.getAudioTracks().forEach(t=>t.enabled=false);send({realtimeInput:{audioStreamEnd:true}});stopAudio()},
      resume(){paused=false;stream.getAudioTracks().forEach(t=>t.enabled=true)},
      prompt(){if(!paused&&ready)send({realtimeInput:{text:'Continue with the next appropriate coaching prompt or buyer objection.'}})},
       async finish(){ending=true;stopAudio();send({realtimeInput:{audioStreamEnd:true}});if(ready)await new Promise(resolve=>setTimeout(resolve,1200));const value={turns:snapshot(),activity:{speakingMs:Math.round(speechMs),listeningMs:Math.round(listeningMs),pausesMs}};close();return value},
      close,
    }
  }catch(e){close();throw e}
}
