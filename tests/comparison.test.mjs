import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
const source=readFileSync(new URL('../src/studio/comparison.ts',import.meta.url),'utf8')
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
const {comparableScores,previousComparable,nextDifficulty,validScoredAttempt}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))
const base={id:'one',config:{track:'flow',itemId:'skeptic',mode:'call',scenarioId:'bad-quarter',level:'beginner'},transcript:[{speaker:'user',text:'A clear answer'}],duration:45,finishedAt:1,score:{status:'scored',overall:8,skills:[{name:'Opener',value:8,evidence:['clear']},{name:'Discovery',value:8,evidence:['clear']}],rubricVersion:'flowt-v4',coverage:{eligible:true},model:'test',audioAnalyzed:true,goals:['One','Two','Three'].map(label=>({label,status:'achieved',quote:'A clear answer'}))}}
const result=(changes={},config={},score={})=>({...base,...changes,config:{...base.config,...config},score:{...base.score,...score}})
test('zero duration, unscored and legacy results are excluded from numeric comparisons',()=>{
  assert(validScoredAttempt(base));assert(!validScoredAttempt(result({duration:0})));assert(!validScoredAttempt(result({}, {}, {status:'failed',overall:null})));assert(!validScoredAttempt(result({}, {}, {rubricVersion:undefined})))
})
test('comparison only permits matching scenario, difficulty, rubric, model and evidence coverage',()=>{
  assert(comparableScores(base,result({id:'two'})))
  for(const c of [{scenarioId:'no-show'},{mode:'opener'},{level:'intermediate'},{itemId:'founder'},{benchmark:true}])assert(!comparableScores(base,result({},c)))
  for(const s of [{rubricVersion:'flowt-v1'},{model:'new'},{audioAnalyzed:false},{skills:[{name:'Opener',value:8,evidence:['clear']}]}])assert(!comparableScores(base,result({}, {},s)))
})
test('previous comparison selects the latest matching attempt, not just the latest session',()=>{
  const current=result({id:'current',finishedAt:10})
  const earlier=result({id:'earlier',finishedAt:2})
  const latest=result({id:'latest',finishedAt:5})
  const unrelated=result({id:'unrelated',finishedAt:9},{scenarioId:'no-show'})
  assert.equal(previousComparable([earlier,unrelated,latest],current)?.id,'latest')
  assert.equal(previousComparable([],current),undefined)
})
test('difficulty advances one step using two comparable scored attempts only',()=>{
  const t=base.config
  assert.equal(nextDifficulty([base],t),'beginner')
  assert.equal(nextDifficulty([base,result({id:'two',finishedAt:2})],t),'intermediate')
  assert.equal(nextDifficulty([base,result({id:'two',finishedAt:2},{scenarioId:'no-show'})],t),'beginner')
  const newer=result({id:'new',finishedAt:3},{level:'intermediate'})
  assert.equal(nextDifficulty([base,newer],t),'intermediate')
  assert.equal(nextDifficulty([newer,result({id:'newer',finishedAt:4},{level:'intermediate'})],t),'advanced')
  assert.equal(nextDifficulty([base],{...t,benchmark:true}),'beginner')
})

test('revised scenarios start a new progression and cannot be compared to older versions',()=>{
  const old=[base,result({id:'two',finishedAt:2})]
  const revised=result({id:'revised',finishedAt:3},{scenarioVersion:'flowt-scenario-v2'})
  assert.equal(nextDifficulty(old,revised.config),'beginner')
  assert.equal(previousComparable(old,revised),undefined)
  assert(!comparableScores(base,revised))
  assert(comparableScores(revised,result({id:'second-revised',finishedAt:4},{scenarioVersion:'flowt-scenario-v2'})))
})
test('intentional lower-level review does not erase higher difficulty progression',()=>{
  const advanced=result({id:'advanced',finishedAt:3},{level:'advanced'})
  const review=result({id:'review',finishedAt:4},{level:'beginner'})
  assert.equal(nextDifficulty([advanced,base,review],base.config),'advanced')
})
test('difficulty uses verified goal verdicts instead of overall grade',()=>{
  const lowOverall=result({id:'low',finishedAt:2},{},{overall:3})
  assert.equal(nextDifficulty([base,lowOverall],base.config),'intermediate')
  const disputed=result({id:'disputed',finishedAt:2},{},{coverage:{eligible:true,uncertain:true}})
  assert.equal(nextDifficulty([base,disputed],base.config),'beginner')
})

test('high totals alone cannot advance a drill with missing or developing goals',()=>{
 const row=(id,status)=>result({id,finishedAt:id},{},{goals:['One','Two','Three'].map((label,i)=>({label,quote:'Learner evidence',status:i===2?status:'achieved'}))})
 assert.equal(nextDifficulty([row(1,'achieved'),row(2,'developing')],base.config),'beginner')
 assert.equal(nextDifficulty([row(1,'achieved'),row(2,'unobserved')],base.config),'beginner')
 assert.equal(nextDifficulty([row(1,'achieved'),row(2,'achieved')],base.config),'intermediate')
})
