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
   if(!['practice.tsx','services.ts','comparison.ts','growth.tsx','pages.tsx','voice-settings.tsx'].includes(file))return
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
   if(file==='comparison.ts')swap('return validScoredAttempt(r)&&r.score.rubricVersion','return trusted(r)&&validScoredAttempt(r)&&r.score.rubricVersion')
   if(file==='voice-settings.tsx'){
    swap('const [ready, list]', 'const [checked,check]=useState(false);const [ready, list]')
    swap('.then(list)', '.then(items=>{list(items);check(true)})')
    swap('list(verified);','list(verified);check(true);')
    swap('{ready.length', '{checked&&<span role="status" className="block">{ready.length} of {ids.length} downloaded</span>}{ready.length')
    swap('· {id[1] === "f" ? "Female" : "Male"}','· {id[1] === "f" ? "Female" : "Male"}{ready.includes(id)?" · Downloaded":""}')
   }
   if(file==='pages.tsx'){
    swap('export function TrackPage() {',`export function TrackPage() {
      useChecks()`)
    swap("item.score.overall.toFixed(1) + ' / 10'", "checking(item)?'Checking…':trusted(item)?item.score.overall.toFixed(1) + ' / 10':'Unverified'")
    swap('!track || validScoredAttempt(item)', '!track || trusted(item) && validScoredAttempt(item)')
    swap('item.config.track === track && !item.config.benchmark','trusted(item) && item.config.track === track && !item.config.benchmark')
    swap('<SpeechPatterns sessions={sessions}/>','<SpeechPatterns sessions={sessions.filter(trusted)}/>')
   }
   if(file==='growth.tsx'){
    swap("['Speaking progress','Skill profile','Activity','Speech habits','Retention']", "['Weekly benchmark','Benchmark skills','Activity','Speech habits','Retention','Latest skills']")
    swap("const score=(r?:Result)=>r?.score", "const score=(r?:Result)=>r&&!trusted(r)?'Unverified':r?.score")
    swap('const {latest,first,series,prior,label}=benchmarkState(sessions)',`const {latest,first,series,prior}=benchmarkState(sessions.filter(trusted))
 const {label}=benchmarkState(sessions)
 const recent=spoken.slice().sort((a,b)=>b.finishedAt-a.finishedAt)
 const habits=recent.filter(r=>trusted(r)&&r.score.analytics?.fillers>0&&fillers(r)!=null).reverse()
`)
    swap('<section className="growth-slide"', '<Recent spoken={spoken} dateKey={dateKey}/><section className="growth-slide"')
    code="import {Recent,SkillSnapshot} from '../../android/recent.jsx'\n"+code
    swap('const [i,show]=useState(0)', 'const [i,show]=useState(5)')
    swap('show((i+(dx>0?1:4))%5)','show((i+(dx>0?1:5))%6)')
    swap('show((i+4)%5)','show((i+5)%6)')
    swap('show((i+1)%5)','show((i+1)%6)')
    swap('{i===2?<Calendar','{i===5?<SkillSnapshot recent={recent}/>:i===2?<Calendar')
    swap("'trends','retention'][i]", "'trends','retention','history'][i]")
    swap('Complete reviews to see retention.', 'Retention needs verified practice and a later review.')
    swap('!latest?empty:i===0?',`i===3?(habits.length?<><small>Confirmed fillers per speaking minute</small><Plot bars series={habits}/></>:<p>No verified filler counts yet.</p>):!latest?(benchmarkState(sessions).latest?<p>Baseline saved. No verified benchmark for comparison yet.</p>:empty):i===0?`)
    swap(`i===1?<Radar first={first} last={latest}/>:<><small>Detected fillers per speaking minute</small><Plot bars series={series}/><small>Speaking pace · {latest.score.analytics?.wordsPerMinute??'—'} words/min</small></>`, '<Radar first={first} last={latest}/>')
    swap('const {first,latest,prior}=benchmarkState(sessions)','const {first,latest,prior}=benchmarkState(sessions.filter(trusted))')
   }
   if(file==='practice.tsx'){
    swap('  const change = sameCoverage',`  useChecks()
  const change = trusted(result) && previous && trusted(previous) && sameCoverage`)
    swap('{previous&&sameCoverage&&','{previous&&trusted(previous)&&trusted(result)&&sameCoverage&&')
    swap('previous?.score.goals?.length&&sameCoverage?', 'previous?.score.goals?.length&&sameCoverage&&trusted(result)&&trusted(previous)?')
    swap('    {score.breakdown&&<div', '      <SkillChange row={result} previous={previous} comparable={sameCoverage}/>{score.breakdown&&<div')
    swap('<ScoreGauge score={score.overall}/>','{trusted(result)?<ScoreGauge score={score.overall}/>:<small>{checking(result)?"Checking…":"Estimate · "+score.overall.toFixed(1)+" / 10"}</small>}')
    swap("score.audioAnalyzed?'Audio and transcript assessed'", "!trusted(result)?'Provisional feedback · excluded from verified progress':score.audioAnalyzed?'Audio and transcript assessed'")
    swap('    {score.analytics&&<div',`    <PhoneEvidence key={result.id} row={result} recording={cloud.recording}/>
    {score.analytics&&<div`)
    swap('score.coverage?.uncertain?(score.analytics.fillers', " !trusted(result)||score.status!=='scored'||!score.audioAnalyzed?'Unverified':score.coverage?.uncertain?(score.analytics.fillers")
    swap("score.analytics.fillers||'None confirmed'","score.analytics.fillers||'No verified count'")
   }
   changed.add(file)
   return "import {SkillChange,useChecks,capture,trusted,PhoneEvidence,checking} from '../../android/phone-evidence.jsx'\n"+code
  },
  buildEnd(error){if(!error&&changed.size!==6)throw Error('Missing Android evidence integration')}
 })
 cfg.build.outDir='android/build/phone/dist'
 return cfg
})
