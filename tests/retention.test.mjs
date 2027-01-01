import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
const transpile=(path)=>ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
const asModule=(js)=>'data:text/javascript;base64,'+Buffer.from(js).toString('base64')
const comparison=asModule(transpile('../src/studio/comparison.ts'))
const scenario=asModule(transpile('../src/studio/scenario-depth.ts'))
const code=transpile('../src/studio/retention.ts').replace("'./comparison'",JSON.stringify(comparison)).replace("'./scenario-depth'",JSON.stringify(scenario))
const {languageReviews,sessionVariation,spokenTargets,recordingVariation,goalReviews,freshObservations,usageExamples,nextWordCheck,reviewCycle,reviewEvidence,buildReviewPlans,repeatPracticePath,retentionIntervals}=await import(asModule(code))
const day=86_400_000, start=Date.UTC(2026,11,1,9)
const config={track:'flow',itemId:'skeptic',mode:'call',scenarioId:'bad-quarter',scenarioVersion:'flowt-scenario-v2',title:'Dana',subtitle:'Full call · Bad quarter',level:'beginner'}
const transcript=[{speaker:'coach',text:'Tell me about your product.'},{speaker:'user',text:'We can solve all of your operational issues in a short time.'}]
const scoreSkill=(value=5)=>({name:'Discovery',value,evidence:['We can solve all of your operational issues'],correction:'Ask a specific discovery question before pitching.',nextDrill:'show-your-thinking'})
const attempt=(id,finishedAt,value=5,changes={})=>({id,finishedAt,duration:60,config:{...config,...changes.config},transcript:changes.transcript??transcript,score:{status:'scored',overall:value,skills:[scoreSkill(value)],rubricVersion:'flowt-v4',coverage:{eligible:true},model:'test-model',audioAnalyzed:true,...changes.score}})
const base=attempt('base',start)
const plan=(list,now=start+100*day)=>buildReviewPlans([attempt('prior',start-1000),...list],now)[0]
test('only evidence-backed current weak skills create retention reviews',()=>{
  assert.equal(buildReviewPlans([base]).length,0);assert.equal(plan([base]).passes,0)
  assert.equal(plan([base]).dueAt,start)
  for(const invalid of [
    attempt('a',start,8),
    attempt('b',start,5,{score:{status:'insufficient_evidence'}}),
    attempt('c',start,5,{score:{model:undefined}}),
    attempt('d',start,5,{score:{rubricVersion:'legacy'}}),
    attempt('e',start,5,{config:{scenarioVersion:undefined}}),
    attempt('f',start,5,{config:{benchmark:true}}),
    attempt('g',start,5,{transcript:[{speaker:'coach',text:transcript[1].text}]}),
    attempt('h',start,5,{score:{skills:[{...scoreSkill(),correction:undefined}]}}),
  ])assert.equal(plan([invalid]),undefined,invalid.id)
})
test('review passes advance at or after the scheduled interval, not by repeating early or duplicating a result',()=>{
  const first=attempt('first',start+1000,8)
  assert.equal(plan([base,first,first]).passes,1)
  assert.equal(plan([base,first]).dueAt,first.finishedAt+day)
  assert.equal(plan([base,first,attempt('early',start+2*1000,9)]).passes,1)
  const second=attempt('second',first.finishedAt+day,7)
  assert.equal(plan([second,first,base]).passes,2)
  assert.equal(plan([base,first,second]).dueAt,second.finishedAt+3*day)
})
test('a later low score resets review intervals even before the next scheduled check',()=>{
  const first=attempt('pass',start+1000,8), failed=attempt('fail',start+2000,6)
  const x=plan([base,first,failed])
  assert.equal(x.passes,0);assert.equal(x.lastFailure,true);assert.equal(x.dueAt,failed.finishedAt+day)
  assert.equal(plan([base,first,failed,attempt('too-early',start+3000,8)]).passes,0)
  assert.equal(plan([base,first,failed,attempt('retry',failed.finishedAt+day,8)]).passes,1)
})
test('different difficulty, scenarios, model and recordings cannot advance the comparable review',()=>{
  const first=attempt('pass',start+1000,8), after=first.finishedAt+day
  const variants=[{config:{level:'intermediate'}},{config:{scenarioId:'no-show'}},{score:{model:'different'}},{score:{audioAnalyzed:false}},{score:{skills:[{...scoreSkill(8),evidence:['not said']}]}}]
  for(const [idx,change] of variants.entries())assert.equal(plan([base,first,attempt('v'+idx,after,8,change)]).passes,1)
  const different=attempt('new-scenario',after,8,{config:{scenarioId:'no-show',subtitle:'Full call · No-show'}})
  const p=plan([base,first,different]);assert.equal(p.transfer.result.id,'new-scenario');assert.equal(p.passes,1)
})
test('all six spaced checks require their due dates and a later weakness starts a new cycle',()=>{
  const list=[base];let next=start+1000
  for(let i=0;i<retentionIntervals.length;i++){list.push(attempt('pass'+i,next,8));next+=(retentionIntervals[i+1]??0)*day}
  const completed=plan(list);assert.equal(completed.passes,6);assert.equal(completed.dueAt,null)
  const relapse=attempt('relapse',next+day,4)
  const renewed=plan([...list,relapse]);assert.equal(renewed.passes,0);assert.equal(renewed.baseline.id,'relapse');assert.equal(renewed.dueAt,relapse.finishedAt)
})
test('review deep links preserve exact Flow and Train task conditions',()=>{
  assert.equal(repeatPracticePath(config),'/studio/flow?mode=call&buyer=skeptic&scenario=bad-quarter&level=beginner')
  assert.equal(repeatPracticePath({track:'train',itemId:'one-minute-talk',level:'intermediate'}),'/studio/train?drill=one-minute-talk&level=intermediate')
})

