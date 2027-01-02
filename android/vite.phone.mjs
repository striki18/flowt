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
   if(!['practice.tsx','services.ts','comparison.ts','growth.tsx','pages.tsx','voice-settings.tsx','benchmark.ts'].includes(file))return
   function swap(before,after){
    if(!code.includes(before))throw Error('Android integration changed: '+file+' '+before)
    code=code.replace(before,after)
   }
   if(file==='services.ts'){
    swap('  return value as T',`  if(options.audio?.size&&value.result&&['finish','recordedPractice'].includes(String(data.action))){
      void capture(value.result,options.audio,data.activity?.lostMs||0).catch(()=>{})
    }
    return value as T`)
   }
   if(file==='comparison.ts'){
    swap('return validScoredAttempt(r)&&r.score.rubricVersion','return trusted(r)&&validScoredAttempt(r)&&r.score.rubricVersion')
    swap("r.config.itemId!=='no-fillers'","(r.config.itemId!=='no-fillers'||verifiedPhoneFillerCount(r)!==undefined)")
    swap("fillerClaim.test([goal.label,goal.note].join(' '))","(fillerClaim.test([goal.label,goal.note].join(' '))&&verifiedPhoneFillerCount(attempt)===undefined)")
   }
   if(file==='voice-settings.tsx'){
    swap('const [ready, list]', 'const [checked,check]=useState(false);const [ready, list]')
    swap('.then(list)', '.then(items=>{list(items);check(true)})')
    swap('list(verified);','list(verified);check(true);')
    swap('{ready.length', '{checked&&<span role="status" className="block">{ready.length} of {ids.length} downloaded</span>}{ready.length')
    swap('· {id[1] === "f" ? "Female" : "Male"}','· {id[1] === "f" ? "Female" : "Male"}{ready.includes(id)?" · Downloaded":""}')
   }
   if(file==='pages.tsx'){
    code="import {learnable as verifiedAttempt} from './comparison'\n"+code
    swap('export function TrackPage() {','export function TrackPage() {\n  useChecks()')
    swap('<VocabularyPractice sessions={sessions}/>','<VocabularyPractice sessions={sessions.filter(verifiedAttempt)}/>')
    swap('const flowSessions=sessions.filter(s=>s.config.track', 'const flowSessions=sessions.filter(s=>verifiedAttempt(s)&&s.config.track')
    swap('const training=sessions.find(s=>s.finishedAt', 'const training=sessions.find(s=>verifiedAttempt(s)&&s.finishedAt')
    swap('item.config.track === track && !item.config.benchmark','verifiedAttempt(item) && item.config.track === track && !item.config.benchmark')
    swap('<SpeechPatterns sessions={sessions}/>','<SpeechPatterns sessions={sessions.filter(verifiedAttempt)}/>')
   }
   if(file==='benchmark.ts'){
    const start=code.indexOf('export function fillers(')
    if(start<0)throw Error('Android benchmark measurements changed')
    code=code.slice(0,start)+"export {acousticRate as fillers} from '../../android/phone-evidence.jsx'\n"
   }
   if(file==='growth.tsx'){
    code="import {learnable as verifiedAttempt} from './comparison'\n"+code
    swap('export function Growth({sessions,spoken}:Rows&{spoken:Result[]}){','export function Growth({sessions,spoken}:Rows&{spoken:Result[]}){\n useChecks()')
    swap('const verifiedFillersForTrack=(row:Result)=>confirmedFillerCount(row.score)','const verifiedFillersForTrack=verifiedPhoneFillerCount')
    swap('const {first,latest,prior}=benchmarkState(sessions)','const {first,latest,prior}=benchmarkState(sessions.filter(verifiedAttempt))')
   }
   if(file==='practice.tsx'){
    swap('  function cleanup() {','  function cleanup() {\n    setLivePractice(false)')
    swap("    phase.current='starting';setRun(", "    setLivePractice(true);phase.current='starting';setRun(")
    swap('  const verifiedFillers=confirmedFillerCount(score)','  useChecks()\n  const verifiedFillers=phoneFillerCount(result)')
    swap('  const measure=(row:Result)=>confirmedFillerCount(row.score)','  const measure=phoneFillerCount')
    swap('  const phoneMetrics=deliveryOnPhone(result)','  const phoneMetrics=phoneDelivery(result)')
    swap('        <SectionReview result={result} repeat={repeat}/>','        <SectionReview result={result} repeat={repeat}/>\n        <PhoneEvidence key={result.id} row={result} recording={cloud.recording} compact/>')
   }
   changed.add(file)
   return "import {phoneFillerCount,verifiedPhoneFillerCount,phoneDelivery,useChecks,capture,trusted,PhoneEvidence,checking,setLivePractice} from '../../android/phone-evidence.jsx'\n"+code
  },
  buildEnd(error){if(!error&&changed.size!==7)throw Error('Missing Android evidence integration')}
 })
 cfg.build.outDir='android/build/phone/dist'
 return cfg
})
