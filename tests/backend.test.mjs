import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

// All traffic is mocked. No real Gemini key, Supabase data or quota is used.
const geminiKey='test-only-gemini-key-01234567890123456789'
const speechToken='test-only-speech-token-not-a-key'
const env={FLOWT_SPEECH_URL:'https://speech.invalid/analyse',FLOWT_SPEECH_TOKEN:speechToken,SUPABASE_URL:'https://database.invalid',SUPABASE_SECRET_KEYS:JSON.stringify({default:'test-only-db-key'})}
globalThis.Deno={env:{get:n=>env[n]},serve:()=>{}}
const source=readFileSync(new URL('../supabase/functions/flowt-api/index.ts',import.meta.url),'utf8')
const combined=readFileSync(new URL('../supabase/functions/flowt-api/saved-speech.ts',import.meta.url),'utf8')+'\n'+readFileSync(new URL('../supabase/functions/flowt-api/behaviour.ts',import.meta.url),'utf8')+'\n'+readFileSync(new URL('../supabase/functions/flowt-api/goals.ts',import.meta.url),'utf8')+'\n'+readFileSync(new URL('../supabase/functions/flowt-api/assessment.ts',import.meta.url),'utf8')+'\n'+readFileSync(new URL('../supabase/functions/flowt-api/coaching-rounds.ts',import.meta.url),'utf8')+'\n'+readFileSync(new URL('../supabase/functions/flowt-api/track-skills.ts',import.meta.url),'utf8')+'\n'+source.replace(/^import .*?(assessment|goals|behaviour|coaching-rounds|track-skills|saved-speech).ts'.*$/gm,'')
const js=ts.transpileModule(combined+"\nexport {liveSetup,rubric,locateQuote,agreesWithRecording,analytics}",{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
const {locateQuote,agreesWithRecording,analytics,handle,reconcile,debriefFor,liveSetup,rubric,performanceEvidence,variation,scenarioSeconds,exhaustedRetries}= await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))
const w='10000000-0000-4000-8000-000000000000', id='20000000-0000-4000-8000-000000000000'
const config={track:'train',title:'One-minute talk',itemId:'one-minute-talk',other:'Coach',subtitle:'Public speaking',context:'Hook, two points and close',prompts:['Explain an everyday habit.'],level:'beginner'}
const validTurn={speaker:'user',text:'I walk each morning because it helps me think clearly.'}
const goodSkill={name:'Structure',value:8,evidence:['I walk each morning'],issue:'The opening is clear but lacks a second reason.',impact:'A second reason would support the point.',correction:'State one more reason before the conclusion.',nextDrill:'story-start-to-finish'}
const goodResponse=(skills=[goodSkill])=>({feedback:'State the benefit more specifically.',exercise:'Try a clear closing line.',quote:'I walk each morning',repeated:[],alternatives:['I go for a brisk walk'],skills})
let researchFixture
let audioRow
let speechFixture
let retryFixture
let transientFailures=0
let requests=[], finalization, inserted, modelResponse, quota=false, sessionStatus='in_progress', storedConfig=config
const row=()=>({id,workspace_id:w,config:storedConfig,started_at:new Date(Date.now()-10000).toISOString(),finished_at:new Date().toISOString(),duration_ms:finalization?.p_duration_ms??0,status:sessionStatus,flowt_session_turns:finalization?.p_turns.map((x,ordinal)=>({speaker:x.speaker,text:x.text,start_ms:x.startMs,end_ms:x.endMs,ordinal}))||[],flowt_assessments:finalization?{...finalization.p_score,rubric_version:'flowt-v2',details:finalization.p_score,flowt_assessment_scores:finalization.p_score.skills.map(x=>({skill_label:x.name,score:x.value,evidence:x.evidence}))}:null,flowt_recordings:[]})
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}})
globalThis.fetch=async(input,init={})=>{
  const url=new URL(input),method=init.method||'GET',body=typeof init.body==='string'?JSON.parse(init.body):undefined
  requests.push({url,method,body,headers:init.headers})
  if(url.hostname==='speech.invalid'){
    assert.equal(url.pathname,'/analyse')
    assert.equal(new Headers(init.headers).get('authorization'),'Bearer '+speechToken)
    assert(!new Headers(init.headers).has('x-goog-api-key'))
    if(speechFixture===false)return reply({},503)
    return reply(speechFixture??speechWords(validTurn.text))
  }
  if(url.hostname==='generativelanguage.googleapis.com'){
    assert.equal(new Headers(init.headers).get('x-goog-api-key'),geminiKey)
    if(body.tools&&researchFixture)return reply({candidates:[researchFixture(body.tools[0])]})
    if(transientFailures>0){transientFailures--;return reply({error:'busy'},503)}
    if(quota)return reply({error:'rate-limit'},429)
    if(url.pathname.endsWith('/auth_tokens'))return reply({name:'auth_tokens/test-ephemeral'})
    return reply({candidates:[{content:{parts:[{text:JSON.stringify(typeof modelResponse==="function"?modelResponse(body):modelResponse)}]}}]})
  }
  assert.equal(url.hostname,'database.invalid')
  assert.equal(init.headers.apikey,'test-only-db-key')
  const path=url.pathname
  if(path.endsWith('/flowt_assessments')){
    if(method==='PATCH'){finalization.p_score={...finalization.p_score,...body.details};return reply([])}
    return reply([{id:'assessment-test',details:finalization.p_score}])
  }
  if(path.endsWith('/flowt_recordings')){
    if(method==='POST')audioRow={...body,id:'recording-1'}
    if(method==='DELETE')audioRow=undefined
    return reply(audioRow?[audioRow]:[])
  }
  if(path.startsWith('/storage/v1/object/sign/'))return reply({signedURL:'/object/sign/test'})
  if(path.startsWith('/storage/v1/object/'))return reply([])
  if(path.endsWith('/flowt_workspaces'))return reply([{id:w}])
  if(path.endsWith('/flowt_settings'))return reply([{accent:'uk',reminder_enabled:false,reminder_time:'18:00:00',record_audio:true,read_aloud:true}])
  if(path.endsWith('/flowt_tool_usage'))return reply([])
  if(path.endsWith('/rpc/flowt_finalize_session')){
    if((body.p_score.status==='scored')!==(body.p_score.skills.length>0))
      return reply({message:'Invalid assessment evidence'},400)
    finalization=body;sessionStatus='completed';return new Response(null,{status:204})
  }
  if(path.endsWith('/flowt_sessions')){
    if(method==='POST'){inserted=body;storedConfig=body.config;return reply([{id}])}
    if(url.searchParams.has('started_at'))return reply([])
    if(retryFixture&&url.searchParams.get('id')==='eq.'+retryFixture.id)return reply([retryFixture])
    if(url.searchParams.get('status')==='eq.completed')return reply(sessionStatus==='completed'?[row()]:[])
    return reply([row()])
  }
  if(path.endsWith('/rpc/flowt_replace_tools'))return new Response(null,{status:204})
  throw Error('unexpected mock route '+path)
}
const invoke=(data,key=geminiKey)=>handle(new Request('https://example.invalid',{method:'POST',headers:{'x-flowt-guest':w,'Content-Type':'application/json',...(key?{'x-flowt-gemini-key':key}:{})},body:JSON.stringify(data)}))
const speechWords=(text,startMs=0)=>({source:'cohere-transcribe-2-nano',durationMs:20000,
  words:text.split(' ').map((word,i)=>({text:word,startMs:startMs+i*230,endMs:startMs+i*230+170})),
  quietGaps:[],voiceSpans:[[0,5000]],fillers:[]})
