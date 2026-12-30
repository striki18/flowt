// Short, isolated voiced sounds are listening cues only. Pitch alone cannot
// distinguish hesitation from agreement, an ordinary syllable or throat noise.
export async function acousticHints(blob:Blob){
  if(!blob.size||typeof OfflineAudioContext==='undefined')return
  try{
    const rate=8000
    const buffer=await new OfflineAudioContext(1,1,rate).decodeAudioData(await blob.arrayBuffer())
    const x=buffer.getChannelData(0)
    return waveformHints(x)
  }catch{return}
}

export function waveformHints(x:Float32Array){
    const rate=8000
    const size=320, frames=Math.floor(x.length/size)
    if(frames<10)return
    const energy:number[]=[]
    let clipped=0
    for(let f=0;f<frames;f++){
      let power=0
      for(let j=f*size;j<(f+1)*size;j++){
        power+=x[j]*x[j]
        if(Math.abs(x[j])>=.999)clipped++
      }
      energy.push(Math.sqrt(power/size))
    }
    const sorted=energy.slice().sort((a,b)=>a-b)
    const floor=Math.max(.0015,Math.min(.025,sorted[Math.floor(frames*.2)]*3))
    // Scan within words too. Sustained low-frequency voicing may be an
    // attached nasal sound or a vowel. Never grade it from this cue alone.
    const holds:number[]=[]
    let run=0
    for(let f=0;f<=frames;f++){
      let slope=0
      for(let j=f*size+1;j<(f+1)*size&&j<x.length;j++)slope+=(x[j]-x[j-1])**2
      if(energy[f]>floor&&slope<size*energy[f]**2*.14)run++
      else{
        if(run>=6&&run<=32)holds.push((f-run)*40)
        run=0
      }
    }
    const bursts:number[]=[],gaps:number[]=[],pitches:number[]=[]
    let start=-1,last=-1,previous=-1
    const end=()=>{
      if(start<0)return
      if(previous>=0&&start-previous>=10&&start-previous<50)gaps.push((previous+1)*40)
      const local:number[]=[]
      for(let f=start;f<=last;f+=2){
        if(energy[f]<floor)continue
        let best=0,lag=0
        const i=f*size
        for(let d=20;d<=110;d++){
          let ab=0,aa=0,bb=0
          for(let j=i;j<i+200;j+=2){
            const a=x[j],b=x[j+d]
            ab+=a*b;aa+=a*a;bb+=b*b
          }
          const r=ab/Math.sqrt(aa*bb+1e-15)
          if(r>best+.015){best=r;lag=d}
        }
        if(best>.74&&lag){local.push(rate/lag);pitches.push(rate/lag)}
      }
      if(last-start>=3&&last-start<=22&&local.length>=2&&Math.max(...local)/Math.min(...local)<1.33)bursts.push(start*40)
      previous=last;start=-1
    }
    for(let f=0;f<frames;f++){
      if(energy[f]>=floor){if(start<0)start=f;last=f}
      else if(f-last>=3)end()
    }
    end()
    pitches.sort((a,b)=>a-b)
    return {holds:holds.slice(0,160),bursts:bursts.slice(0,160),gaps:gaps.slice(0,160),clipped:clipped/x.length,
      pitchSpan:pitches.length>=20?Math.round(12*Math.log2(pitches[Math.floor(pitches.length*.9)]/pitches[Math.floor(pitches.length*.1)])):undefined}
 }
