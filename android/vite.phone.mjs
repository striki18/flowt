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
   if(!['practice.tsx','services.ts','comparison.ts','growth.tsx','pages.tsx','voice-settings.tsx','benchmark.ts','solo.tsx'].includes(file))return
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
    swap('const {first,latest,prior}=benchmarkState(sessions)','const {first,latest,prior}=benchmarkState(sessions.filter(verifiedAttempt))')
   }
   if(file==='solo.tsx'){
    swap("const variation=review||title.startsWith('Replay · ')?''", "const variation=review?review.prompts[1]||'':title.startsWith('Replay · ')?''")
    swap('async function start(){', 'async function start(exact?:SessionConfig){')
    swap('const fresh=impromptu?', 'const fresh=impromptu&&!exact?')
    swap('if(impromptu)setSubject(fresh)', 'if(impromptu&&!exact)setSubject(fresh)')
    swap('title,variation,prompt:[recordedPrompt,baseConstraint].filter(Boolean).join(" ")', `title:exact?.title??title,variation:exact?exact.prompts[1]||'':variation,prompt:exact?.context??[recordedPrompt,baseConstraint].filter(Boolean).join(" ")`)
    swap('const [scored,score]=useState', 'const replayBox=useRef<HTMLDivElement>(null);const [scored,score]=useState')
    swap('<div className="mt-4"><Clip row={latest}/>', '<div className="mt-4" ref={replayBox}><Clip row={latest}/>')
    swap('<p>{coachingCopy(scored.score.feedback,confirmedFillerCount(scored.score))}</p>', `<AttemptReview key={scored.id} row={scored} sessions={workspace.sessions}
      replay={latest.audio?(from,end)=>playMoment(replayBox.current?.querySelector('audio'),from,end):undefined}
      repeat={disabled||busy||recording?undefined:config=>{replayBox.current?.querySelector('audio')?.pause();void start(config)}}/><p>{coachingCopy(scored.score.feedback,phoneFillerCount(scored))}</p>`)
   }
   if(file==='practice.tsx'){
    swap('result={result} previous={previousComparable(workspace.sessions,result)} repeat={practice.retry}/>', 'result={result} previous={previousComparable(workspace.sessions,result)} repeat={practice.retry} retryFrom={practice.retryFrom}/>')
    swap('previous={previous} repeat={practice.retry}', 'previous={previous} repeat={practice.retry} retryFrom={practice.retryFrom}')
    code=code.replace(/    <div className="mt-4" data-web-retry>[\s\S]+?    <\/div>\r?\n/,'')
    swap('  function cleanup() {','  function cleanup() {\n    setLivePractice(false)')
    swap("    phase.current='starting';setRun(", "    setLivePractice(true);phase.current='starting';setRun(")

    swap('Scorecard({ result, previous, repeat, showBest }', 'Scorecard({ result, previous:providedPrevious, repeat, showBest, retryFrom }')
    swap('previous?: Result; repeat?', 'previous?: Result; retryFrom?:Result|null; repeat?')
    swap('  const sameCoverage = previous && comparableScores(previous,result)',`  useChecks()
  const allRows=reviewSessions
  const previous=previousComparable(allRows.filter(learnable),result)??(providedPrevious&&learnable(providedPrevious)?providedPrevious:undefined)
  const sameCoverage=previous&&learnable(result)&&comparableScores(previous,result)`)
    swap('  const verifiedFillers=confirmedFillerCount(result.score)', '  const verifiedFillers=phoneFillerCount(result)')
    swap('sessionReview(result,reviewSessions,row=>confirmedFillerCount(row.score))','sessionReview(result,reviewSessions,phoneFillerCount)')
    swap('  const fillerCues=score.coverage?.events||[]','  const fillerCues=phoneFillerCues(result)')
    swap('confirmedFillerCount(previous.score)', 'phoneFillerCount(previous)')
    code=code.replaceAll('Confirmed fillers','Confirmed um / uh')
    swap('    {score.breakdown&&<p', '    <AttemptReview key={result.id} row={result} sessions={allRows} repeat={repeat} retryFrom={retryFrom} beforeRetry={beforeRetry} feedbackPlaying={debriefVoice.playing}/>\n    {score.breakdown&&<p')
    swap("score.audioAnalyzed?'Audio and transcript assessed'", "!trusted(result)?'Provisional feedback · excluded from verified progress':score.audioAnalyzed?'Audio and transcript assessed'")
    swap('    {score.analytics&&<div', '    <PhoneEvidence key={result.id} row={result} recording={cloud.recording}/>\n    {score.analytics&&(trusted(result)||score.analytics.source===\'recording-estimate\'||score.analytics.source===\'recording-verified\')&&<div')
   }
   changed.add(file)
   return "import {AttemptReview,playMoment} from '../../android/attempt-review.jsx'\nimport {phoneFillerCount,verifiedPhoneFillerCount,phoneFillerCues,useChecks,capture,trusted,PhoneEvidence,checking,setLivePractice} from '../../android/phone-evidence.jsx'\n"+code
  },
  buildEnd(error){if(!error&&changed.size!==8)throw Error('Missing Android evidence integration')}
 })
 cfg.build.outDir='android/build/phone/dist'
 return cfg
})