test('self-reported recall and missions never advance scored checks or prove transfer',()=>{
 const [plan]=buildReviewPlans([attempt('prior',start-1),attempt('first',start)],start+day)
 const cycle=reviewCycle(plan)
 const evidence=reviewEvidence(plan,[
   {cycle,at:start+1,kind:'recall',result:'remembered'},
   {cycle,at:start+2,kind:'mission',result:'reflection',text:'Tried it'},
   {cycle:'other',at:start+3,kind:'recall',result:'prompted'}
 ])
 assert.equal(evidence.history.length,2)
 assert.equal(evidence.latestRecall.result,'remembered')
 assert.equal(plan.passes,0)
 assert.equal(plan.transfer,undefined)
 assert.equal(evidence.stages.length,6)
 assert.match(evidence.stages[5][1],/Needs repeated/)
})

test('word transfer excludes coach cues, source exercise, early attempts and substrings',()=>{
 const word={phrase:'clear',at:start,source:'initial',passes:0,due:start}
 const sample=(id,text,coach='Question')=>({...attempt(id,start+day,8,{score:{skills:[{...scoreSkill(8),evidence:[text]}]}}),transcript:[{speaker:'coach',text:coach},{speaker:'user',text}],config:{itemId:id,prompts:[],context:'new setting',title:id}})
 const examples=usageExamples(word,[sample('initial','clear'),sample('a','clearly'),sample('b','clear','say clear'),sample('c','Clear example'),{...sample('d','clear'),finishedAt:start}])
 assert.deepEqual(examples.map(e=>e.id),['c'])
 const next=nextWordCheck(word,true,start)
 assert.equal(next.due,start+3*day)
 assert.equal(nextWordCheck(next,true,start+day).passes,1)
 assert.equal(nextWordCheck(next,false,start+day).due,start+2*day)
})

test('first-encounter checks exclude prior practice, coached responses and changed difficulty',()=>{
 const repeat=attempt('repeat',start+1000,8)
 const f=(id,n,scenarioId,extra={})=>attempt(id,start+n*day,8,{config:{scenarioId,...extra}})
 const challenge=f('challenge',1,'new-buyer')
 const assisted={...f('assisted',2,'assisted'),transcript:[{speaker:'coach',text:'Coach feedback: try a question'},transcript[1]]}
 const list=[base,repeat,challenge,assisted,f('repeat-new',3,'new-buyer'),f('hard',4,'different',{level:'advanced'})]
 const rows=freshObservations(plan(list),list,start+6*day)
 assert.deepEqual(rows.map(o=>o.id),['challenge'])
 assert.equal(rows[0].quote,transcript[1].text)
 assert.deepEqual(freshObservations(plan([base]),list,start+6*day),[])
})

test('independent evidence persists across scheduled passes, excludes cues and resets after a miss',()=>{
 const repeats=[1,2,5,12,26,56].map(n=>attempt('r'+n,start+n*day,8))
 const fresh=(n,value=8)=>attempt('f'+n,start+n*day,value,{config:{scenarioId:'new'+n}})
 const rows=[base,...repeats,fresh(3),fresh(4),fresh(17)]
 const evaluate=xs=>reviewEvidence(plan(xs),[],xs,start+100*day).sustained
 assert.deepEqual(evaluate(rows),{count:3,span:14,ready:true})
 assert.equal(evaluate(rows.slice(0,-1)).ready,false)
 assert.equal(evaluate([...rows,fresh(59,5)]).count,0)
 assert.equal(evaluate([...rows,attempt('miss',start+59*day,4),attempt('retry',start+61*day,9)]).count,0)
 const helped={...fresh(17),transcript:[{speaker:'coach',text:'Coach feedback: ask first'},transcript[1]]}
 assert.equal(evaluate([...rows.slice(0,-1),helped]).ready,false)
})

