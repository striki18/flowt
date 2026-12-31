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
   if(file==='comparison.ts')swap('return validScoredAttempt(r)&&r.score.rubricVersion','return trusted(r)&&validScoredAttempt(r)&&r.score.rubricVersion')
   if(file==='voice-settings.tsx'){
    swap('const [ready, list]', 'const [checked,check]=useState(false);const [ready, list]')
    swap('.then(list)', '.then(items=>{list(items);check(true)})')
    swap('list(verified);','list(verified);check(true);')
    swap('{ready.length', '{checked&&<span role="status" className="block">{ready.length} of {ids.length} downloaded</span>}{ready.length')
    swap('· {id[1] === "f" ? "Female" : "Male"}','· {id[1] === "f" ? "Female" : "Male"}{ready.includes(id)?" · Downloaded":""}')
   }
   if(file==='pages.tsx'){
    code="import {learnable as verifiedAttempt} from './comparison'\n"+code
    swap('export function TrackPage() {',`function historyLabel(item,sessions){
      if(checking(item))return 'Checking…'
      if(!verifiedAttempt(item))return 'Unverified'
      const previous=previousComparable(sessions.filter(verifiedAttempt),item)
      const score=item.score.overall.toFixed(1)+' / 10'
      if(!previous)return score
      const diff=Math.round((item.score.overall-previous.score.overall)*10)/10
      return score+' · '+(diff>0?'+':'')+diff.toFixed(1)
    }
    export function TrackPage() {
      useChecks()`)
    swap("item.score.overall.toFixed(1) + ' / 10'", "historyLabel(item,sessions)")
    swap('<VocabularyPractice sessions={sessions}/>','<VocabularyPractice sessions={sessions.filter(verifiedAttempt)}/>')
    swap('const flowSessions=sessions.filter(s=>s.config.track', 'const flowSessions=sessions.filter(s=>verifiedAttempt(s)&&s.config.track')
    swap('const training=sessions.find(s=>s.finishedAt', 'const training=sessions.find(s=>verifiedAttempt(s)&&s.finishedAt')
    swap('!track || validScoredAttempt(item)', '!track || verifiedAttempt(item) && validScoredAttempt(item)')
    swap('item.config.track === track && !item.config.benchmark','verifiedAttempt(item) && item.config.track === track && !item.config.benchmark')
    swap('<SpeechPatterns sessions={sessions}/>','<SpeechPatterns sessions={sessions.filter(verifiedAttempt)}/>')
   }
   if(file==='benchmark.ts'){
    const start=code.indexOf('export function fillers(')
    if(start<0)throw Error('Android benchmark measurements changed')
    code=code.slice(0,start)+"export {acousticRate as fillers} from '../../android/phone-evidence.jsx'\n"
   }
   if(file==='growth.tsx'){
    const start=code.indexOf(' const empty=',code.indexOf('export function Growth('))
    const end=code.indexOf('<nav className="settings-group" aria-label="Track details"',start)
    if(start<0||end<0)throw Error('Track layout changed')
    code=code.slice(0,start)+` return <div className="growth">
      <TrackInsights spoken={spoken} dateKey={dateKey} sessions={sessions} Plot={Plot}/>
    `+code.slice(end)
    code="import {TrackInsights} from '../../android/recent.jsx'\n"+code
    swap("['book','vocabulary','Active vocabulary',due?due+' due':''],", "")
    swap("['calendar','history','Session history',''],['audio','archive','Recordings','']", "['calendar','history','Session history',''],['book','retention','Retention','']")
    swap("'Fillers/min'","'Um / uh per speaking min'")
    swap('Complete reviews to see retention.', 'Retention needs verified practice and a later review.')
    swap("const score=(r?:Result)=>r?.score", "const score=(r?:Result)=>r&&!verifiedAttempt(r)?'Unverified':r?.score")
    code="import {learnable as verifiedAttempt} from './comparison'\n"+code
    swap('const {first,latest,prior}=benchmarkState(sessions)','const {first,latest,prior}=benchmarkState(sessions.filter(verifiedAttempt))')
   }
   if(file==='practice.tsx'){
    swap('  function cleanup() {','  function cleanup() {\n    setLivePractice(false)')
    swap("    phase.current='starting';setRun(", "    setLivePractice(true);phase.current='starting';setRun(")
    swap('    {score.analytics&&<div', '    {score.analytics&&trusted(result)&&<div')

    swap('(sales||interview||!!practice.result&&isFlow)', '(sales||!!practice.result&&isFlow&&!interview)')
    code=code.replaceAll('>‹ Apply</Link>', '>Back</Link>')
    swap('Scorecard({ result, previous, repeat }', 'Scorecard({ result, previous:providedPrevious, repeat }')
    swap('  const sameCoverage = previous && comparableScores(previous,result)',`  useChecks()
  const allRows=useStudio().workspace.sessions
  const baseline=allRows.filter(row=>row.id!==result.id&&row.finishedAt<result.finishedAt&&learnable(row)&&comparableScores(row,result)).sort((a,b)=>a.finishedAt-b.finishedAt)[0]
  const previous=previousComparable(allRows.filter(learnable),result)??(providedPrevious&&learnable(providedPrevious)?providedPrevious:undefined)
  const sameCoverage=previous&&learnable(result)&&comparableScores(previous,result)`)
    swap('  const change = sameCoverage',`
  const change = trusted(result) && previous && trusted(previous) && sameCoverage`)
    swap('{previous&&sameCoverage&&','{previous&&trusted(previous)&&trusted(result)&&sameCoverage&&')
    swap('previous?.score.goals?.length&&sameCoverage?', 'previous?.score.goals?.length&&sameCoverage&&trusted(result)&&trusted(previous)?')
    swap('    {score.breakdown&&<div', '      <SkillChange row={result} previous={previous} comparable={sameCoverage} verified={learnable(result)}/>{score.breakdown&&<div')
    swap('<ScoreGauge score={score.overall}/>','{trusted(result)?<ScoreGauge score={score.overall}/>:<small>{checking(result)?"Checking…":"Estimate · "+score.overall.toFixed(1)+" / 10"}</small>}')
    swap("score.audioAnalyzed?'Audio and transcript assessed'", "!trusted(result)?'Provisional feedback · excluded from verified progress':score.audioAnalyzed?'Audio and transcript assessed'")
    swap('    {score.analytics&&trusted(result)&&<div',`    <PhoneEvidence key={result.id} row={result} recording={cloud.recording} baseline={baseline}/>
    {score.analytics&&trusted(result)&&<div`)
    code=code.split('\n').filter(line=>!line.includes('Filler examples · estimated times')).map(line=>
      line.replace(/<div><dt>Fillers detected<\/dt>.*?<\/dd><\/div>/,'')
        .replace(/<p>\{previous.score.coverage\?\.uncertain\?'Uncertain filler count'.*?fillers'\}<\/p>/,'')).join('\n')
   }
   changed.add(file)
   return "import {SkillChange,useChecks,capture,trusted,PhoneEvidence,checking,setLivePractice} from '../../android/phone-evidence.jsx'\n"+code
  },
  buildEnd(error){if(!error&&changed.size!==7)throw Error('Missing Android evidence integration')}
 })
 cfg.build.outDir='android/build/phone/dist'
 return cfg
})
