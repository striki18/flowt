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
   if(file==='solo.tsx'){
    swap("const variation=review||title.startsWith('Replay · ')?''", "const variation=review?review.prompts[1]||'':title.startsWith('Replay · ')?''")
    swap('async function start(){', 'async function start(exact?:SessionConfig){')
    swap('const fresh=impromptu?', 'const fresh=impromptu&&!exact?')
    swap('if(impromptu)setSubject(fresh)', 'if(impromptu&&!exact)setSubject(fresh)')
    swap('title,variation,prompt:[recordedPrompt,baseConstraint].filter(Boolean).join(" ")', `title:exact?.title??title,variation:exact?exact.prompts[1]||'':variation,prompt:exact?.context??[recordedPrompt,baseConstraint].filter(Boolean).join(" ")`)
    swap('const [scored,score]=useState', 'const replayBox=useRef<HTMLDivElement>(null);const [scored,score]=useState')
    swap('<div className="mt-4"><Clip row={latest}/>', '<div className="mt-4" ref={replayBox}><Clip row={latest}/>')
    swap('<p>{scored.score.feedback}</p>', `<AttemptReview key={scored.id} row={scored} sessions={workspace.sessions}
      replay={latest.audio?(from,end)=>playMoment(replayBox.current?.querySelector('audio'),from,end):undefined}
      repeat={disabled||busy||recording?undefined:config=>{replayBox.current?.querySelector('audio')?.pause();void start(config)}}/><p>{scored.score.feedback}</p>`)
   }
   if(file==='practice.tsx'){
    swap('  const queued=useRef<number|null>(null)', '  const queued=useRef<number|null>(null);const stopAt=useRef<number|null>(null)')
    swap('      queued.current=detail.time','      stopAt.current=typeof detail.end===\'number\'?detail.end:null;queued.current=detail.time')
    swap('onLoadedMetadata={seek} controls','onLoadedMetadata={seek} onTimeUpdate={()=>{const audio=player.current;if(audio&&stopAt.current!==null&&audio.currentTime>=stopAt.current){stopAt.current=null;audio.pause()}}} controls')
    swap('  async function start(config:SessionConfig,brief?:string) {', '  const retryFrom=useRef<Result|null>(null)\n  async function start(config:SessionConfig,brief?:string,exact=false) {')
    swap('    if(phase.current||recovering)return', '    if(phase.current||recovering)return\n    retryFrom.current=exact?result:null')
    swap('if(!config.benchmark)config=', 'if(!exact&&!config.benchmark)config=')
    swap('scorePanel,warnTime:', 'scorePanel,retryFrom:retryFrom.current,retry:(config:SessionConfig)=>start(config,briefRef.current,true),warnTime:')
    swap('result={result} previous={previousComparable(workspace.sessions,result)}/>', 'result={result} previous={previousComparable(workspace.sessions,result)} repeat={practice.retry} retryFrom={practice.retryFrom}/>')
    swap('previous={previous} repeat={practice.start}', 'previous={previous} repeat={practice.retry} retryFrom={practice.retryFrom}')
    swap('  const repeatConfig=workspace.sessions.find(s=>s.id===repeatId)?.config', `  const repeatConfig=workspace.sessions.find(s=>s.id===repeatId)?.config
  const reviewRetry=useLocation().state?.reviewRetry&&repeatConfig&&!['interview','solo','remix'].includes(repeatConfig.itemId)?repeatConfig:undefined`)
    swap('const start=()=>void practice.start({track:', 'const start=()=>void (reviewRetry?.benchmark?practice.retry(reviewRetry):practice.start({track:')
    swap("context:'Fixed difficulty. Exercise: '+bench.prompt})", "context:'Fixed difficulty. Exercise: '+bench.prompt}))")
    swap('      <LivePanel practice={practice} />', `      <LivePanel practice={practice} />
      {reviewRetry&&!active&&!practice.result&&<button className={button+' w-full'} disabled={!geminiConfigured||practice.recovering} onClick={()=>void practice.retry(reviewRetry)}>Start same prompt</button>}`)
    swap('  function cleanup() {','  function cleanup() {\n    setLivePractice(false)')
    swap("    phase.current='starting';setRun(", "    setLivePractice(true);phase.current='starting';setRun(")
    swap('    {score.analytics&&<div', '    {score.analytics&&trusted(result)&&<div')

    swap('(sales||interview||!!practice.result&&isFlow)', '(sales||!!practice.result&&isFlow&&!interview)')
    code=code.replaceAll('>‹ Apply</Link>', '>Back</Link>')
    swap('Scorecard({ result, previous, repeat }', 'Scorecard({ result, previous:providedPrevious, repeat, retryFrom }')
    swap('previous?: Result; repeat?', 'previous?: Result; retryFrom?:Result|null; repeat?')
    swap('  const sameCoverage = previous && comparableScores(previous,result)',`  useChecks()
  const allRows=useStudio().workspace.sessions
  const previous=previousComparable(allRows.filter(learnable),result)??(providedPrevious&&learnable(providedPrevious)?providedPrevious:undefined)
  const sameCoverage=previous&&learnable(result)&&comparableScores(previous,result)`)
    swap('  const change = sameCoverage',`
  const change = trusted(result) && previous && trusted(previous) && sameCoverage`)
    swap('{previous&&sameCoverage&&','{previous&&trusted(previous)&&trusted(result)&&sameCoverage&&')
    swap('previous?.score.goals?.length&&sameCoverage?', 'previous?.score.goals?.length&&sameCoverage&&trusted(result)&&trusted(previous)?')
    swap('    {score.breakdown&&<div', '    <AttemptReview key={result.id} row={result} sessions={allRows} repeat={repeat} retryFrom={retryFrom}/>\n    {score.breakdown&&<div')
    swap('    {score.breakdown&&<p', '      <SkillChange row={result} previous={previous} comparable={sameCoverage} verified={learnable(result)}/>{score.breakdown&&<p')
    swap('<ScoreGauge score={score.overall}/>','{trusted(result)?<ScoreGauge score={score.overall}/>:<small>{checking(result)?"Checking…":"Estimate · "+score.overall.toFixed(1)+" / 10"}</small>}')
    swap("score.audioAnalyzed?'Audio and transcript assessed'", "!trusted(result)?'Provisional feedback · excluded from verified progress':score.audioAnalyzed?'Audio and transcript assessed'")
    swap('    {score.analytics&&trusted(result)&&<div',`    <PhoneEvidence key={result.id} row={result} recording={cloud.recording}/>
    {score.analytics&&trusted(result)&&<div`)
    code=code.split('\n').filter(line=>!line.includes('Filler examples · estimated times')).map(line=>
      line.replace(/<div><dt>Fillers detected<\/dt>.*?<\/dd><\/div>/,'')
        .replace(/<p>\{previous.score.coverage\?\.uncertain\?'Uncertain filler count'.*?fillers'\}<\/p>/,'')).join('\n')
   }
   changed.add(file)
   return "import {AttemptReview,playMoment} from '../../android/attempt-review.jsx'\nimport {SkillChange,useChecks,capture,trusted,PhoneEvidence,checking,setLivePractice} from '../../android/phone-evidence.jsx'\n"+code
  },
  buildEnd(error){if(!error&&changed.size!==8)throw Error('Missing Android evidence integration')}
 })
 cfg.build.outDir='android/build/phone/dist'
 return cfg
})