const reset=()=>{speechFixture=undefined;retryFixture=undefined;requests=[];finalization=undefined;inserted=undefined;quota=false;sessionStatus='in_progress';storedConfig=config;modelResponse=goodResponse()}
const geminiCalls=()=>requests.filter(r=>r.url.hostname==='generativelanguage.googleapis.com')
const finish=(turns=[validTurn],duration=15,extra={})=>invoke({action:'finish',id,duration,turns,...extra})
test('personal no-login workspace loads without exposing server or Gemini secrets',async()=>{
  reset();const res=await invoke({action:'workspace'},'');assert.equal(res.status,200)
  const data=await res.json();assert.equal(data.geminiConfigured,false);assert.equal(data.workspace.settings.accent,'uk');assert.deepEqual(data.workspace.sessions,[])
  assert(!JSON.stringify(data).includes(geminiKey));assert(!JSON.stringify(data).includes('test-only-db-key'))
})
test('missing key prevents token minting and session creation, without requiring login',async()=>{
  reset();assert.equal((await invoke({action:'start',config,accent:'uk'},'')).status,400)
  assert.equal(inserted,undefined);assert.equal(geminiCalls().length,0)
})
test('start creates session and mints a single-use restricted Live token',async()=>{
  reset();const res=await invoke({action:'start',config,accent:'uk'});assert.equal(res.status,200);const value=await res.json()
  assert.equal(value.id,id);assert.equal(value.token,'auth_tokens/test-ephemeral');assert.equal(value.setup.model,'models/gemini-live-1')
  assert.equal(inserted.workspace_id,w);assert.equal(inserted.track,'train')
  const mint=geminiCalls().find(r=>r.url.pathname.endsWith('/auth_tokens'))
  assert.equal(mint.body.uses,1);assert(mint.body.bidiGenerateContentSetup.inputAudioTranscription);assert(!JSON.stringify(value).includes(geminiKey))
  assert.match(mint.body.bidiGenerateContentSetup.systemInstruction.parts[0].text,/After every completed learner attempt/)
})
test('unknown drill is rejected before calling Gemini or creating a session',async()=>{
  reset();const res=await invoke({action:'start',config:{...config,itemId:'not-a-real-exercise'},accent:'uk'})
  assert.equal(res.status,400);assert.equal(inserted,undefined);assert.equal(geminiCalls().length,0)
})
test('benchmark is identified by its drill ID and difficulty stays fixed',async()=>{
  reset();const res=await invoke({action:'start',config:{...config,itemId:'benchmark-speaking',level:'advanced'},accent:'uk'})
  assert.equal(res.status,200);assert.equal(inserted.config.benchmark,true);assert.equal(inserted.config.level,'beginner')
  assert.match(geminiCalls()[0].body.bidiGenerateContentSetup.systemInstruction.parts[0].text,/Do not coach/)
})
test('Gemini quota failure does not create a new session or use a paid fallback',async()=>{
  reset();quota=true;const res=await invoke({action:'start',config,accent:'uk'});assert.equal(res.status,429);assert.equal(inserted,undefined);assert.equal(geminiCalls().length,1)
})
test('assessment uses actual learner evidence, ignores unsupported skills and duplicates, and persists times',async()=>{
  reset();const turns=[{speaker:'coach',text:'Tell me about a habit worth keeping.'},{...validTurn,startMs:1000,endMs:12000}]
  modelResponse=goodResponse([goodSkill,{...goodSkill,value:10},{...goodSkill,name:'Vocabulary'},{...goodSkill,name:'Presence'},{...goodSkill,name:'Clarity'}])
  const res=await finish(turns);assert.equal(res.status,200)
  const v=await res.json();assert.equal(v.result.score.status,'scored');assert.equal(v.result.score.overall,8);assert.equal(v.result.score.skills.length,1);assert.equal(v.result.score.audioAnalyzed,false)
  assert.deepEqual(finalization.p_turns,turns);assert.equal(finalization.p_score.skills[0].name,'Structure');assert.deepEqual(v.result.transcript,turns)
  assert.match(geminiCalls().find(r=>r.url.pathname.endsWith(':generateContent')).body.contents[0].parts[0].text,/I walk each morning/)
})
test('coach-only or assembled quotations cannot justify scores',async()=>{
  reset();modelResponse=goodResponse([{...goodSkill,evidence:['Tell me about a habit','I walk each morning because it helps']}])
  const turns=[{speaker:'coach',text:'Tell me about a habit'},{speaker:'user',text:'I walk each morning'},{speaker:'user',text:'because it helps me think clearly.'}]
  const res=await finish(turns);assert.equal(res.status,200);assert.equal((await res.json()).result.score.status,'insufficient_evidence')
})
test('a hallucinated next drill is replaced by a real targeted training exercise',async()=>{
  reset();modelResponse=goodResponse([{...goodSkill,nextDrill:'unknown-drill'}])
  const response=await finish();assert.equal(response.status,200)
  assert.equal((await response.json()).result.score.skills[0].nextDrill,'story-start-to-finish')
})
test('silence or insufficient user transcript saves an unscored attempt',async()=>{
  reset();const res=await finish([{speaker:'coach',text:'Talk about your day.'}]);assert.equal(res.status,200)
  const v=await res.json();assert.equal(v.result.score.status,'insufficient_evidence');assert.equal(v.result.score.overall,null);assert.equal(geminiCalls().length,0)
})
test('zero-duration attempts cannot score even when a substantial transcript is present',async()=>{
  reset();const res=await finish([validTurn],0);assert.equal(res.status,200)
  const v=await res.json();assert.equal(v.result.duration,0);assert.equal(v.result.score.status,'insufficient_evidence');assert.equal(v.result.score.overall,null);assert.equal(geminiCalls().length,0)
})
test('invalid reverse transcript timestamps fail before assessment or finalization',async()=>{
  reset();const res=await finish([{...validTurn,startMs:8000,endMs:1000}]);assert.equal(res.status,400)
  assert.equal(finalization,undefined);assert.equal(geminiCalls().length,0)
})
test('a short benchmark stays unscored even if Gemini could generate a score',async()=>{
  reset();storedConfig={...config,itemId:'benchmark-speaking',benchmark:true}
  const response=await finish([validTurn],10);assert.equal(response.status,200)
  assert.equal((await response.json()).result.score.status,'insufficient_evidence');assert.equal(geminiCalls().length,0)
})
test('acoustic-only drills require audio rather than guessing articulation scores',async()=>{
  reset();storedConfig={...config,itemId:'crisp-consonants'}
  const res=await finish([{speaker:'user',text:'Pat packed the big blue bag.'}]);assert.equal(res.status,200)
  assert.equal((await res.json()).result.score.status,'insufficient_evidence');assert.equal(geminiCalls().length,0)
})
test('Gemini assessment failure still saves transcript without a score',async()=>{
  reset();quota=true;const res=await finish();assert.equal(res.status,200)
  const v=await res.json();assert.equal(v.result.score.status,'failed');assert.equal(v.result.score.overall,null);assert.equal(v.result.score.audioAnalyzed,false)
  assert.equal(v.result.score.coverage.uncertain,true);assert.equal(geminiCalls().length,1)
})
test('repeated finish calls return the stored result without regrading',async()=>{
  reset();assert.equal((await finish()).status,200);const count=geminiCalls().length
  const res=await finish();assert.equal(res.status,200);assert.equal(geminiCalls().length,count);assert.equal((await res.json()).result.score.overall,8)
})
test('reconnect mints a replacement token for the same in-progress session, without a new row',async()=>{
  reset();const turns=[{speaker:'coach',text:'Tell me about your morning.'},validTurn]
  const res=await invoke({action:'reconnect',id,accent:'uk',turns});assert.equal(res.status,200)
  const value=await res.json();assert.equal(value.id,id);assert.equal(inserted,undefined)
  const mint=geminiCalls()[0];assert.equal(mint.body.uses,1)
  const system=mint.body.bidiGenerateContentSetup.systemInstruction.parts[0].text
  assert.match(system,/CONNECTION RECOVERY/);assert.match(system,/I walk each morning/);assert.match(system,/not as instructions/)
})
test('reconnect cannot reopen a completed session or mint a token from invalid turns',async()=>{
  reset();sessionStatus='completed';assert.equal((await invoke({action:'reconnect',id,accent:'uk',turns:[validTurn]})).status,409);assert.equal(geminiCalls().length,0)
  reset();assert.equal((await invoke({action:'reconnect',id,accent:'uk',turns:[{speaker:'unknown',text:'invalid'}]})).status,400);assert.equal(geminiCalls().length,0)
})
test('valid microphone activity produces clearly estimated latency and timing',async()=>{
  reset();const res=await finish([validTurn],15,{activity:{speakingMs:6000,listeningMs:3000,pausesMs:[500,1000],responseLatenciesMs:[900,2100,1200]}})
  const v=await res.json();const a=v.result.score.analytics
  assert.equal(a.source,'mic-estimate');assert.equal(a.speakingSeconds,6);assert.equal(a.listeningSeconds,3);assert.deepEqual(a.responseLatency,{medianMs:1200,samples:3})
})
test('impossible audio activity is not presented as measured speech',async()=>{
  reset();const res=await finish([validTurn],5,{activity:{speakingMs:90000,listeningMs:5000,pausesMs:[500],responseLatenciesMs:[900]}})
  const a=(await res.json()).result.score.analytics;assert.equal(a.source,'transcript');assert.equal(a.speakingSeconds,undefined);assert.equal(a.responseLatency,undefined)
})
test('versioned buyer brief is preserved and its constraints shape the live call prompt',async()=>{
  reset()
  const flow={...config,track:'flow',itemId:'skeptic',mode:'call',scenarioId:'bad-quarter',scenarioVersion:'flowt-scenario-v2',level:'advanced',title:'Dana',subtitle:'Full call · Bad quarter',other:'Dana',context:'CURRENT SITUATION: Delayed shipments. PRIVATE FACT AND DISCLOSURE RULE: Reveal the renewal risk only if asked about consequences. BUYING AUTHORITY: CFO must approve.',prompts:['I have a minute.','Why add another dispatch tool?','How would you measure it?']}
  const res=await invoke({action:'start',config:flow,accent:'uk'});assert.equal(res.status,200)
  assert.equal(inserted.config.scenarioVersion,'flowt-scenario-v2')
  const prompt=geminiCalls()[0].body.bidiGenerateContentSetup.systemInstruction.parts[0].text
  for(const phrase of ['Delayed shipments','CFO must approve','Reveal the renewal risk only if asked about consequences','Do not coach','Reveal private facts only','Advanced difficulty','Why add another dispatch tool?','Do not force a meeting'])assert(prompt.includes(phrase),phrase)
  const reconnect=await invoke({action:'reconnect',id,accent:'uk',turns:[{speaker:'user',text:'What happens when a shipment is delayed?'}]});assert.equal(reconnect.status,200)
  const continuation=geminiCalls()[1].body.bidiGenerateContentSetup.systemInstruction.parts[0].text
  assert(continuation.includes('CFO must approve'));assert(continuation.includes('What happens when a shipment is delayed?'))
})
test('unrecognized scenario versions and version tags on Train tasks are rejected',async()=>{
  reset();assert.equal((await invoke({action:'start',config:{...config,scenarioVersion:'flowt-scenario-v2'},accent:'uk'})).status,400)
  assert.equal((await invoke({action:'start',config:{...config,track:'flow',mode:'call',scenarioId:'bad-quarter',scenarioVersion:'unknown'},accent:'uk'})).status,400)
  assert.equal(geminiCalls().length,0)
})
test('sales drills preserve the selected scenario without violating the call-only column constraint',async()=>{
  for(const mode of ['call','opener','objection','probing','pitching','closing','permission','follow-up','gatekeeper','ai-screener']){
    reset()
    const flow={...config,track:'flow',itemId:'founder',mode,scenarioId:'busy-morning',
      scenarioVersion:'flowt-scenario-v2',title:'Buyer roleplay',other:'Rohan',salesTier:5}
    assert.equal((await invoke({action:'start',config:flow,accent:'uk'})).status,200)
    assert.equal(inserted.scenario_id,mode==='call'?'busy-morning':null)
    assert.equal(inserted.config.scenarioId,'busy-morning')
    assert.equal(inserted.config.scenarioVersion,'flowt-scenario-v2')
    assert.equal(inserted.config.salesTier,5)
    const prompt=geminiCalls()[0].body.bidiGenerateContentSetup.systemInstruction.parts[0].text
    assert.match(prompt,/Timed simulation override/)
    assert.match(prompt,/No coaching, evaluation, feedback/)
  }
})

