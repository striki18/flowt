import {useState} from 'react'
import {cloud,type Turn} from './services'
import {connectLive, type VoiceConnection} from './gemini'
import {conversationPartners as partners} from '../../supabase/functions/flowt-api/goals'
import a from './qa-0.wav?url'
import b from './qa-1.wav?url'
import c from './qa-2.wav?url'
import d from './qa-3.wav?url'
const projects=['red canoe','green violin','blue telescope','orange dictionary','purple bicycle','silver piano','yellow coffee cart','white sailboat','pink umbrella']
const delay=(ms:number)=>new Promise(r=>setTimeout(r,ms))
const samples:Record<string,AudioBuffer[]>={}
export function Checks(){
 const [lines,set]=useState<Record<string,string>>({})
 const [busy,run]=useState(false)
 const write=(n:string,s:string)=>set(old=>({...old,[n]:s}))
 async function start(only?:string){
  run(true)
  const ac=new AudioContext()
  try{
   await ac.resume()
   const clips=await Promise.all([a,b,c,d].map(async u=>ac.decodeAudioData(await (await fetch(u)).arrayBuffer())))
   const queue=partners.filter(p=>!only||p.name===only)
   async function worker(){
    for(let p=queue.shift();p;p=queue.shift()){
     const name=p.name
     const dest=ac.createMediaStreamDestination()
     let id='',v:VoiceConnection|undefined,turns:Turn[]=[],done=0,failed=false
     let stage='start'
     const log=()=>turns.map(t=>(t.speaker==='coach'?'C ':'U ')+t.text).join(' | ')
     samples[name]=[]
     try{
      write(name,'Starting')
      const ticket=await cloud.start({track:'train',itemId:'speaker-chat',title:name+' · '+p.role,other:name,subtitle:'Free conversation',level:'beginner',context:p.topic,prompts:[p.topic]},'us',undefined,'Last week I started a project to restore a '+projects[partners.indexOf(p)]+'.')
      id=ticket.id;stage='socket'
      const t=performance.now()
      v=await connectLive(ticket,dest.stream,ac,false,{onTurns:x=>{turns=x},onError:()=>{failed=true},onDisconnect:()=>{failed=true}},{now:()=>performance.now()-t,qaEnd:()=>{done++},qaBuffer:buf=>{if(done===0)samples[name].push(buf)}})
      v.begin()
      for(let i=0;i<=clips.length;i++){
       stage='turn '+i
       const old=done
       if(i){const node=ac.createBufferSource();node.buffer=clips[i-1];node.connect(dest);node.start()}
       const until=Date.now()+43000
       while(done===old&&!failed&&Date.now()<until)await delay(200)
       if(failed||done===old)throw Error()
       write(name,stage+' '+log())
       await delay(400)
      }
      write(name,'DONE '+log())
     }catch{write(name,'FAILED '+stage+' '+log())}
     finally{v?.close();dest.stream.getTracks().forEach(t=>t.stop());if(id)await cloud.abandon(id).catch(()=>{})}
    }
   }
   await Promise.all([worker(),worker()])
  }finally{await ac.close();run(false)}
 }
 async function play(names:string[]){
   const ctx=new AudioContext();await ctx.resume();let t=ctx.currentTime+.12
   for(const n of names){let duration=0;for(const buf of samples[n]||[]){const node=ctx.createBufferSource();node.buffer=buf;node.connect(ctx.destination);node.start(t);t+=buf.duration;duration+=buf.duration;if(duration>3.2)break}t+=.4}
   setTimeout(()=>ctx.close(),(t+1)*1000)
 }
 return <main style={{padding:16}}><h1>Flowt live checks</h1><p>Two at once · Nine free sessions using saved API quota · Synthetic speech only · No scoring or saved memories</p>
 <button disabled={busy} onClick={()=>start()}>Run nine live checks</button>
 {[0,3,6].map(i=><button style={{marginLeft:15}} key={i} onClick={()=>play(partners.slice(i,i+3).map(p=>p.name))}>Play group {i/3+1}</button>)}
 {partners.map(p=><div key={p.name}><button disabled={busy} onClick={()=>start(p.name)}>Retry {p.name}</button><p>{p.name} — {lines[p.name]||'Ready'}</p></div>)}</main>
}
