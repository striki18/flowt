// FrameHold V3 operates at 16 kHz, with one prediction every 20 ms.
// Keep only the central four seconds per window, then group across seams.
export async function detect(samples,infer){
  const pairs=[]
  const step=64000
  for(let offset=0;offset<samples.length;offset+=step){
    const start=Math.max(0,offset-16000)
    const clip=samples.subarray(start,offset+step+16000)
    const size=Math.max(16000,clip.length)
    const pcm=new DataView(new ArrayBuffer(size*2))
    for(let i=0;i<clip.length;i++)pcm.setInt16(i*2,Math.round(Math.max(-1,Math.min(1,clip[i]))*32767),true)
    let raw=''
    const bytes=new Uint8Array(pcm.buffer)
    for(let n=0;n<bytes.length;n+=8192)raw+=String.fromCharCode(...bytes.subarray(n,n+8192))
    const {pairs:batch}=await infer({pcm:btoa(raw)})
    if(!Array.isArray(batch)||batch.length%2||Math.abs(batch.length/2-size/320)>2||
        batch.some(p=>!Number.isFinite(p)||p<0||p>1))throw Error('Invalid speech frames')
    const first=(offset-start)/320
    pairs.push(...batch.slice(2*first,2*(first+Math.min(200,Math.ceil((samples.length-offset)/320)))))
  }
  return decodeFrames(pairs)
}

export function decodeFrames(pairs){
  const events=[]
  let start=-1,end=-1
  function flush(){
    if(start<0||end-start<4)return
    const at=start*20,until=end*20
    let uh=0,um=0
    for(let i=start;i<end;i++){uh+=pairs[i*2];um+=pairs[i*2+1]}
    events.push({at,until,label:um>uh?'um':'uh'})
  }
  for(let i=0;i<pairs.length/2;i++){
    if(pairs[2*i]+pairs[2*i+1]<.35)continue
    if(start<0||i-end>3){flush();start=i}
    end=i+1
  }
  flush()
  return events
}

// The count is measured on the mic file alone. Captions, drill metadata
// and coach scores enter only when verifying the use of that count.
export async function acousticCheck(blob,infer){
  const audio=await new OfflineAudioContext(1,1,16000).decodeAudioData(await blob.arrayBuffer())
  return detect(audio.getChannelData(0),infer)
}

export function attributedFillers(events,turns){
  const others=turns.filter(t=>t.speaker!=='user')
  if(!others.length)return turns.some(t=>t.speaker==='user')?events:[]
  const users=turns.filter(t=>t.speaker==='user')
  return events.filter(({at,until})=>users.some(t=>t.startMs<=at&&t.endMs>=until)&&
    !others.some(t=>t.startMs<until&&t.endMs>at))
}

// A mismatch can veto a measurement. It can never promote a provisional one.
export function corroborates(events,claims=[]){
  if(!Array.isArray(events))return false
  const remaining=claims.filter(c=>/^(u+h*m+|u+h+)$/i.test(c.word?.trim()))
  if(events.length!==remaining.length)return false
  remaining.sort((a,b)=>a.second-b.second)
  return events.every(({at,until},i)=>{
    const t=remaining[i].second*1000
    return Number.isFinite(t)&&t>=at-650&&t<=until+650
  })
}

export function changes(current,previous){
  return current.flatMap(({name,value})=>{
    const before=previous.find(s=>s.name===name)?.value
    if(!Number.isFinite(before)||!Number.isFinite(value))return []
    const delta=Math.round((value-before)*10)/10
    return delta?[{name,before,value,delta}]:[]
  }).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))
}