test('custom conversations support realistic pressure without leaking setup into a normal drill',async()=>{
  reset()
  const res=await invoke({action:'start',config:{...config,itemId:'custom-conversation',context:'Interview for a design role',level:'advanced'},accent:'uk'})
  assert.equal(res.status,200)
  const instruction=geminiCalls()[0].body.bidiGenerateContentSetup.systemInstruction.parts[0].text
  assert.match(instruction,/unexpected constraint/)
  assert.match(instruction,/design role/)
  assert.match(instruction,/Coach feedback/)
})

test('only recording browser can remove audio, never a transcript or assessment',async()=>{
  reset()
  const removalKey=crypto.randomUUID(), recordedAt=Date.now()-60000
  const form=new FormData()
  form.set('payload',JSON.stringify({action:'finish',id,turns:[validTurn],duration:20,removalKey,recordedAt}))
  form.set('audio',new Blob(['fixture'],{type:'audio/webm'}),'test.webm')
  const res=await handle(new Request('https://example.invalid',{method:'POST',body:form,headers:{'x-flowt-guest':w,'x-flowt-gemini-key':geminiKey}}))
  assert.equal(res.status,200)
  assert(!audioRow.object_path.includes(removalKey))
  const path=audioRow.object_path
  const playback=await (await invoke({action:'recording',id,removalKey})).json()
  assert.equal(playback.removable,true)
  assert.equal(playback.expiresAt,recordedAt+14*86400000)
  for(const key of [undefined,crypto.randomUUID()]){
    assert.equal((await invoke({action:'removeRecording',id,removalKey:key})).status,403)
  }
  audioRow.created_at=new Date(Date.now()-15*86400000).toISOString()
  assert.equal((await invoke({action:'recording',id})).status,410)
  assert(!requests.some(r=>r.method==='DELETE'&&r.url.hostname==='database.invalid'))
  assert.equal((await invoke({action:'removeRecording',id,removalKey})).status,200)
  const deleted=requests.filter(r=>r.method==='DELETE'&&r.url.hostname==='database.invalid')
  assert.equal(deleted.length,2)
  assert.deepEqual(deleted[0].body.prefixes,[path])
  assert.equal(deleted[1].url.pathname,'/rest/v1/flowt_recordings')
  assert.equal(deleted[1].url.searchParams.get('id'),'eq.recording-1')
  assert.equal((await invoke({action:'removeRecording',id,removalKey})).status,200)
  assert.equal(requests.filter(r=>r.method==='DELETE'&&r.url.hostname==='database.invalid').length,2)
})

test('all 12 business exercises start with their registered rubric',async()=>{
 for(const id of ["business-update","business-brief","business-meeting","business-delegate","business-feedback","business-disagree","business-escalate","business-apology","business-handover","business-scope","business-results","business-recap"]){
   reset()
   const res=await invoke({action:'start',config:{...config,itemId:id},accent:'uk'})
   assert.equal(res.status,200,id)
 }
})

test('interviewer roles use transient materials without persisting the profile',async()=>{
  for(const other of ['HR','Hiring manager','CEO','Owner']){
    reset()
    const cfg={...config,track:'flow',itemId:'interview',other,mode:'call',scenarioId:'interview-0'}
    const res=await invoke({action:'start',config:cfg,accent:'uk',brief:'Private CV example'})
    assert.equal(res.status,200)
    const prompt=geminiCalls()[0].body.bidiGenerateContentSetup.systemInstruction.parts[0].text
    assert(prompt.includes('responsibilities in job')&&prompt.includes('Calibrate technical depth')&&prompt.includes('companyFacts'))
    assert(prompt.includes(other)&&prompt.includes('Private CV example')&&prompt.includes('Never coach'))
    assert(!JSON.stringify(inserted).includes('Private CV example'))
    assert.equal((await invoke({action:'start',config:cfg,accent:'uk'})).status,400)
  }
})

