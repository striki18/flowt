import {measure} from './measure.mjs'
self.onmessage=({data:{samples,turns,duration,lost}})=>{
  try{self.postMessage({result:measure(samples,turns,duration,lost)})}
  catch{self.postMessage({result:null})}
}
