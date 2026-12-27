import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

// Tests run locally with fake credentials, mock Google responses and a mock
// PostgREST gateway. Nothing is transmitted or seeded in the real project.
const key='test-only-device-key-01234567890123456789'
const env={FLOWT_DEVICE_KEY:key,GEMINI_API_KEY:'test-only-gemini-key',SUPABASE_URL:'https://database.invalid',SUPABASE_SECRET_KEYS:JSON.stringify({default:'test-only-db-key'})}
globalThis.Deno={env:{get:n=>env[n]},serve:()=>{}}
const source=readFileSync(new URL('../supabase/functions/flowt-api/index.ts',import.meta.url),'utf8')
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
const {handle}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))
const w='10000000-0000-4000-8000-000000000000', id='20000000-0000-4000-8000-000000000000'
const config={track:'train',title:'One-minute talk',itemId:'one-minute-talk',other:'Coach',subtitle:'Public speaking',context:'Hook, two points and close',prompts:['Explain an everyday habit.']}
let requests=[], finalization, inserted, modelResponse, quota=false, sessionStatus='in_progress'
const row=()=>({id,workspace_id:w,config,finished_at:new Date().toISOString(),duration_ms:15000,status:sessionStatus,flowt_session_turns:finalization?.p_turns.map((x,ordinal)=>({...x,ordinal}))||[],flowt_assessments:finalization?{...finalization.p_score,details:finalization.p_score,flowt_assessment_scores:finalization.p_score.skills.map(x=>({skill_label:x.name,score:x.value,evidence:x.evidence}))}:null,flowt_recordings:[]})
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}})
globalThis.fetch=async(input,init={})=>{
  const url=new URL(input),method=init.method||'GET',body=typeof init.body==='string'?JSON.parse(init.body):undefined
  requests.push({url,method,body,headers:init.headers})
  if(url.hostname==='generativelanguage.googleapis.com'){
    assert.equal(init.headers['x-goog-api-key'],env.GEMINI_API_KEY)
    if(quota)return reply({error:'rate-limit'},429)
    if(url.pathname.endsWith('/auth_tokens'))return reply({name:'auth_tokens/test-ephemeral'})
    return reply({candidates:[{content:{parts:[{text:JSON.stringify(modelResponse)}]}}]})
  }
  assert.equal(init.headers.apikey,'test-only-db-key')
  const path=url.pathname
  if(path.endsWith('/flowt_workspaces'))return reply([{id:w}])
  if(path.endsWith('/flowt_settings'))return reply([{accent:'uk',reminder_enabled:false,reminder_time:'18:00:00',record_audio:true,read_aloud:true}])
  if(path.endsWith('/flowt_tool_usage'))return reply([])
  if(path.endsWith('/rpc/flowt_finalize_session')){finalization=body;sessionStatus='completed';return new Response(null,{status:204})}
  if(path.endsWith('/flowt_sessions')){
    if(method==='POST'){inserted=body;return reply([{id}])}
    if(url.searchParams.has('started_at')||url.searchParams.get('status')==='eq.completed')return reply([])
    return reply([row()])
  }
  if(path.endsWith('/rpc/flowt_replace_tools'))return new Response(null,{status:204})
  throw Error('unexpected mock route '+path)
}
const invoke=(data,device=key)=>handle(new Request('https://example.invalid',{method:'POST',headers:{'Content-Type':'application/json','x-flowt-device-key':device},body:JSON.stringify(data)}))
const reset=()=>{requests=[];finalization=undefined;inserted=undefined;quota=false;sessionStatus='in_progress';modelResponse=undefined}
test('fails closed when unconfigured or device key is invalid, before database use',async()=>{
  reset()
  let saved=env.FLOWT_DEVICE_KEY;delete env.FLOWT_DEVICE_KEY
  assert.equal((await invoke({action:'workspace'})).status,503)
  env.FLOWT_DEVICE_KEY=saved
  assert.equal((await invoke({action:'workspace'},'incorrect')).status,401)
  assert.equal(requests.length,0)
})
test('authorized workspace loads cloud settings and reports key availability without exposing secrets',async()=>{
  reset();const res=await invoke({action:'workspace'});assert.equal(res.status,200)
  const data=await res.json();assert.equal(data.geminiConfigured,true);assert.equal(data.workspace.settings.accent,'uk');assert.deepEqual(data.workspace.sessions,[])
  assert(!JSON.stringify(data).includes(env.GEMINI_API_KEY))
})
test('start creates session and mints single-use restricted Live token',async()=>{
  reset();const res=await invoke({action:'start',config,accent:'uk'});assert.equal(res.status,200);const value=await res.json()
  assert.equal(value.id,id);assert.equal(value.token,'auth_tokens/test-ephemeral');assert.equal(value.setup.model,'models/gemini-live-1')
  assert.equal(inserted.workspace_id,w);assert.equal(inserted.track,'train')
  const mint=requests.find(r=>r.url.pathname.endsWith('/auth_tokens'))
  assert.equal(mint.body.uses,1);assert(mint.body.bidiGenerateContentSetup.inputAudioTranscription);assert(!JSON.stringify(value).includes(env.GEMINI_API_KEY))
})
test('Gemini quota failure does not create a new session or use a paid fallback',async()=>{
  reset();quota=true;const res=await invoke({action:'start',config,accent:'uk'});assert.equal(res.status,429);assert.equal(inserted,undefined)
  assert.equal(requests.filter(r=>r.url.hostname==='generativelanguage.googleapis.com').length,1)
})
test('assessment uses actual user evidence and discards hallucinated/unsupported skill scores',async()=>{
  reset();const turns=[{speaker:'coach',text:'Tell me about a habit worth keeping.'},{speaker:'user',text:'I walk each morning because it helps me think clearly.'}]
  modelResponse={feedback:'State the benefit more specifically.',exercise:'Try a clear closing line.',quote:'I walk each morning',repeated:[],alternatives:['I go for a brisk walk'],skills:[{name:'Clarity',value:8,evidence:['I walk each morning']},{name:'Vocabulary',value:9,evidence:['invented phrase']},{name:'Presence',value:10,evidence:['I walk each morning']}]}
  const res=await invoke({action:'finish',id,duration:15,turns});assert.equal(res.status,200)
  const v=await res.json();assert.equal(v.result.score.status,'scored');assert.equal(v.result.score.overall,8);assert.equal(v.result.score.skills.length,1);assert.equal(v.result.score.audioAnalyzed,false)
  assert.deepEqual(finalization.p_turns,turns);assert.equal(finalization.p_score.skills[0].name,'Clarity')
  assert(requests.find(r=>r.url.pathname.endsWith(':generateContent')).body.contents[0].parts[0].text.includes('I walk each morning'))
})
test('silence or insufficient user transcript creates a saved unscored attempt, not dummy points',async()=>{
  reset();const res=await invoke({action:'finish',id,duration:15,turns:[{speaker:'coach',text:'Talk about your day.'}]});assert.equal(res.status,200)
  const v=await res.json();assert.equal(v.result.score.status,'insufficient_evidence');assert.equal(v.result.score.overall,null)
  assert(!requests.some(r=>r.url.hostname==='generativelanguage.googleapis.com'))
})
test('Gemini assessment failure still saves transcript without a score',async()=>{
  reset();quota=true;const res=await invoke({action:'finish',id,duration:15,turns:[{speaker:'user',text:'I walk each morning because it helps me think clearly.'}]});assert.equal(res.status,200)
  const v=await res.json();assert.equal(v.result.score.status,'failed');assert.equal(v.result.score.overall,null)
})