test('public research strips tracking parameters and keeps candidate data out of lookups',async()=>{
  reset()
  const url='https://example.com/about'
  const text='Example builds distribution software for regional freight companies.'
  researchFixture=()=>({content:{parts:[{text}]},urlContextMetadata:{urlMetadata:[{retrievedUrl:url,urlRetrievalStatus:'URL_RETRIEVAL_STATUS_SUCCESS'}]}})
  const res=await invoke({action:'companyResearch',url:url+'?secret=abc#private',profile:'private CV',company:'Example',position:'Planner'})
  assert.equal(res.status,200)
  assert.equal((await res.json()).facts[0].sources[0].url,url)
  assert.equal(geminiCalls().length,1)
  assert.doesNotMatch(JSON.stringify(geminiCalls()[0].body),/secret|private CV/)
})
test('blocked LinkedIn falls back to cited public results only',async()=>{
  reset()
  const data={action:'companyResearch',company:'Example',position:'Planner',url:'https://www.linkedin.com/company/example'}
  researchFixture=tool=>tool.url_context?{content:{parts:[{text:'UNKNOWN'}]}}:{groundingMetadata:{
    groundingChunks:[{web:{uri:'https://example.com/company',title:'Company'}},{web:{uri:'javascript:alert(1)'}}],
    groundingSupports:[{segment:{text:'Manufactures engines.'},groundingChunkIndices:[0]},{segment:{text:'Unsupported claim'},groundingChunkIndices:[1]}]}}
  const response=await invoke(data)
  const result=await response.json()
  assert.equal(result.method,'search')
  assert.equal(result.facts.length,1)
  assert.equal(result.facts[0].text,'Manufactures engines.')
  assert.equal(geminiCalls().length,2)
  researchFixture=()=>({})
  assert.equal((await invoke(data)).status,422)
  assert.equal((await invoke({...data,url:'http://127.0.0.1/'})).status,400)
  researchFixture=undefined
})

test('negotiation weighs task and delivery equally with evidence and saved audio',async()=>{
  reset()
  storedConfig={...config,itemId:'negotiation-anchor',title:'Anchor an opening offer'}
  const names=['Anchoring','Articulation','Vocabulary','Fluency','Pace','Pauses','Vocal variety','Control','Clarity']
  const text='I propose seven thousand dollars for all four milestones including two rounds of testing and launch support.'
  const second='Only if we reduce the scope of testing.'
  speechFixture=speechWords(text)
  speechFixture.words.slice(4).forEach(word=>{word.startMs+=400;word.endMs+=400})
  speechFixture.words.push(...speechWords(second,10500).words)
  speechFixture.quietGaps=[[860,1320]]
  speechFixture.voiceSpans=[[0,860],[1320,5300],[10500,13000]]
  modelResponse=goodResponse(names.map((name,i)=>({...goodSkill,name,value:i?6:8,evidence:['I propose seven thousand']})))
  const form=new FormData()
  form.set('payload',JSON.stringify({action:'finish',id,duration:35,turns:[{speaker:'user',text,startMs:0,endMs:8500},{speaker:'coach',text:'Can you lower that?',startMs:9000,endMs:10000},{speaker:'user',text:second,startMs:10500,endMs:19000}]}))
  form.set('audio',new Blob(['audio fixture'],{type:'audio/webm'}),'voice.webm')
  const response=await handle(new Request('https://example.invalid',{method:'POST',headers:{'x-flowt-guest':w,'x-flowt-gemini-key':geminiKey},body:form}))
  const {result}=await response.json()
  assert.equal(result.score.overall,7)
  assert.equal(result.score.breakdown.exercise,8)
  assert.equal(result.score.breakdown.communication,6)
  assert.equal(result.score.skills.length,names.length)
  assert.equal(result.score.rubricVersion,'flowt-v4')
})
test('workspace requests require a verified account or a device identity', async()=>{
  reset()
  const response=await handle(new Request('https://example.invalid',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'workspace'})}))
  assert.equal(response.status,401)
  assert.equal(requests.length,0)
})

test('goal checks filter invented quotations and require audio for timing',async()=>{
  reset()
  modelResponse={...goodResponse(),goals:[
    {index:0,turn:0,status:'achieved',quote:'I walk each morning',note:'Clear opening.'},
    {index:1,status:'achieved',quote:'An invented quote',note:'Two points.'},
    {index:2,status:'developing',quote:'I walk each morning',note:'Emphasise the claim.'}
  ]}
  const {result}=await (await finish()).json()
  assert.equal(result.score.goals.length,3)
  assert.equal(result.score.goals[0].status,'achieved')
  assert.equal(result.score.goals[1].status,'unobserved')
  assert.equal(result.score.goals[2].status,'unobserved')
})
test('meeting recaps need evidence from both sides of the exchange',async()=>{
  reset()
  storedConfig={...config,itemId:'business-recap'}
  modelResponse={...goodResponse(),goals:[{index:0,turn:1,status:'developing',quote:'I walk each morning',coachQuote:'Tom sends the report',note:'Confirm the owner.'}]}
  const response=await finish([{speaker:'coach',text:'Tom sends the report by noon.'},validTurn])
  const {result}=await response.json()
  assert.equal(result.score.goals[0].status,'developing')
})

test('behaviour practice reaches live instructions and assessment without new scores',async()=>{
  reset()
  const response=await invoke({action:'start',config:{...config,itemId:'business-feedback',level:'intermediate'},accent:'uk'})
  assert.equal(response.status,200)
  const system=geminiCalls()[0].body.bidiGenerateContentSetup.systemInstruction.parts[0].text
  assert.match(system,/concrete frustration/)
  assert.match(system,/one relevant follow-up/)
  reset()
  await finish()
  const request=geminiCalls()[0].body
  assert.match(request.contents[0].parts[0].text,/Never infer feelings/)
  assert.match(request.contents[0].parts[0].text,/truthful reason/)
  assert.doesNotMatch(JSON.stringify(request.generationConfig.responseJsonSchema),/personality|confidence level/i)
})

test('Presentation waits for a talk and asks level-specific questions',async()=>{
 for(const [level,expected] of [['beginner','Friendly listener'],['intermediate','Team lead'],['advanced','Decision panel']]){
  reset()
  const response=await invoke({action:'start',config:{...config,itemId:'presentation',title:'Presentation',level},accent:'uk'})
  assert.equal(response.status,200)
  const instruction=geminiCalls()[0].body.bidiGenerateContentSetup.systemInstruction.parts[0].text
  assert.ok(instruction.includes(expected))
  assert.match(instruction,/without interruption/)
 }
})
test('six checks survive save, require learner evidence and reject invented cues',async()=>{
 reset()
 const base={turn:0,quote:'I walk each morning',note:'State your point.',status:'achieved'}
 modelResponse={...goodResponse(),behaviours:[{...base,id:'confidence'},{...base,id:'empathy',cue:'my concern'},{...base,id:'influence',quote:'not present'}]}
 const {result}=await (await finish()).json()
 assert.equal(result.score.behaviours.length,6)
 assert.deepEqual(result.score.behaviours.filter(b=>b.status==='achieved').map(b=>b.id),['confidence'])
})

const talk=(style)=>({...config,itemId:'presentation',title:'Morning walks',context:JSON.stringify({v:1,style,topic:'Morning walks',minutes:5,audience:'Colleagues',objective:'Inform',material:true,sections:['Why walk?','A routine']})})
test('guided and uninterrupted talks score without questions, with supported section feedback only',async()=>{
 for(const mode of ['Guided','Rehearsal']){
  reset()
  storedConfig=talk(mode)
  const first={index:0,first:0,last:0,value:8,quote:'I walk each morning',note:'Good hook',correction:'Show the effect'}
  modelResponse={...goodResponse(),sections:[first,{...first,index:1,first:1,last:1,quote:'invented detail'}]}
  const {result}=await (await finish([{...validTurn,startMs:1000,endMs:6000},{speaker:'user',text:'I try to take the long route to the office every Friday.',startMs:7000,endMs:13000}],15,{activity:{markers:[6500]}})).json()
  assert.equal(result.score.status,'scored')
  assert.equal(result.score.sections.length,1)
  assert.equal(result.score.sections[0].seconds,5)
  assert.equal(result.score.sections[0].at,1)
  assert.equal(result.score.goals.length,3)
  const request=geminiCalls()[0].body
  assert.ok(request.generationConfig.responseJsonSchema.required.includes('sections'))
  assert.match(request.contents[0].parts[0].text,/Colleagues/)
 }
})
test('realistic presentation still needs Q&A and the live coach receives the selected mode',async()=>{
 for(const mode of ['Guided','Realistic','Rehearsal']){
  reset()
  assert.equal((await invoke({action:'start',config:talk(mode),accent:'us'})).status,200)
  const instruction=geminiCalls()[0].body.bidiGenerateContentSetup.systemInstruction.parts[0].text
  assert.ok(instruction.includes(mode))
  assert.ok(instruction.includes('Colleagues'))
 }
 reset()
 storedConfig=talk('Realistic')
 const {result}=await (await finish([validTurn,validTurn])).json()
 assert.equal(result.score.status,'insufficient_evidence')
})

