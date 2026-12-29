import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
const load=async path=>{
  const source=readFileSync(new URL(path,import.meta.url),'utf8')
  const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
  return import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))
}
const {buyers,modes,buyerContext}=await load('../src/studio/catalog.ts')
const {scenarioProfiles,buildFlowConfig,scenarioVersion}=await load('../src/studio/scenario-depth.ts')
const cases=buyers.flatMap(buyer=>buyer.scenarios.map(scenario=>({buyer,scenario,key:buyer.id+'/'+scenario.id})))
test('all 15 buyers and 40 existing scenarios have a unique behaviour profile',()=>{
  assert.equal(buyers.length,15)
  assert.equal(cases.length,40)
  assert.deepEqual(Object.keys(scenarioProfiles).sort(),cases.map(c=>c.key).sort())
  for(const field of ['situation','authority','constraints','hidden','progress','exit']){
    const values=Object.values(scenarioProfiles).map(p=>p[field])
    assert.equal(new Set(values).size,40,field)
    assert(values.every(x=>x.length>40),field)
  }
  for(const p of Object.values(scenarioProfiles)){
    assert(p.opening.length>10)
    assert(p.objections.length>=3)
    assert.equal(new Set(p.objections).size,p.objections.length)
    assert(p.objections.every(x=>x.length>10))
  }
})
test('all 120 scenario-mode combinations produce a bounded versioned conversation configuration',()=>{
  for(const {buyer,scenario,key} of cases)for(const mode of modes){
    const c=buildFlowConfig(buyer,scenario,mode,'intermediate',buyerContext[buyer.id].priority)
    const p=scenarioProfiles[key]
    assert.equal(c.track,'flow');assert.equal(c.itemId,buyer.id);assert.equal(c.scenarioId,scenario.id)
    assert.equal(c.mode,mode.id);assert.equal(c.scenarioVersion,scenarioVersion);assert.equal(c.level,'intermediate')
    assert(c.context.length<=4000,key)
    for(const field of ['situation','authority','constraints','hidden','progress','exit'])assert(c.context.includes(p[field]),key+': '+field)
    assert(c.prompts.length<=10);assert(c.prompts.every(x=>x.length<=1000))
    assert.equal(c.prompts[0],mode.id==='objection'?p.objections[0]:p.opening)
  }
})

test('the original 61 drills retain distinct progressive tasks, the benchmark stays fixed',async()=>{
 const {drills,trainLevelChallenge}=await load('../src/studio/catalog.ts')
 const {goalsFor}=await load('../supabase/functions/flowt-api/goals.ts')
 assert.equal(drills.length,62)
 for(const d of drills){
   const levels=['beginner','intermediate','advanced']
   const lists=levels.map(level=>goalsFor(d.id,level))
   for(const goals of lists)assert.equal(new Set(goals).size,3,d.id)
   if(d.id==='benchmark-speaking')assert.deepEqual(lists[0],lists[2])
   else{
     assert.equal(new Set(lists.map(g=>g[2])).size,3,d.id)
     assert.equal(new Set(levels.map(level=>trainLevelChallenge(d.id,level))).size,3,d.id)
   }
 }
})

test('behaviour coaching covers the existing catalogue and respects the benchmark and interview role',async()=>{
 const {drills}=await load('../src/studio/catalog.ts')
 const {coachingFor}=await load('../supabase/functions/flowt-api/behaviour.ts')
 for(const drill of drills){
   for(const phase of ['live','assessment']){
     const text=coachingFor({itemId:drill.id},phase)
     if(drill.id==='benchmark-speaking')assert.equal(text,'')
     else assert.match(text,/observable behaviour/,drill.id)
   }
 }
 for(const itemId of ['custom-conversation','solo','remix','interview']){
   assert.match(coachingFor({itemId},'assessment'),/existing goals/)
 }
 for(const mode of ['call','opener','objection']){
   const c={itemId:'skeptic',mode}
   assert.match(coachingFor(c,'live'),/buyer|caller/)
   assert.match(coachingFor(c,'assessment'),/observable behaviour/)
 }
 assert.match(coachingFor({itemId:'interview',mode:'call'},'live'),/role-relevant/)
 assert.match(coachingFor({itemId:'negotiation-boundaries',level:'advanced'},'live'),/realistic constraint/)
 assert.match(coachingFor({itemId:'negotiation-boundaries',level:'beginner'},'live'),/supportive/)
})

test('every drill, sales mode and practice task has a short worked example',async()=>{
 const {drills}=await load('../src/studio/catalog.ts')
 const {lessonFor}=await load('../src/studio/lessons.ts')
 const examples=[
   ...drills.map(d=>lessonFor(d.id)),
   ...buyers.flatMap(b=>modes.map(m=>lessonFor(b.id,m.id))),
   ...['interview','custom-conversation','solo'].map(id=>lessonFor(id)),
   ...['Make the case','Compress it','Drop the jargon','Win trust','Recover','Tell a story'].map(round=>lessonFor('remix',undefined,round))
 ]
 for(const example of examples){
   assert.equal(example.length,3)
   assert.ok(example.every(line=>line.trim()&&line.length<=100))
   assert.notEqual(example[1],example[2])
 }
 assert.equal(new Set(examples.slice(-6)).size,6)
})
