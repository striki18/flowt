import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
const load=async path=>{
  const source=readFileSync(new URL(path,import.meta.url),'utf8')
  const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
  return import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))
}
const {buyers,modes,salesLevels,buyerContext,drills,practiceSections,practiceSectionId}=await load('../src/studio/catalog.ts')
const {scenarioProfiles,buildFlowConfig,scenarioVersion}=await load('../src/studio/scenario-depth.ts')
const cases=buyers.flatMap(buyer=>buyer.scenarios.map(scenario=>({buyer,scenario,key:buyer.id+'/'+scenario.id})))
test('all 15 buyers and 40 existing scenarios have a unique behaviour profile',()=>{
  assert.equal(buyers.length,15)
  assert.equal(cases.length,40)
  assert.deepEqual(salesLevels.flatMap(tier=>tier.buyers).sort(),buyers.map(buyer=>buyer.id).sort())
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
test('all scenario-mode combinations produce a bounded versioned conversation configuration',()=>{
  for(const {buyer,scenario,key} of cases)for(const mode of modes){
    const c=buildFlowConfig(buyer,scenario,mode,'intermediate',buyerContext[buyer.id].priority)
    const p=scenarioProfiles[key]
    assert.equal(c.track,'flow');assert.equal(c.itemId,buyer.id);assert.equal(c.scenarioId,scenario.id)
    assert.equal(c.mode,mode.id);assert.equal(c.scenarioVersion,scenarioVersion);assert.equal(c.level,'intermediate')
    assert(c.context.length<=4000,key)
    for(const field of ['situation','authority','constraints','hidden','progress','exit'])assert(c.context.includes(p[field]),key+': '+field)
    assert(c.prompts.length<=10);assert(c.prompts.every(x=>x.length<=1000))
    if(mode.id==='objection')assert.equal(c.prompts[0],p.objections[0])
    else if(['call','opener'].includes(mode.id))assert.equal(c.prompts[0],p.opening)
    else assert.notEqual(c.prompts[0],p.opening)
    if(mode.id==='follow-up')assert.match(c.context,/PRIOR CONTACT:/)
  }
})

test('all 69 progressive drills retain distinct progressive tasks, the benchmark stays fixed',async()=>{
 const {drills,trainLevelChallenge}=await load('../src/studio/catalog.ts')
 const {goalsFor}=await load('../supabase/functions/flowt-api/goals.ts')
 assert.equal(drills.length,70)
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
 for(const {id:mode} of modes){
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

test('every progressive lesson changes its model twice',async()=>{
 const {drills,presentationDrill,trainLevelChallenge}=await load('../src/studio/catalog.ts')
 const {lessonFor}=await load('../src/studio/lessons.ts')
 const {goalsFor}=await load('../supabase/functions/flowt-api/goals.ts')
 const ids=drills.filter(d=>d.id!=='benchmark-speaking').map(d=>d.id).concat(presentationDrill.id,'custom-conversation','interview','solo','remix',...modes.map(mode=>mode.id),'Make the case','Compress it','Drop the jargon','Win trust','Recover','Tell a story')
 const levels=['beginner','intermediate','advanced']
 for(const id of ids)assert.equal(new Set(levels.map(level=>lessonFor(id,undefined,undefined,level)[2])).size,3,id)
 for(const level of levels){
   assert.equal(goalsFor('presentation',level).length,3)
   assert.ok(trainLevelChallenge('presentation',level))
 }
})
test('a failed exchange can be retried despite high scores, and transfers only on supported evidence',async()=>{
 const {transferFor,retryMoment,transferCue}=await load('../src/studio/transfer.ts')
 const b={id:'assertiveness',turn:3,status:'developing',quote:'I agree',note:'Hold your limit.'}
 const row={finishedAt:1,config:{itemId:'negotiation-concessions',title:'Trade concessions'},transcript:[{speaker:'coach',text:'Ready?'},{speaker:'user',text:'I agree'},{speaker:'coach',text:'Drop the price?'},{speaker:'user',text:'I agree'}],score:{skills:[{name:'Clarity',value:9}],behaviours:[b]}}
 assert.equal(retryMoment(row).prompt,'Drop the price?')
 const prior={...row,id:'first',finishedAt:0};assert.equal(transferFor([row]),undefined);const target=transferFor([prior,row])
 assert.equal(target.id,'business-disagree')
 assert.match(transferCue(target.id,target.key),/limit/)
 const pass={...row,finishedAt:2,config:{...row.config,itemId:target.id},score:{...row.score,behaviours:[{...b,status:'achieved'}]}}
 assert.equal(transferFor([prior,row,pass]),undefined)
 assert.ok(transferFor([prior,row,{...pass,config:row.config}]))
 row.score.behaviours=[]
 row.score.goals=[{label:'Price',status:'developing',quote:'I agree',note:'Name the condition.'}]
 assert.match(retryMoment(row).practice,/Name the condition/)
})

test('presentation sections, single retries, config bounds and legacy DOC pieces',async()=>{
 const {sectionsFor,onePart,planOf,setupPlan,wordStory}=await load('../src/studio/presentation.ts')
 const sections=sectionsFor('Opening\n\nEvidence\n\nClose')
 assert.deepEqual(sections,['Opening','Evidence','Close'])
 assert.equal(sectionsFor('Example\n\n'.repeat(20)).length,8)
 const p={v:1,sections,minutes:15,topic:'Pitch',material:true,style:'Realistic'}
 assert.deepEqual(planOf(setupPlan(p,'advanced')),p)
 assert.deepEqual(onePart(p,1).sections,['Evidence'])
 assert.equal(onePart(p,1).style,'Guided')
 const long=Array.from({length:10},(_,i)=>'Page '+(i+1)+' '+('supporting evidence '.repeat(240))+'end'+i).join('\n\n')
 const full=sectionsFor(long)
 assert.ok(full.length<=8)
 assert.equal(full.join(' ').replace(/\s+/g,' '),long.replace(/\s+/g,' '))
 const {sourceSections,fromSection}=await load('../src/studio/presentation.ts')
 for(const style of ['Guided','Realistic','Rehearsal']){
   const saved=planOf(setupPlan({...p,sections:full,style},'beginner'))
   assert.deepEqual(saved.sections,full)
   assert.deepEqual(sourceSections(onePart(fromSection(saved,2),1)),full)
 }
 const word=Buffer.alloc(1024),table=Buffer.alloc(64)
 word.writeUInt16LE(0xa5ec);word.writeUInt32LE(10,76)
 table[0]=2;table.writeUInt32LE(28,1);table.writeUInt32LE(5,9);table.writeUInt32LE(10,13)
 table.writeUInt32LE(0x40000000+1200,19);table.writeUInt32LE(700,27)
 word.write('Hello',600);word.write(' café',700,'utf16le')
 assert.equal(wordStory(word,table),'Hello café')
})

test('Experiment preserves six challenges, distinct tones, replay context and progressive outcomes',async()=>{
 const {rounds,variations,remixPrompt,restoreRound}=await load('../src/studio/experiment.ts')
 const {goalsFor}=await load('../supabase/functions/flowt-api/goals.ts')
 assert.equal(new Set(rounds.map(r=>r[1])).size,6)
 assert.equal(variations.length,6)
 for(const [i,[name,style]] of rounds.entries()){
   const message='A revised plan.\nLaunch on Monday.'
   const prompt=remixPrompt(message,'a CEO',i)
   assert.ok(prompt.includes(style))
   assert.deepEqual(restoreRound('Remix · '+name,prompt),{index:i,message,audience:'a CEO'})
 }
 for(const [id,items] of [['remix',rounds],['solo',variations]]){
   for(const [name] of items){
     const rows=['beginner','intermediate','advanced'].map(level=>goalsFor(id,level,undefined,name))
     assert.ok(rows.every(r=>r.length===3))
     assert.equal(new Set(rows.map(r=>r[2])).size,3)
   }
 }
})

test('Android groups every public-speaking, story and clarity drill without changing drill identity',()=>{
  const grouped=['publicspeaking','control','expression']
  const expected=drills.filter(drill=>grouped.includes(drill.category)&&drill.id!=='benchmark-speaking')
  const actual=drills.filter(drill=>practiceSectionId(drill.category,true)==='control'&&drill.id!=='benchmark-speaking')
  assert.equal(actual.length,21)
  assert.deepEqual(actual,expected)
  assert.equal(practiceSections(true).find(section=>section.id==='control').name,'Structure & story')
  assert(!practiceSections(true).some(section=>section.id==='publicspeaking'))
  assert(practiceSections(false).some(section=>section.name==='Public speaking'))
  assert.equal(practiceSectionId('publicspeaking',false),'publicspeaking')
  assert.equal(practiceSectionId('negotiation',true),'negotiation')
  const business=drills.filter(drill=>practiceSectionId(drill.category,true)==='business')
  assert.deepEqual(business,drills.filter(drill=>['business','workwords'].includes(drill.category)))
  assert(!practiceSections(true).some(section=>section.id==='workwords'))
})