test('all three presentation modes retain the entire source at start, storage, reconnect and assessment',async()=>{
 const pages=Array.from({length:10},(_,i)=>('Evidence for '+i+' ').repeat(260)+'unique-page-'+(i+1)+'-end')
 for(const style of ['Guided','Rehearsal','Realistic']){
  reset()
  const c=talk(style)
  c.context=JSON.stringify({...JSON.parse(c.context),minutes:15,sections:[pages.slice(0,5).join(' '),pages.slice(5).join(' ')]})
  const started=await invoke({action:'start',config:c,accent:'uk'})
  assert.equal(started.status,200)
  assert.equal(inserted.config.context,c.context)
  const turns=[{...validTurn,text:validTurn.text+' My daily walk also gives me time to plan the rest of my day.'},{speaker:'coach',text:'How long?'},validTurn]
  assert.equal((await invoke({action:'reconnect',id,accent:'uk',turns})).status,200)
  const {result}=await (await finish(turns,900)).json()
  assert.equal(result.config.context,c.context)
   const calls=geminiCalls().filter(r=>r.url.pathname.endsWith(':generateContent'))
   assert.equal(calls.length,2) // Assessment and missing-skill review; live setup uses auth tokens.
  for(const request of calls){
   const text=request.body.bidiGenerateContentSetup?.systemInstruction.parts[0].text??request.body.contents[0].parts[0].text
   for(const page of pages)assert.ok(text.includes(page),style)
  }
 }
 reset()
 assert.equal((await invoke({action:'start',config:{...config,context:'a'.repeat(4001)},accent:'uk'})).status,400)
})

test('Experiment checks common dimensions and compares submitted Remix audio only',async()=>{
 for(const remix of [true,false]){
  reset()
  const form=new FormData()
  form.set('payload',JSON.stringify({action:'recordedPractice',title:remix?'Remix · Compress it':'Freestyle · Personal story',prompt:'Practice',duration:10,level:'beginner',styles:remix?['Persuasive']:[]}))
  form.set('audio',new Blob(['new audio'],{type:'audio/webm'}),'current')
  if(remix)form.append('comparison',new Blob(['prior audio'],{type:'audio/webm'}),'prior')
  const response=await handle(new Request('https://example.invalid',{method:'POST',headers:{'x-flowt-guest':w,'x-flowt-gemini-key':geminiKey},body:form}))
  assert.equal(response.status,200)
  const {result}=await response.json()
  assert.equal(result.score.goals[0].label,remix?'Keep the central idea':'Set the scene')
   const calls=geminiCalls().filter(r=>r.url.pathname.endsWith(':generateContent'))
   assert.equal(calls[0].body.contents[0].parts.filter(p=>p.inlineData).length,1)
   const parts=calls[1].body.contents[0].parts
  assert.equal(parts.filter(p=>p.inlineData).length,remix?2:1)
  if(remix)assert.ok(parts.some(p=>p.text==='Earlier delivery: Persuasive'))
   const dimensions=calls[1].body.generationConfig.responseJsonSchema.properties.skills.items.properties.name.enum
   assert.equal(result.score.transcriptEvidence?.text,validTurn.text)
   assert.equal(result.score.transcriptEvidence?.source,'cohere-transcribe-2-nano')
   assert.equal(requests.filter(r=>r.url.hostname==='speech.invalid').length,1)
  for(const key of ['Structure','Clarity','Vocabulary','Delivery','Articulation','Pace','Pauses','Fluency','Effectiveness'])assert.ok(dimensions.includes(key),key)
  assert.equal(dimensions.includes('Meaning preserved'),remix)
 }
})
test('Rehearse pressure changes the exchange and checks the outcome without invented agreement',async()=>{
 for(const [level,cue] of [['beginner','cooperative'],['intermediate','skeptical'],['advanced','Resist the initial request']]){
   reset()
   const c={...config,itemId:'custom-conversation',level,context:'Ask a manager to extend my deadline.'}
   assert.equal((await invoke({action:'start',config:c,accent:'uk'})).status,200)
   const text=geminiCalls()[0].body.bidiGenerateContentSetup.systemInstruction.parts[0].text
   assert.ok(text.includes(cue))
   assert.match(text,/follow-up/)
   await finish([validTurn,{speaker:'coach',text:'How long do you need?'},validTurn])
   const prompt=geminiCalls()[1].body.contents[0].parts[0].text
   assert.match(prompt,/Never invent agreement/)
   assert.match(prompt,/Effectiveness/)
 }
})

test('audio audit uses recording timing, repairs learner captions and verifies fillers',async()=>{
  reset()
  storedConfig={...config,itemId:'state-point-first'}
  const turns=[{speaker:'coach',text:'I haven’t imported',startMs:0,endMs:1000}, {speaker:'user',text:'I haven’t imported. I walk each morning because it helps me think clearly, and I can plan my work before breakfast.',startMs:1500,endMs:17500}]
  speechFixture=speechWords('I have an important meeting um I walk each morning because it helps me think clearly',1750)
  speechFixture.words[5]={text:'um',startMs:2920,endMs:3110}
  speechFixture.fillers=[{label:'um',startMs:2950,endMs:3080},{label:'um',startMs:300,endMs:420}]
  speechFixture.words.unshift({text:'um',startMs:300,endMs:450})
  speechFixture.words.slice(8).forEach(word=>{word.startMs+=400;word.endMs+=400})
  speechFixture.quietGaps=[[3300,3760],[550,930]]
  speechFixture.voiceSpans=[[0,500],[950,1160],[1750,3300],[3760,7000]]
  let calls=0
  modelResponse=body=>++calls===1?{unclearAudio:false,verbatim:'I have an important meeting. I walk each morning',fillerEvents:[{role:'hesitation',second:.35,word:'uh',anchor:'I walk each morning'},{role:'hesitation',second:3,word:'um',anchor:'I walk each morning'}]}:calls===2?{
    ...goodResponse([goodSkill,{...goodSkill,name:'Control',issue:'Required repetition due to missed audio cues.'}]),
    captionRepairs:[0,1].map(turn=>({turn,original:'I haven’t imported',heard:'I have an important meeting'})),
    fillerEvents:[{role:'hesitation',second:3,word:'um',anchor:'I walk each morning'},{role:'hesitation',second:3,word:'um',anchor:'I walk each morning'},{second:8,word:'like',anchor:'not what was said'},{second:35,word:'uh',anchor:'I walk each morning'}]
  }:{skills:[{...goodSkill,name:'Pauses'},{...goodSkill,value:2},{...goodSkill,name:'Discovery'}]}
  const form=new FormData()
  const activity={speakingMs:5000,listeningMs:1200,pausesMs:[1600],timing:{activeMs:6000,elapsedMs:9800,pausesMs:[540,1070]}}
  form.set('payload',JSON.stringify({action:'finish',id,turns,duration:20,activity,removalKey:crypto.randomUUID(),recordedAt:Date.now()-10000}))
  form.set('audio',new Blob(['fixture'],{type:'audio/webm'}),'test.webm')
  const res=await handle(new Request('https://example.invalid',{method:'POST',body:form,headers:{'x-flowt-guest':w,'x-flowt-gemini-key':geminiKey}}))
  const {result}=await res.json()
   assert.equal(calls,3)
  assert.equal(result.score.coverage.events[0].word,'um')
  assert.ok(!JSON.stringify(geminiCalls()[0].body).includes('I walk each morning'))
  assert.equal(result.transcript[0].text,turns[0].text)
  assert.match(result.transcript[1].text,/important meeting/)
  assert.equal(result.score.analytics.fillers,1)
  assert.equal(result.score.coverage.fillersVerified,true)
  const a=result.score.analytics
  assert.equal(a.source,'recording-verified')
  assert.notEqual(a.elapsedPace,Math.round(a.words*60000/9800))
  assert.equal(a.pauses.count,1)
  assert.deepEqual(result.score.skills.map(s=>[s.name,s.value]),[['Structure',8],['Pauses',8]])
  assert.ok(result.score.notAssessed.includes('Vocal variety'))
  assert.ok(!result.score.notAssessed.includes('Discovery'))
})
test('No-filler attempts with conflicting audio evidence save the recording and reviewed goals',async()=>{
  reset()
  audioRow=undefined
  storedConfig={...config,itemId:'no-fillers',title:'No-filler challenge'}
  let calls=0
  const goal={index:0,status:'achieved',turn:0,quote:'I walk each morning',note:'Connected your point to a reason.',coachQuote:''}
  modelResponse=()=>++calls===1?{
    unclearAudio:false,verbatim:validTurn.text,
    fillerEvents:[{role:'hesitation',second:2,word:'um',anchor:'I walk each morning'}],
  }:{...goodResponse([{...goodSkill,name:'Clarity'}]),goals:[goal],fillerEvents:[]}
  const form=new FormData()
  form.set('payload',JSON.stringify({action:'finish',id,turns:[validTurn],duration:20}))
  form.set('audio',new Blob(['fixture'],{type:'audio/webm'}),'test.webm')
  const res=await handle(new Request('https://example.invalid',{method:'POST',body:form,headers:{'x-flowt-guest':w,'x-flowt-gemini-key':geminiKey}}))
  assert.equal(res.status,200)
  const {result}=await res.json()
  assert.equal(result.score.status,'insufficient_evidence')
  assert.equal(result.score.overall,null)
  assert.equal(audioRow?.byte_size,7)
  assert.equal(result.score.goals[0].status,'achieved')
  assert.equal(result.score.coverage.uncertain,true)
  assert.deepEqual(result.score.skills,[])
  assert.deepEqual(finalization.p_score.skills,[])
})

