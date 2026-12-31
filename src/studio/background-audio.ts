import {Capacitor,registerPlugin} from '@capacitor/core'

const audio=registerPlugin<{
  begin(input:{session:string;practice:boolean}):Promise<void>
  end(input:{session:string}):Promise<void>
}>('ActiveAudio')

export function keepAudioRunning(practice:boolean,unavailable:()=>void){
  if(Capacitor.getPlatform()!=='android')return ()=>{}
  const session=crypto.randomUUID()
  let closed=false
  const started=audio.begin({session,practice})
  void started.catch(()=>{if(!closed)unavailable()})
  return ()=>{
    if(closed)return
    closed=true
    void started.then(()=>audio.end({session}),()=>{}).catch(()=>{})
  }
}
