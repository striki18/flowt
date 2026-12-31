// Only invoked by the Android build. Keep the normal Vite entry and web output untouched.
import base from '../vite.config.ts'
import {defineConfig} from 'vite'
export default defineConfig(async env=>{
 const cfg=await base(env)
 const changed=new Set()
 cfg.plugins.unshift({
  name:'phone-evidence', enforce:'pre',
  transform(code,id){
   const file=id.replaceAll('\\','/').split('/src/studio/')[1]
   if(!['practice.tsx','services.ts','comparison.ts'].includes(file))return
   function swap(before,after){
    if(!code.includes(before))throw Error('Android integration changed: '+file+' '+before)
    code=code.replace(before,after)
   }
   if(file==='services.ts'){
    swap('  return value as T',`  if(options.audio?.size&&value.result&&['finish','recordedPractice'].includes(String(data.action))){
      await capture(value.result,options.audio,data.activity?.lostMs||0).catch(()=>{})
    }
    return value as T`)
   }
   if(file==='comparison.ts')swap('return validScoredAttempt(r)&&r.score.rubricVersion','return trusted(r)&&validScoredAttempt(r)&&r.score.rubricVersion')
   if(file==='practice.tsx'){
    swap('    {score.analytics&&<div',`    <PhoneEvidence key={result.id} row={result} recording={cloud.recording}/>
    {score.analytics&&<div`)
    swap('score.coverage?.uncertain?(score.analytics.fillers', "score.status!=='scored'||!score.audioAnalyzed?'Unverified':score.coverage?.uncertain?(score.analytics.fillers")
    swap("score.analytics.fillers||'None confirmed'","score.analytics.fillers||'No verified count'")
   }
   changed.add(file)
   return "import {capture,trusted,PhoneEvidence} from '../../android/phone-evidence.jsx'\n"+code
  },
  buildEnd(error){if(!error&&changed.size!==3)throw Error('Missing Android evidence integration')}
 })
 cfg.build.outDir='android/build/phone/dist'
 return cfg
})