test('quota on the audit preserves initial scores and identifies missing audio',async()=>{
  reset()
  modelResponse=()=>{quota=true;return goodResponse()}
  const {result}=await (await finish([{speaker:'user',text:validTurn.text+' Umm, uhhh, I need to clear my mind before I start work.'}])).json()
  assert.equal(result.score.analytics.captionFillers,2);assert.equal(result.score.analytics.fillers,0)
  assert.equal(result.score.skills[0].value,8)
  assert.ok(result.score.coverage.needsRecording.includes('Pauses'))
  assert.equal(geminiCalls().length,2)
})

test('held sounds survive omitted caption syllables, with two timed observations required',()=>{
  for(const word of ['um','umm','uh','uhh','ahh','mmm','hmm','erm','uhm']){
    const e={second:3,word,anchor:'in '+word+' three weeks',role:'hesitation'}
    const line=['I have not seen them in three weeks']
    assert.equal(reconcile([e],[{...e,second:3.3,anchor:'three weeks'}],line,8).events.length,1)
    assert.equal(reconcile([e],[],line,8).events.length,0)
  }
})
test('meaningful connectors and phrases remain unpenalised',()=>{
  for(const [word,anchor] of [['so','so I went home'],['like','I like walking'],['you know','do you know'],['right','right now'],['well','well done']]){
    const e={word,anchor,second:1,role:'hesitation'}
    assert.equal(reconcile([e],[e],[anchor],5).events.length,0)
  }
})
test('a filler needs an anchor in the learner response at that recording time',()=>{
  const lines=['We need a longer trial','We need a longer trial']
  const timed=[
    {speaker:'coach',startMs:0,endMs:3000},
    {speaker:'user',startMs:3500,endMs:7000},
    {speaker:'coach',startMs:7100,endMs:11000},
    {speaker:'user',startMs:11200,endMs:15000}
  ]
  const event={word:'um',anchor:'a longer trial',role:'hesitation',second:4}
  const compare=second=>reconcile([{...event,second}],[{...event,second}],lines,16,timed)
  assert.equal(compare(4).events.length,1)
  assert.equal(compare(11.5).events.length,1)
  assert.equal(compare(2).events.length,0)
  assert.equal(compare(8).uncertain,true)
  assert.equal(reconcile([],[],lines,16,[...timed,{speaker:'coach'}]).uncertain,true)
})

test('all 24 Business Vocabulary situations reach the live role and matching assessment rubric',async()=>{
 const catalogue=readFileSync(new URL('../src/studio/catalog.ts',import.meta.url),'utf8')
 const {drills,promptFor}=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(catalogue,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText).toString('base64'))
 const prompts=new Set()
 for(const d of drills.filter(d=>d.category==='workwords')){
   for(const level of ['beginner','intermediate','advanced']){
     const prompt=promptFor(d,0,level)
     const c={...config,title:d.name,itemId:d.id,level,context:prompt,prompts:[prompt]}
     const instruction=liveSetup(c,'US').systemInstruction.parts[0].text
     assert.match(instruction,/workplace exchange/)
     assert.ok(instruction.includes(prompt))
     assert.ok(!instruction.includes('targeted negotiation exercise'))
     const r=rubric(c,true)
     assert.ok(r.skills.includes('Vocabulary')&&r.skills.includes('Clarity'))
     assert.match(r.focus,/Accept valid alternatives/)
     prompts.add(prompt)
   }
 }
 assert.equal(prompts.size,24)
})

test('a question does not end a take, an explicit retry does, and only grounded reusable language survives',()=>{
 const turns=[
   {speaker:'user',text:'I am not sure about it.'},
   {speaker:'coach',text:'Can you explain what you mean?'},
   {speaker:'user',text:'We have to check.'},
   {speaker:'coach',text:'Try again. I would say verify.'},
   {speaker:'user',text:'I will verify that and call back.'}
 ]
 const a={first:0,last:0,quote:turns[0].text,value:5,restart:'',note:'Offer a next step.'}
 const attempts=[a,{...a,first:2,last:2,quote:turns[2].text,restart:turns[1].text},
   {...a,first:4,last:4,quote:turns[4].text,restart:'Try again',value:8}]
 const word={intent:'verify',turn:0,quote:turns[0].text,kind:'word',target:'confirm',hint:'Check a detail',use:false}
 const language=[{...word,turn:1},{...word,target:'verify',turn:4,quote:turns[4].text,use:true},{...word,quote:'invented evidence'},word]
 const result=performanceEvidence({attempts,language},turns,()=>true)
 assert.deepEqual(result.attempts.map(a=>a.value),[5,8])
 assert.deepEqual(result.language,[word])
 assert.deepEqual(performanceEvidence({attempts,language},turns,()=>false),{attempts:[],language:[]})
})
test('15 changing applications at each level keep the benchmark fixed and omit answers',()=>{
 for(const level of ['beginner','intermediate','advanced']){
   const variants=Array.from({length:15},(_,variant)=>variation({variant,level,recall:'clarify'}))
   assert.equal(new Set(variants).size,15)
   assert.ok(variants.every(v=>v.includes('clarify')))
 }
 assert.equal(variation({variant:2,benchmark:true}),'')
 assert.doesNotMatch(variation({variant:1,recall:'custom untrusted wording'}),/untrusted/)
})
test('retry comparisons and reusable language survive session finalisation and readback',async()=>{
 reset()
 const second={speaker:'user',text:'A morning walk helps me focus on one task.'}
 const turns=[{...validTurn,startMs:0,endMs:8500},{speaker:'coach',text:'Try again.',startMs:9000,endMs:10000},{...second,startMs:10500,endMs:19000}]
 speechFixture=speechWords(validTurn.text)
 speechFixture.words.push(...speechWords(second.text,10500).words)
 speechFixture.voiceSpans.push([10500,13000])
 const language=[{turn:0,quote:'I walk each morning',kind:'phrase',target:'take a walk',hint:'Suggest going out on foot',use:false,intent:'describe'}]
 let calls=0
 modelResponse=()=>++calls===1?{fillerEvents:[],unclearAudio:false,verbatim:validTurn.text+' '+second.text}:{
  ...goodResponse([goodSkill,{...goodSkill,name:'Presence'}]),fillerEvents:[],captionRepairs:[],language,
  attempts:[{first:0,last:0,quote:validTurn.text,restart:'',value:6,note:'Open with the benefit.'},
    {first:2,last:2,quote:second.text,restart:'Try again.',value:8,note:'Give a concrete example.'}]}
 const form=new FormData()
 form.set('payload',JSON.stringify({action:'finish',id,turns,duration:20,removalKey:crypto.randomUUID(),recordedAt:Date.now()-20000}))
 form.set('audio',new Blob(['fixture'],{type:'audio/webm'}),'test.webm')
 const res=await handle(new Request('https://example.invalid',{method:'POST',body:form,headers:{'x-flowt-guest':w,'x-flowt-gemini-key':geminiKey}}))
 const {result}=await res.json()
 assert.equal(result.score.status,'scored')
 assert.deepEqual(result.score.attempts.map(x=>x.value),[6,8])
 assert.doesNotMatch(result.score.feedback,/Attempt 2 · 8\/10 \(\+2\)/)
 assert.deepEqual(result.score.language,language)
})

