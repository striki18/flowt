// Android-only PCM analysis. No network, credentials or model-generated counts.
export function measure(samples,turns,duration,lost=0){
  const n=Math.floor(samples.length/160), energy=[],frames=[],gaps=[],sounds=[],pitch=[]
  let clipped=0
  for(let i=0;i<n;i++){
    let power=0
    for(let j=i*160;j<i*160+160;j++){
      const a=samples[j]
      if(Math.abs(a)>.998)clipped++
      power+=a*a
    }
    energy.push(Math.sqrt(power/160))
  }
  const sorted=[...energy].sort((a,b)=>a-b)
  const noise=sorted[Math.floor(n*.12)]||0, peak=sorted[Math.floor(n*.96)]||0
  const threshold=Math.max(.0025,peak*.045,Math.min(peak*.28,noise*3.2))
  const coach=turns.filter(t=>t.speaker==='coach')
  const users=turns.filter(t=>t.speaker==='user')
  const dialogue=coach.length>0
  let reconstructed=false
  const windows=dialogue?turns.flatMap((t,i)=>{
    if(t.speaker!=='user'||!Number.isFinite(t.startMs)||!(t.endMs>t.startMs))return []
    if(t.endMs-t.startMs<210*t.text.trim().split(/\s+/).length){
      reconstructed=true
      if(users.length!==1)return []
      const a=turns[i-1]?.endMs??0,b=turns[i+1]?.startMs??duration*1000
      return [[a,b]]
    }
    return [[t.startMs-200,t.endMs+100]]
  }):[[0,Infinity]]
  let group=-1,run=[],start=-1,last=-1,active=0
  function closeVowel(){
    if(run.length>=10&&run.length<=48){
      const first=run[0],end=run.at(-1)
      const nearby=energy.slice(end+1,end+11).filter(e=>e<threshold).length
      const prior=energy.slice(Math.max(0,first-9),first).filter(e=>e<threshold).length
      if(nearby>=5&&prior>=5)sounds.push(first*20)
    }
    run=[]
  }
  function closeSpeech(){
    if(start>=0&&last-start>=6)frames.push({start,end:last+1,group})
    start=-1
  }
  for(let i=0;i<n;i++){
    const ms=i*20
    const k=windows.findIndex(([a,b])=>ms>=a&&ms<b)
    if(k!==group){closeSpeech();closeVowel();group=k}
    if(k<0||energy[i]<threshold){
      if(i-last>4)closeSpeech()
      if(run.length&&i-run.at(-1)>1)closeVowel()
      continue
    }
    if(start<0)start=i
    last=i
    let corr=0,lag=0
    const at=i*160
    if(at+320<=samples.length)for(let d=22;d<=108;d+=2){
      let a=0,b=0,c=0
      for(let j=at;j<at+200;j+=2){
        const x=samples[j],y=samples[j+d]
        a+=x*x;b+=y*y;c+=x*y
      }
      const v=c/Math.sqrt(a*b+1e-16)
      if(v>corr+.025){corr=v;lag=d}
    }
    if(corr>.7)pitch.push(8000/lag)
    if(corr>.78){
      if(run.length&&Math.abs(lag-run.base)>run.base*.18)closeVowel()
      if(!run.length)run.base=lag
      run.push(i)
    }else closeVowel()
  }
  closeSpeech();closeVowel()
  // Discard likely prompt bleed at the edge of an inferred answer window.
  if(reconstructed&&frames.length>1){
    const split=frames.findIndex((f,i)=>i>0&&f.start-frames[i-1].end>=200)
    if(split>0&&frames[split-1].end-frames[0].start<110)frames.splice(0,split)
  }
  frames.forEach(({start,end,group},i)=>{
    active+=20*(end-start)
    const prev=frames[i-1]
    if(prev&&prev.group===group&&(start-prev.end)*20>=360)
      gaps.push({at:prev.end*20,length:(start-prev.end)*20})
  })
  pitch.sort((a,b)=>a-b)
  const span=pitch.length>=30?Math.round(12*Math.log2(pitch[Math.floor(.9*pitch.length)]/pitch[Math.floor(.1*pitch.length)])):null
  // Count the full utterance window, including short gaps that are too
  // brief to report as pauses. Never include time between learner turns.
  const bounds=new Map()
  for(const frame of frames){
    const seen=bounds.get(frame.group)
    if(seen)seen.end=frame.end
    else bounds.set(frame.group,{start:frame.start,end:frame.end})
  }
  const elapsed=[...bounds.values()].reduce((total,{start,end})=>total+(end-start)*20,0)
  const words=users.map(t=>t.text.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu)||[])
  const count=users.reduce((a,t)=>a+t.text.trim().split(/\s+/).filter(Boolean).length,0)
  const repeats=words.reduce((s,row)=>s+row.filter((w,i)=>i&&w.toLowerCase()===row[i-1].toLowerCase()).length,0)
  const pace=elapsed>=3000&&count?Math.round(count*60000/elapsed):null
  const ok=active>=1600&&pitch.length>=20&&peak>.006&&noise<peak*.35&&clipped/samples.length<.01&&lost<500&&
    Math.abs(duration*1000-n*20)<Math.max(2200,duration*60)&&(!dialogue||windows.length===users.length)&&pace>=25&&pace<=275
  return {version:2,reconstructed,ok,active,elapsed,pace,span,repeats,count,dialogue,first:frames[0]?.start*20,
    gaps:gaps.sort((a,b)=>b.length-a.length).slice(0,6),pauseCount:gaps.length,
    sounds:sounds.slice(0,40),seconds:n/50}
}

export async function inspect(blob,row,lost=0){
  const ctx=new OfflineAudioContext(1,1,8000)
  const pcm=await ctx.decodeAudioData(await blob.arrayBuffer())
  return measure(pcm.getChannelData(0),row.transcript,row.duration,lost)
}


export function agrees(r,m){
  if(!m?.ok||m.reconstructed||r.score.coverage?.assisted)return false
  const a=r.score.analytics
  if(!a?.words||Math.abs(a.words-m.count)>Math.max(3,m.count*.15))return false
  if(a.speakingSeconds&&Math.abs(a.speakingSeconds-m.active/1000)>Math.max(2,a.speakingSeconds*.3))return false
  const pauseCount=a.pauses?.count
  if(Number.isFinite(pauseCount)&&Math.abs(pauseCount-m.pauseCount)>Math.max(3,m.pauseCount*.25))return false
  if(a.elapsedPace&&Math.abs(a.elapsedPace-m.pace)>Math.max(15,m.pace*.2))return false
  // Never treat a clean caption alone as evidence of a filler-free run.
  if(r.config.itemId==='no-fillers'){
    const events=r.score.coverage?.events||[]
    if(!events.length||events.length!==a.fillers||!events.every(e=>Number.isFinite(e.second)&&e.second>=0&&e.second<m.seconds))return false
  }
  return true
}