test('goal-specific practice requires matching evidence, difficulty and due dates',()=>{
  const task=(n,status,level='beginner',quote='We can solve')=>attempt('id'+n,start+n*1000,8,{config:{level},score:{goals:[{label:'Confirm the request',quote,status,note:'Repeat the detail.'}]}})
  const rows=[task(0,'developing'),task(1,'developing'),task(2,'achieved','advanced'),task(3,'achieved','beginner','made up'),task(4,'unobserved')]
  assert.equal(goalReviews(rows,start+day)[0].passes,0)
  rows.push(task(5,'achieved'),task(6,'achieved'))
  assert.equal(goalReviews(rows,start+day)[0].passes,1)
  rows.push(task(7,'developing'))
  const [repeat]=goalReviews(rows,start+day)
  assert.equal(repeat.passes,0)
  assert.equal(repeat.misses,3)
  assert.equal(repeat.dueAt,start+day+7000)
})

test('Experiment reviews stay with the recorded message, variation and scenario',()=>{
 for(const itemId of ['remix','solo','custom-conversation']){
   const config={itemId,track:'train',mode:undefined,scenarioVersion:undefined,scenarioId:undefined,title:'Same challenge',context:'Request a later deadline'}
   const make=(n,context,value)=>attempt(itemId+n,start+n*day,value,{config:{...config,context},score:{goals:[{label:'State a point',status:value<7?'developing':'achieved',quote:'We can solve',note:'Make the request.'}]}})
   const rows=[make(-2,config.context,5),make(-1,'Different message',5),make(0,config.context,5),make(1,'Different message',5),make(2,config.context,8)]
   for(const plans of [buildReviewPlans(rows,start+3*day),goalReviews(rows,start+3*day)]){
     assert.equal(plans.length,2)
     assert.equal(plans.find(p=>p.baseline.config.context===config.context).passes,1)
     assert.equal(plans.find(p=>p.baseline.config.context==='Different message').passes,0)
   }
 }
})
test('Business Vocabulary schedules only repeated evidence and links back to Train at the same level',()=>{
 const task={track:'train',itemId:'workwords-terms',level:'intermediate',mode:undefined,scenarioId:undefined,scenarioVersion:undefined}
 const row=(i,value)=>{const r=attempt('term-'+i,start+i*day,value,{config:task});r.score.skills[0].name='Vocabulary';return r}
 const first=row(0,5),second=row(1,6)
 assert.equal(buildReviewPlans([first],start+day).length,0)
 const plans=buildReviewPlans([first,second],start+day)
 assert.equal(plans.length,1)
 assert.equal(repeatPracticePath(plans[0].baseline.config),'/studio/train?drill=workwords-terms&level=intermediate')
 assert.equal(buildReviewPlans([first,second,row(2,8)],start+2*day)[0].passes,1)
})

test('words, phrases and sentences require independent delayed use, with transfer and no duplicate credit',()=>{
 const examples=[['word','verify'],['phrase','check with dispatch'],['sentence','I will call you back.']]
 for(const [kind,target] of examples){
   const entry={turn:1,quote:transcript[1].text,kind,target,hint:'Confirm the details',intent:'verify',use:false}
   const first=attempt('teach',start,8,{score:{language:[entry]}})
   const reuse=(i,days,coach='When will it arrive?')=>{
     const quote=transcript[1].text+' '+target
     return attempt('use'+i,start+days*day,8,{config:{itemId:'business-update',track:'train',context:'Give an update.',prompts:[]},transcript:[{speaker:'coach',text:coach},{speaker:'user',text:quote}],score:{language:[{...entry,quote,use:true}]}})
   }
   const now=start+100*day
   const ignored=reuse(0,1);ignored.score.coverage.uncertain=true
   const rows=[first,reuse(1,.5),reuse(2,1,target),ignored]
   assert.equal(languageReviews(rows,now)[0].passes,0)
   const valid=reuse(3,2)
   assert.deepEqual(spokenTargets([first],valid.transcript,now),[target])
   const next=sessionVariation([first],'business-update','beginner',now)
   assert.equal(next.recall,'verify')
   assert.equal(next.recallCue,entry.hint)
   assert.equal(JSON.stringify(next).includes(entry.quote),false)
   assert.equal(sessionVariation([first],'business-update','beginner',start).recallCue,undefined)
   assert.equal(languageReviews([...rows,valid,valid],now)[0].passes,1)
   const plan=languageReviews([...rows,valid,reuse(4,5),reuse(5,12),reuse(6,26),reuse(7,56)],now)[0]
   assert.equal(plan.passes,5);assert.equal(plan.transferred,true);assert.equal(plan.due,null)
 }
})
test('recorded speaking tasks vary the listener without changing the assigned script',()=>{
 const rows=[],variants=new Set()
 for(let i=0;i<15;i++){
   variants.add(recordingVariation(rows,'solo','Opinion','intermediate'))
   rows.push({...attempt(String(i),start),turns:1,config:{itemId:'solo',level:'intermediate',title:'Opinion'}})
 }
 assert.equal(variants.size,15)
})