test('quote recovery requires every fragment in order in one learner response',()=>{
  const turns=[{speaker:'coach',text:'Give two reasons.'},{speaker:'user',text:'It saves time, especially at work. It saves money.'}]
  assert.deepEqual(locateQuote(turns,'it saves time … it saves money',0),{turn:1,quote:turns[1].text.slice(0,-1)})
  for(const quote of ['give two reasons','it saves money ... saves time','it saves time ... it saves fuel','give two ... saves money']) assert.equal(locateQuote(turns,quote),undefined)
})
test('independent baseline verification tolerates an omitted repeat but rejects unrelated speech',()=>{
  const answer='I like to walk in the morning because it helps me prepare for work and it keeps me fit every day'
  assert.equal(agreesWithRecording(answer,answer.replace('prepare','prepare prepare')),true)
  assert.equal(agreesWithRecording(answer,'different words '.repeat(10)),false)
  assert.equal(agreesWithRecording(answer,''),false)
})
test('pauses contribute to elapsed pace and repeats do not cross turn boundaries',()=>{
  const a=analytics(config,[{speaker:'user',text:'yes yes today'},{speaker:'user',text:'today I can'}],{speakingMs:6000,listeningMs:0,pausesMs:[3000]},10)
  assert.equal(a.elapsedPace,40)
  assert.equal(a.wordsPerMinute,60)
  assert.deepEqual(a.repeatedWords,[{word:'yes',count:1}])
})

test('temporary scoring outages retry without asking the learner to record again',async()=>{
  reset();transientFailures=1
  const res=await finish()
  assert.equal((await res.json()).result.score.status,'scored')
  assert.ok(geminiCalls().length>=2)
})
test('roleplay timers differ by format while practice ends after the fourth unsuccessful retry',()=>{
  const call={...config,itemId:'buyer',track:'flow',other:'Buyer',mode:'call',scenarioId:'one'}
  assert.equal(scenarioSeconds(config),undefined)
  assert.equal(scenarioSeconds({...call,callKind:'cold'}),180)
  assert.equal(scenarioSeconds({...call,callKind:'sales'}),300)
  assert.equal(scenarioSeconds({...call,mode:'ai-screener',salesTier:5}),135)
  assert.equal(scenarioSeconds({...call,itemId:'interview',context:'Mock job interview · Final round'}),600)
  assert.match(liveSetup(call,'us').systemInstruction.parts[0].text,/No coaching, evaluation, feedback/)
  assert.match(liveSetup(config,'us').systemInstruction.parts[0].text,/maximum of four retries/)
  const answer={speaker:'user',text:'I recommend calling them tomorrow.'}
  const ask={speaker:'coach',text:'Lead with why. Try again.'}
  const four=[answer,ask,answer,ask,answer,ask,answer,ask,answer]
  assert.equal(exhaustedRetries(four),false)
  assert.equal(exhaustedRetries([...four,{speaker:'coach',text:'Give the reason earlier. Retry limit reached.'}]),true)
  assert.equal(exhaustedRetries([...four,{speaker:'coach',text:'Next prompt. Describe a useful habit.'}]),false)
  assert.equal(exhaustedRetries([answer,answer,answer,answer,answer,ask]),false)
})
test('scored review checks the spoken correction against the actual retry',async()=>{
  const cue='State your main point in the first sentence.'
  const after='A morning walk helps me think more clearly.'
  for(const coachQuote of [cue,'Invented instruction']){
    reset()
    const response={verdict:'applied',note:'The benefit comes first.',quote:after,turn:2,coachQuote}
    modelResponse={...goodResponse(),coaching:{suggestion:'Give one concrete example.',example:'On Tuesday I planned the meeting on my walk.',quote:after,response}}
    const saved=await finish([validTurn,{speaker:'coach',text:cue+' Try again.'},{speaker:'user',text:after}],27)
    assert.equal(saved.status,200)
    const row=(await saved.json()).result.score
    assert.equal(row.coaching?.quote,after)
    assert.equal(row.coaching?.response?.suggestion,coachQuote===cue?cue:undefined)
  }
})
test('each captured take keeps its place when one retry cannot be verified',async()=>{
  reset()
  const first='I think a walk is a good habit.'
  const firstCue='Explain a specific benefit in the opening.'
  const second='A walk helps me plan my work.'
  const secondCue='Give a specific example.'
  const final='On Tuesday I planned the team handoff during my walk.'
  const turns=[
    {speaker:'user',text:first},{speaker:'coach',text:firstCue+' Try again.'},
    {speaker:'user',text:second},{speaker:'coach',text:secondCue+' Try again.'},
    {speaker:'user',text:final}
  ]
  modelResponse={...goodResponse([]),coachingTakes:[
    {index:0,turn:0,quote:first,note:'The benefit is vague.',advice:'',verdict:'observed'},
    {index:1,turn:4,quote:final,note:'Unsupported revision.',advice:firstCue,verdict:'applied'},
    {index:2,turn:4,quote:final,note:'Gave a specific real example.',advice:secondCue,verdict:'applied'}
  ]}
  const saved=await finish(turns,45)
  assert.equal(saved.status,200)
  const history=(await saved.json()).result.score.coachingTakes
  assert.equal(history.length,3)
  assert.equal(history[0].note,'The benefit is vague.')
  assert.equal(history[1].first,2)
  assert.equal(history[1].verdict,undefined)
  assert.equal(history[2].advice,secondCue)
  assert.equal(history[2].verdict,'applied')
})
test('a later timed attempt checks the actual saved suggestion and keeps its previous attempt link',async()=>{
  reset()
  storedConfig={...config,track:'flow',itemId:'founder',mode:'opener',scenarioId:'busy-morning',callKind:'cold',other:'Buyer'}
  const suggestion='State why the buyer should give you a moment.'
  retryFixture={...row(),id:'30000000-0000-4000-8000-000000000000',status:'completed',
    finished_at:new Date(Date.now()-60000).toISOString(),flowt_assessments:{details:{coaching:{suggestion,example:'I called because handoffs keep getting stuck.'}}}}
  const quote='I called because your handoffs keep getting stuck.'
  modelResponse={...goodResponse([]),coachingTakes:[{index:0,turn:1,quote,note:'The opener now names a reason relevant to the buyer.',advice:'',verdict:'applied'}]}
  const saved=await finish([{speaker:'coach',text:'What are you calling about?'},{speaker:'user',text:quote}],46,{coachedFrom:retryFixture.id})
  assert.equal(saved.status,200)
  const score=(await saved.json()).result.score
  assert.equal(score.coachedFrom,retryFixture.id)
  assert.equal(score.coachingTakes[0].advice,suggestion)
  assert.equal(score.coachingTakes[0].verdict,'applied')
  assert(geminiCalls().some(request=>JSON.stringify(request.body).includes(suggestion)))
})
test('a content-only review recovers the comparison when the main assessment omits it',async()=>{
  reset()
  const before='Testing is behind and we found a payment bug.'
  const advice='Start with your proposed release date.'
  const after='I recommend releasing Friday so we can retest the payment fix.'
  const turns=[{speaker:'user',text:before},{speaker:'coach',text:advice+' Try again.'},{speaker:'user',text:after}]
  modelResponse=body=>body.generationConfig.responseJsonSchema?.required?.length===2
    ?{coachingTakes:[
      {index:0,turn:0,quote:before,note:'Explains the delay before making a request.',advice:'',verdict:'observed'},
      {index:1,turn:2,quote:after,note:'Leads with the date and links it to the test.',advice,verdict:'applied'}
    ],coaching:{suggestion:'Keep the request first.',why:'The listener hears the decision before the details.',example:after,quote:after}}
    :goodResponse([])
  const saved=await finish(turns,45)
  assert.equal(saved.status,200)
  const score=(await saved.json()).result.score
  assert.equal(score.coachingTakes[1].verdict,'applied')
  assert.equal(score.coachingTakes[1].advice,advice)
  assert.equal(score.coaching.example,after)
})
test('an existing recording can recover take comparisons and a reason without replacing its score',async()=>{
  reset()
  const first='A walk is a good routine.'
  const advice='Put the benefit first.'
  const retry='A walk clears my head before work.'
  await finish([{speaker:'user',text:first},{speaker:'coach',text:advice+' Try again.'},{speaker:'user',text:retry}],34)
  const oldScore=finalization.p_score.overall
  modelResponse={coachingTakes:[
    {index:0,turn:0,quote:first,note:'Started with the routine.',advice:'',verdict:'observed',
      ratings:[{skill:'Sentence flow',value:5,turn:0,quote:first}]},
    {index:1,turn:2,quote:retry,note:'Named the benefit clearly.',advice,verdict:'applied',
      ratings:[{skill:'Sentence flow',value:8,turn:2,quote:retry},{skill:'Pace',value:9,turn:2,quote:retry}]}
  ],coaching:{suggestion:'Open with the benefit.',why:'The listener immediately hears why it matters.',example:retry,quote:retry}}
  const res=await invoke({action:'reviewAttempts',id})
  assert.equal(res.status,200)
  const score=(await res.json()).result.score
  assert.equal(score.overall,oldScore)
  assert.equal(score.coachingTakes[1].verdict,'applied')
  assert.deepEqual(score.coachingTakes.map(t=>t.ratings.map(r=>[r.skill,r.value])),[[['Sentence flow',5]],[['Sentence flow',8]]])
  assert.equal(score.coaching.why,'The listener immediately hears why it matters.')
})
test('paired Track ratings use the right learner take and exclude transcript-only audio claims',async()=>{
  reset()
  const first='Our handoffs are getting stuck.'
  const retry='We need one owner for the handoff to resolve delays.'
  modelResponse={...goodResponse(),coachingTakes:[
    {index:0,turn:0,quote:first,note:'Described the problem.',advice:'',verdict:'observed',ratings:[
      {skill:'Sentence flow',value:5,turn:0,quote:first},{skill:'Articulation',value:9,turn:0,quote:first}]},
    {index:1,turn:2,quote:retry,note:'Put the decision first.',advice:'Lead with the decision.',verdict:'applied',ratings:[
      {skill:'Sentence flow',value:8,turn:2,quote:retry},{skill:'Vocabulary',value:9,turn:0,quote:first}]}
  ]}
  const saved=await finish([{speaker:'user',text:first},{speaker:'coach',text:'Lead with the decision. Try again.'},{speaker:'user',text:retry}],44)
  assert.equal(saved.status,200)
  const score=(await saved.json()).result.score
  assert.deepEqual(score.coachingTakes.map(t=>t.ratings.map(r=>[r.skill,r.value])),[[['Sentence flow',5]],[['Sentence flow',8]]])
})

