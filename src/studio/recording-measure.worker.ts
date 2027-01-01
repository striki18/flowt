import {recordingEvidence} from './recording-evidence'
import type {Turn} from './services'

self.onmessage=({data}:MessageEvent<{samples:Float32Array;turns:Turn[];duration:number;lost:number}>)=>{
  const {samples,turns,duration,lost}=data
  self.postMessage(recordingEvidence(samples,turns,duration,lost))
}
