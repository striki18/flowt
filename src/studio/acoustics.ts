import type {recordingEvidence} from './recording-evidence'
import type {Turn} from './services'

// Short, isolated voiced sounds are listening cues only. Pitch alone cannot
// distinguish hesitation from agreement, an ordinary syllable or throat noise.
export async function acousticHints(blob:Blob,turns:Turn[],duration:number,lost=0){
  if(!blob.size||typeof OfflineAudioContext==='undefined'||typeof Worker==='undefined')return
  try{
    const rate=8000
    const buffer=await new OfflineAudioContext(1,1,rate).decodeAudioData(await blob.arrayBuffer())
    const samples=buffer.getChannelData(0).slice()
    const worker=new Worker(new URL('./recording-measure.worker.ts',import.meta.url),{type:'module'})
    let timer:number|undefined
    try{
      return await new Promise<ReturnType<typeof recordingEvidence>|undefined>(resolve=>{
        timer=window.setTimeout(()=>resolve(undefined),16000)
        worker.onmessage=({data})=>resolve(data)
        worker.onerror=()=>resolve(undefined)
        worker.postMessage({samples,turns,duration,lost},[samples.buffer])
      })
    }finally{
      window.clearTimeout(timer)
      worker.terminate()
    }
  }catch{return}
}
