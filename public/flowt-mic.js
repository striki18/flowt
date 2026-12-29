// Transfer mono PCM in ~40ms blocks, without routing the microphone to speakers.
class FlowtMic extends AudioWorkletProcessor {
  constructor() { super(); this.buffer=new Float32Array(Math.round(sampleRate/25));this.offset=0 }
  process(inputs) {
    const data=inputs[0]?.[0]
    if(data) for(let i=0;i<data.length;i++){
      this.buffer[this.offset++]=data[i]
      if(this.offset===this.buffer.length){const b=this.buffer;this.port.postMessage(b,[b.buffer]);this.buffer=new Float32Array(Math.round(sampleRate/25));this.offset=0}
    }
    return true
  }
}
registerProcessor('flowt-mic',FlowtMic)
