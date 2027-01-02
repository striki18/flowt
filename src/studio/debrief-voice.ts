import {useEffect,useRef,useState} from 'react'
import {androidRead,androidVoices,speakAndroid} from './android-read'

export function useDebriefVoice(text:string,accent:'us'|'uk'|'au',auto:boolean){
  const [playing,setPlaying]=useState(false)
  const [unavailable,setUnavailable]=useState(false)
  const active=useRef<{promise:Promise<void>;stop:()=>void}|undefined>(undefined)
  const heard=useRef(false)
  const mounted=useRef(false)
  const retrying=useRef(false)
  const generation=useRef(0)

  function play(){
    if(!text)return Promise.resolve()
    if(active.current)return active.current.promise
    setPlaying(true);setUnavailable(false)
    const language={us:'en-US',uk:'en-GB',au:'en-AU'}[accent]
    let stopAudio=()=>{},resolve:()=>void=()=>{},done=false
    const promise=new Promise<void>(accept=>{resolve=accept})
    const timeout=window.setTimeout(()=>finish(false),45000)
    function finish(success:boolean){
      if(done)return
      done=true;window.clearTimeout(timeout);stopAudio();active.current=undefined
      if(success)heard.current=true
      if(mounted.current){setPlaying(false);setUnavailable(!success)}
      resolve()
    }
    active.current={promise,stop:()=>finish(false)}
    function browser(){
      if(done)return
      if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){finish(false);return}
      const utterance=new SpeechSynthesisUtterance(text)
      utterance.lang=language
      utterance.onend=()=>finish(true)
      utterance.onerror=()=>finish(false)
      stopAudio=()=>{utterance.onend=utterance.onerror=null;window.speechSynthesis.cancel()}
      try{window.speechSynthesis.speak(utterance)}catch{finish(false)}
    }
    if(androidRead){
      void androidVoices().then(voices=>{
        if(done)return
        const voice=voices.find(v=>v.lang.toLowerCase()===language.toLowerCase())
          ??voices.find(v=>v.lang.toLowerCase().startsWith('en')&&v.default)
          ??voices.find(v=>v.lang.toLowerCase().startsWith('en'))
        if(!voice){browser();return}
        stopAudio=speakAndroid(voice.voiceURI,[text],0,0,1,1,()=>{},()=>{},error=>error?browser():finish(true))
      }).catch(browser)
    }else browser()
    return promise
  }
  useEffect(()=>{
    generation.current++;mounted.current=true;heard.current=false;retrying.current=false
    setPlaying(false);setUnavailable(false)
    const queued=auto&&text?window.setTimeout(()=>void play(),0):undefined
    return ()=>{window.clearTimeout(queued);mounted.current=false;active.current?.stop()}
  },[text,accent,auto])

  async function beforeRetry(start:()=>void,readAloud:boolean){
    if(retrying.current)return
    const current=generation.current
    retrying.current=true
    try{
      if(active.current)await active.current.promise
      else if(readAloud&&text&&!heard.current)await play()
      if(mounted.current&&current===generation.current)start()
    }finally{if(current===generation.current)retrying.current=false}
  }
  return {playing,unavailable,play,beforeRetry}
}