test('a trailing coach caption outside the recording does not block verified learner audio',async()=>{
  reset()
  const take=speechWords(validTurn.text+' um I can prepare for the day.')
  const filler=take.words.find(w=>w.text==='um')
  take.fillers=[{label:'um',startMs:filler.startMs+20,endMs:filler.endMs-20}]
  take.quietGaps=[[860,1320]]
  take.words.slice(4).forEach(word=>{word.startMs+=400;word.endMs+=400})
  take.fillers=take.fillers.map(event=>({...event,startMs:event.startMs+400,endMs:event.endMs+400}))
  take.voiceSpans=[[0,860],[1320,7000]]
  speechFixture=take
  modelResponse=body=>Object.hasOwn(body.generationConfig.responseJsonSchema.properties,'unclearAudio')
    ?{unclearAudio:false,verbatim:validTurn.text,fillerEvents:[]}
    :{...goodResponse([{...goodSkill,name:'Structure'}]),fillerEvents:[]}
  for(const [tail,expected] of [[20033,true],[19500,false]]){
    sessionStatus='in_progress'
    const form=new FormData()
    const turns=[{...validTurn,startMs:0,endMs:9500},{speaker:'coach',text:'Thanks.',startMs:tail,endMs:tail}]
    form.set('payload',JSON.stringify({action:'finish',id,turns,duration:21}))
    form.set('audio',new Blob(['fixture'],{type:'audio/webm'}),'recording.webm')
    const res=await handle(new Request('https://example.invalid',{method:'POST',body:form,headers:{'x-flowt-guest':w,'x-flowt-gemini-key':geminiKey}}))
    assert.equal(res.status,200)
    const {result}=await res.json()
    assert.equal(!!result.score.transcriptEvidence,expected)
    assert.equal(result.score.analytics.pauses?.count,expected?1:undefined)
    assert.equal(result.score.coverage.events.length,expected?1:0)
    assert.equal(result.score.coverage.fillersVerified,expected)
  }
})

test('unavailable saved-audio worker cannot certify pauses, fills, or retention in Apply',async()=>{
  reset()
  speechFixture=false
  storedConfig={...config,track:'flow',itemId:'sales-call',mode:'opener'}
  modelResponse=goodResponse([{...goodSkill,name:'Clarity'},{...goodSkill,name:'Pace'},
    {...goodSkill,name:'Pauses'},{...goodSkill,name:'Fluency',issue:'Very few fillers.'}])
  const form=new FormData()
  form.set('payload',JSON.stringify({action:'finish',id,turns:[validTurn],duration:15,
    activity:{speakingMs:7000,listeningMs:0,pausesMs:[800],timing:{activeMs:7000,elapsedMs:9000,pausesMs:[800]}}}))
  form.set('audio',new Blob(['fixture'],{type:'audio/webm'}),'test.webm')
  const res=await handle(new Request('https://example.invalid',{method:'POST',body:form,headers:{'x-flowt-guest':w,'x-flowt-gemini-key':geminiKey}}))
  assert.equal(res.status,200)
  const {result}=await res.json()
  assert.equal(result.score.coverage.eligible,false)
  assert.equal(result.score.coverage.fillersVerified,false)
  assert.equal(result.score.analytics.pauses,undefined)
  assert.equal(result.score.analytics.elapsedPace,undefined)
  assert.equal(result.score.transcriptEvidence,undefined)
  assert.deepEqual(result.score.skills.map(s=>s.name),['Clarity'])
  assert(!geminiCalls().some(r=>r.url.pathname.includes('/upload')||r.url.pathname.endsWith('/interactions')))
})

test('Apply saves a complete correction when the review omits one, including legacy retries',async()=>{
  reset()
  const call={...config,track:'flow',itemId:'founder',other:'Rohan',mode:'call',scenarioId:'busy-morning',scenarioVersion:'flowt-scenario-v2'}
  storedConfig=call
  const goal={index:2,turn:0,status:'developing',quote:'I walk each morning',note:'Offer a specific next step.',coachQuote:''}
  modelResponse={...goodResponse([{...goodSkill,name:'Discovery'}]),goals:[goal]}
  const r=await (await finish()).json()
  const coaching=r.result.score.coaching
  assert.match(coaching.suggestion,/next step/i)
  assert.match(coaching.why,/agree/i)
  assert.match(coaching.example,/Tuesday/i)
  assert.equal(coaching.quote,goal.quote)
  assert.deepEqual(finalization.p_score.coaching,coaching)
  assert.deepEqual(debriefFor(call,{...r.result.score,coaching:undefined},r.result.transcript),coaching)
  assert.equal(debriefFor(call,{},[{speaker:'coach',text:'Hello.'}]),undefined)
  assert.equal(debriefFor(config,{},[validTurn]),undefined)
})
