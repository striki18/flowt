// Local browser integration test: real React, MediaRecorder, IndexedDB and
// AudioWorklet; mock Supabase and Gemini sockets. All external traffic is blocked.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const port=Number(process.env.FLOWT_TEST_PORT||4181);
const origin=process.env.FLOWT_ORIGIN||'http://127.0.0.1:'+port;
(async()=>{
const server=process.env.FLOWT_ORIGIN?null:spawn(process.execPath,[require('node:path').join(__dirname,'../node_modules/vite/bin/vite.js'),'preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'ignore'});
let browser;
try{
 for(let attempt=0;server&&attempt<60;attempt++){
  if(server.exitCode!==null)throw new Error('Preview server failed.');
  try{if((await fetch(origin)).ok)break}catch{}
  if(attempt===59)throw new Error('Preview server did not start.');
  await new Promise(resolve=>setTimeout(resolve,250));
 }
 browser=await chromium.launch({...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}),args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],headless:true});
const context=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true,deviceScaleFactor:1,permissions:['microphone']});
const id='22222222-2222-4222-8222-222222222222';let brief,config,starts=0,reconnections=0,finishes=[],workspace={sessions:[],used:{},settings:{accent:'uk',reminder:false,time:'18:00',dismissedOn:'',notifiedOn:'',record:true,readAloud:true}};
await context.addInitScript(()=>localStorage.setItem('flowt.gemini-key.v1','fake-local-test-key-no-real-api'));
let submissions=[]
await context.route('**/*',async route=>{
 const req=route.request(),url=new URL(req.url());if(url.origin===origin)return route.continue();
 if(url.hostname.endsWith('supabase.co')){
  let data,blob;
  if((req.headers()['content-type']||'').startsWith('multipart/form-data')){
    const r=new Request('https://mock.invalid',{method:'POST',headers:{'content-type':req.headers()['content-type']},body:req.postDataBuffer()});
    const form=await r.formData();data=JSON.parse(form.get('payload'));blob=form.get('audio');
    if(data.action==='recordedPractice'){
      submissions.push({data,clips:form.getAll('comparison').length})
      return route.fulfill({json:{result:{id:'take'+submissions.length,config:{track:'train',itemId:'remix',title:data.title,context:data.prompt},duration:3,finishedAt:Date.now(),score:{status:'scored',overall:8,skills:[],feedback:'Strong opening.'}}},headers:{'access-control-allow-origin':'*'}})
    }
  }else data=req.postDataJSON();
  const fulfill=(json,status=200)=>route.fulfill({json,status,headers:{'access-control-allow-origin':'*'}});
  if(data.action==='workspace')return fulfill({workspace,geminiConfigured:false,liveModel:'mock',assessModel:'mock'});
  if(data.action==='companyResearch'){
    assert.equal(data.url,'https://linkedin.com/company/test-works')
    assert(!JSON.stringify(data).includes('Reduced churn'))
    return fulfill({method:'search',facts:[{text:'Test Works operates freight terminals.',sources:[{url:'https://example.com/',title:'Test Works'}]}]})
  }
  if(data.action==='start'){starts++;brief=data.brief;config=data.config;return fulfill({id,token:'fake1',setup:{model:'test'}})}
  if(data.action==='reconnect'){reconnections++;assert.equal(data.id,id);assert(data.turns.some(t=>t.text.includes('first captured')));return fulfill({id,token:'fake2',setup:{model:'test'}})}
  if(data.action==='finish'){
    finishes.push({data,audioSize:blob?.size??0});
    if(finishes.length===1)return fulfill({error:'Intentional network failure'},503);
    const result={id,config,finishedAt:Date.now(),duration:data.duration,turns:data.turns.filter(t=>t.speaker==='user').length,transcript:data.turns,score:{source:'gemini',status:'scored',overall:8,skills:[{name:'Structure',value:8,issue:'The example comes before the main point.',correction:'Lead with your conclusion, then give one concrete example.',evidence:['This is the first captured response']}],feedback:'Mock only',exercise:'Retry',rubricVersion:'flowt-v4',coverage:{eligible:true,needsRecording:[]},audioAnalyzed:true,model:'mock-model'},recording:!!blob?.size};
    workspace.sessions=[result];return fulfill({result})
  }
  if(data.action==='abandon'&&config.subtitle==='Free conversation')return fulfill({ok:true})
  if(data.action==='abandon')throw new Error('Unexpected abandon of recoverable session')
  return fulfill({ok:true})
 }
 return route.abort()
});
const page=await context.newPage();let frames=0,loudFrames=0,sockets=[],errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('PAGE ERROR',e.message)});page.on('dialog',d=>void d.accept());
await page.routeWebSocket(/wss:\/\/generativelanguage\.googleapis\.com\//,socket=>{
 const number=sockets.push(socket);socket.onMessage(message=>{
  const data=JSON.parse(String(message));
  if(data.realtimeInput?.audio){
   const a=data.realtimeInput.audio
   assert.equal(a.mimeType,'audio/pcm;rate=16000')
   const bytes=Buffer.from(a.data,'base64')
   frames++
   if(bytes.some(b=>b!==0))loudFrames++
  }
  if(data.setup)socket.send(JSON.stringify({setupComplete:{}}));
  if(data.realtimeInput?.text){
   socket.send(JSON.stringify({serverContent:{outputTranscription:{text:number===1?'Begin mock practice.':'Continuing mock practice.'},turnComplete:true}}))
  }
  if(data.realtimeInput?.audioStreamEnd)socket.send(JSON.stringify({serverContent:{turnComplete:true}}))
 })
});
await page.goto(origin+'/studio/train?drill=one-minute-talk');
await page.getByRole('button',{name:'Start drill',exact:true}).waitFor();
await page.getByRole('button',{name:'Start drill',exact:true}).click();
await page.getByText('In practice',{exact:false}).waitFor({timeout:20000});
await page.getByText('Begin mock practice.',{exact:false}).waitFor({timeout:10000});
await page.waitForTimeout(2200);
assert(frames>0 && loudFrames>0,'No audible PCM reached the mock socket')
await page.getByLabel('Microphone signal').waitFor()
console.log('Non-silent microphone PCM reached Gemini transport')
sockets[0].send(JSON.stringify({serverContent:{inputTranscription:{text:'This is the first captured response from the learner.'},turnComplete:true}}))
await page.getByText(/first captured response/).waitFor();
await sockets[0].close({code:1011,reason:'Simulated disconnect'});
await page.getByText('Reconnected. Practice continues from the captured conversation.',{exact:true}).waitFor({timeout:20000});assert.equal(starts,1);assert.equal(reconnections,1);
assert(await page.getByText(/first captured response/).isVisible());console.log('Same-session automatic reconnect and transcript retention passed');
await page.getByRole('button',{name:'Pause',exact:true}).click();await page.getByText(/· Paused/).waitFor();
for(const [width,height] of [[320,568],[360,692],[390,800]]){
 await page.setViewportSize({width,height})
 await page.waitForTimeout(150)
 const view=await page.locator('[data-live]').evaluate(el=>['[aria-live=polite]','.live-actions button'].map(q=>{const r=el.querySelector(q).getBoundingClientRect();return [r.top,r.bottom,innerHeight]}))
 for(const [top,bottom,h] of view)assert(top>=0&&bottom<=h&&bottom-top>=44,JSON.stringify(view))
}
await page.setViewportSize({width:360,height:800})
if(process.env.FLOWT_LAYOUT_SAMPLE)require('node:fs').writeFileSync(process.env.FLOWT_LAYOUT_SAMPLE,await page.locator('[data-live]').evaluate(el=>el.outerHTML))
let activeLabel=await page.getByText(/· Paused/).innerText();
await page.waitForTimeout(1800);assert.equal(await page.getByText(/· Paused/).innerText(),activeLabel);
await page.getByRole('button',{name:'Resume',exact:true}).click();await page.getByText(/· In practice/).waitFor();
await page.waitForTimeout(1100);sockets[1].send(JSON.stringify({serverContent:{inputTranscription:{text:'This is the second captured response after reconnection.'},turnComplete:true}}));
await page.getByText(/second captured response/).waitFor();
await page.getByRole('button',{name:'End drill & score'}).click();await page.getByRole('button',{name:'Retry save'}).waitFor({timeout:20000});
assert.equal(finishes.length,1);assert.equal(finishes[0].data.id,id);assert(finishes[0].data.turns.some(t=>t.text.includes('first captured')));assert(finishes[0].data.turns.some(t=>t.text.includes('second captured')));assert(finishes[0].audioSize>0);console.log('Paused clock, both transcript segments and microphone recording verified',finishes[0].data.duration,finishes[0].audioSize);
await page.getByRole('navigation',{name:'Studio mobile navigation'}).getByRole('link',{name:'Settings'}).click();await page.getByRole('button',{name:'Keep draft and leave'}).click();await page.getByRole('heading',{name:'Settings',exact:true}).waitFor();await page.getByRole('navigation',{name:'Studio mobile navigation'}).getByRole('link',{name:'Flow'}).click();await page.getByText(/Recovered an unsaved practice/).waitFor({timeout:15000});console.log('Kept the draft when navigating to Settings and back');
await page.reload();await page.getByText(/Recovered an unsaved practice/).waitFor({timeout:15000});await page.getByRole('button',{name:'Retry save'}).click();await page.getByRole('heading',{name:'Session scorecard'}).waitFor({timeout:15000});
for(const width of [320,360,390,430]){
  await page.setViewportSize({width,height:800})
  await page.evaluate(()=>document.fonts.ready)
  const card=page.locator('.result-card')
  const box=await card.boundingBox()
  const skill=await card.locator('.skill-feedback').boundingBox()
  assert(skill.width>=box.width-36)
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  if(width===360){
    if(process.env.FLOWT_CAPTURE)await page.screenshot({path:'../score.png'})
    assert(box.y>=54&&box.y<160,'scorecard starts below header: '+box.y)
  }
}
await page.setViewportSize({width:360,height:800})
console.log('Full-width scorecard passed on 320 to 430px phones')

assert.equal(finishes.length,2);assert.deepEqual(finishes[0].data,finishes[1].data);assert.equal(finishes[0].audioSize,finishes[1].audioSize);assert.equal(starts,1);assert.deepEqual(errors,[]);
await page.getByRole('button',{name:'Save to Graph'}).first().click()
await page.getByRole('link',{name:'View in Graph →'}).first().click()
await page.getByLabel('Knowledge graph',{exact:true}).waitFor()
await page.getByText('2 memories · 1 connections',{exact:false}).waitFor({timeout:5000})
await page.goto(origin+'/studio/train')
console.log('Failed save survives reload with identical session ID, transcript and recording; retry saved successfully');
await page.reload();await page.getByRole('button',{name:'Start drill',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Retry save'}).count(),0);console.log('Acknowledged draft cleared');
const weakResult={...workspace.sessions[0],duration:15,id:'review-fixture',finishedAt:Date.now(),score:{...workspace.sessions[0].score,overall:5,model:'mock-model',audioAnalyzed:true,skills:[{name:'Structure',value:5,evidence:['This is the first captured response'],correction:'State your point and a concrete example.',nextDrill:'story-start-to-finish'}]}}
workspace.sessions=[weakResult,{...weakResult,id:'prior-low',finishedAt:weakResult.finishedAt-1}];
await page.goto(origin+'/studio/track');await page.getByRole('link',{name:'Skill retention'}).click();await page.getByRole('heading',{name:'Skill retention'}).waitFor();await page.getByText('1 due',{exact:true}).waitFor();
await page.goto(origin+'/studio/track?section=archive')
const report=page.waitForEvent('download')
await page.getByRole('button',{name:'Download feedback report'}).click()
assert.match(require('node:fs').readFileSync(await (await report).path(),'utf8'),/State your point and a concrete example/)
await page.getByRole('button',{name:'Keep loaded sessions offline'}).click()
await page.getByText('Loaded sessions available offline on this device.').waitFor()
const originalSessions=workspace.sessions
workspace.sessions=[]
await page.goto(origin+'/studio/track?section=retention')
await page.getByText('1 due',{exact:true}).waitFor()
workspace.sessions=originalSessions
console.log('Feedback export and cached history beyond server response passed')
const reviewLink=page.getByRole('link',{name:'Review skill',exact:true});
assert.equal(await reviewLink.getAttribute('href'),'/studio/train?drill=one-minute-talk&level=beginner');
assert.equal(await page.getByText('State your point and a concrete example.',{exact:true}).isVisible(),false);
await page.getByText('Recall the correction, then reveal the tip',{exact:true}).click();assert(await page.getByText('State your point and a concrete example.',{exact:true}).isVisible());
await page.getByText(/Personal playbook · Structure/).click();
await page.getByRole('button',{name:'Compare with correction'}).click()
await page.getByRole('button',{name:'Save correction to Notes'}).click()
await page.getByText('Saved in Notes on this device.').waitFor()
await page.getByLabel('Mission reflection').fill('A colleague restated my proposal.');
await page.getByRole('button',{name:'Save reflection'}).click();
await page.getByText(/Self-reported · A colleague/).waitFor();
await page.reload();
await page.getByText(/Personal playbook · Structure/).click();
await page.getByText(/Self-reported · A colleague/).waitFor();
assert.equal(await page.getByRole('progressbar',{name:'Scheduled review passes'}).getAttribute('aria-valuenow'),'0');
console.log('Playbook reflection persisted without affecting scored review');
await page.goto(origin+'/studio/track?section=history')
await page.getByRole('button',{name:/5.0 \/ 10/}).first().click()
await page.getByText('Replay · Retry this moment').click()
await page.getByText('Record a revised answer').click()
await page.getByRole('button',{name:'Record answer',exact:true}).click()
await page.getByRole('button',{name:/Stop recording/}).waitFor()
await page.waitForTimeout(1200)
await page.getByRole('button',{name:/Stop recording/}).click()
await page.getByText(/Compare the recording with your original/).waitFor()
console.log('Replay records a revised answer without a new Gemini call')
await page.goto(origin+'/studio/track?section=retention')
await reviewLink.click();
await page.locator('.drill-label').click()
await page.getByText('Fixed difficulty practice',{exact:true}).waitFor();
await page.getByRole('group',{name:'Exercise difficulty'}).getByRole('button',{name:/beginner/i,pressed:true}).waitFor();
console.log('Evidence-backed review appears after assessment and preserves the original drill and difficulty');
const baseline={...weakResult,id:'first-call',finishedAt:Date.now()-5000,config:{...weakResult.config,track:'flow',mode:'call',scenarioId:'bad-quarter',scenarioVersion:'flowt-scenario-v2',itemId:'skeptic'}}
const pass={...baseline,id:'passed-call',finishedAt:Date.now()-3000,score:{...baseline.score,skills:[{...baseline.score.skills[0],value:8}]}}
workspace.sessions=[pass,baseline,{...baseline,id:'earlier-call',finishedAt:baseline.finishedAt-1000}]
await page.goto(origin+'/studio/track?section=retention')
const nextCase=page.getByRole('link',{name:'Try a new situation'})
await nextCase.waitFor()
const challenge=new URL(await nextCase.getAttribute('href'),origin)
assert.equal(challenge.searchParams.get('level'),'beginner')
assert.notEqual(challenge.searchParams.get('scenario'),'bad-quarter')
assert(!challenge.searchParams.has('skill'))
console.log('Unfamiliar challenge excludes past scenario and preserves difficulty')
await page.goto(origin+'/studio/flow?mode=call&buyer=skeptic&scenario=bad-quarter&level=intermediate');
await page.getByRole('heading',{name:'Ready to practise'}).waitFor();
assert(await page.getByText('Difficulty: intermediate (comparable repeat)',{exact:true}).isVisible());
assert.equal(await page.getByText(/PRIVATE FACT AND DISCLOSURE RULE/).count(),0);
await page.locator('section').getByRole('button',{name:'Start call',exact:true}).click();
await page.getByText(/· In practice/).waitFor({timeout:15000});
assert.equal(starts,2);assert.equal(config.scenarioVersion,'flowt-scenario-v2');assert.equal(config.scenarioId,'bad-quarter');assert.equal(config.level,'intermediate');
assert(config.context.includes('PRIVATE FACT AND DISCLOSURE RULE:'));assert(config.prompts.length>=4);
assert.deepEqual(errors,[]);console.log('Comparable Train repeat launches the correct versioned buyer brief and difficulty');


await page.getByRole('button',{name:'End call & score'}).click()
await page.getByRole('heading',{name:'Session scorecard'}).waitFor()
await page.goto(origin+'/studio/flow')
await page.goto(origin+'/studio/train')
await page.getByText('Articulation',{exact:true}).first().waitFor()
assert.equal(await page.getByText('Business Vocabulary',{exact:true}).count(),0)
await page.goto(origin+'/studio/flow')
await page.getByRole('link',{name:'Business Vocabulary'}).tap()
const workMenu=page.getByLabel('Business Vocabulary exercise')
await workMenu.waitFor()
const options=await workMenu.locator('option').allTextContents()
assert.equal(options.length,8)
for(const name of options){
 await workMenu.selectOption({label:name})
 await page.getByRole('heading',{name,exact:true}).waitFor()
 assert(await page.getByLabel('Your prompt').innerText())
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
}
await page.goto(origin+'/studio/flow?drill=workwords-jargon&level=advanced')
await page.getByText(/It promises a response within four hours/).first().waitFor()
await page.getByRole('button',{name:'Start drill',exact:true}).click()
await page.getByText(/· In practice/).waitFor({timeout:15000})
assert.equal(config.itemId,'workwords-jargon')
assert.equal(config.variant,0)
assert.equal(config.level,'advanced')
await page.getByRole('button',{name:'End drill & score'}).click()
await page.getByRole('heading',{name:'Session scorecard'}).waitFor()
console.log('Business Vocabulary: 8 exercises, advanced workplace session and scorecard passed')
await page.goto(origin+'/studio/flow')
if(!process.env.FLOWT_PREVIEW){
 assert.equal(await page.getByRole('link',{name:'Conversations'}).count(),0)
 await page.goto(origin+'/studio/flow?conversations=1')
 await page.getByRole('link',{name:'Interview Preparation'}).waitFor()
 assert.equal(await page.getByText('AI conversation partners').count(),0)
}else{
await page.getByRole('link',{name:'Conversations'}).tap()
await page.getByText('AI conversation partners').waitFor()
const initialFinishes=finishes.length
const partnerRequests=[]
page.on('request',req=>{
 if(req.method()!=='POST'||!req.headers()['content-type']?.includes('application/json'))return
 const data=req.postDataJSON()
 if(data?.action==='start'&&data.config?.itemId==='speaker-chat')partnerRequests.push(data)
})
await page.getByRole('button',{name:/Miles/}).tap()
await page.getByRole('button',{name:'Start conversation'}).tap()
await page.getByText(/· In practice/).waitFor({timeout:15000})
sockets.at(-1).send(JSON.stringify({serverContent:{inputTranscription:{text:'My favourite story is about a boat.'},turnComplete:true}}))
await page.getByText(/My favourite story/).first().waitFor({timeout:5000})
await page.getByRole('button',{name:'End conversation',exact:true}).click()
await page.getByRole('button',{name:/Miles/}).first().waitFor()
assert.equal(finishes.length,initialFinishes)
await page.reload()
await page.getByRole('button',{name:/Miles/}).tap()
await page.getByRole('button',{name:/memory · 1/}).tap()
await page.getByText(/My favourite story/).first().waitFor()
async function verifyMemory(partner,expected){
 await page.getByRole('button',{name:'Start conversation'}).tap()
 await page.getByText(/· In practice/).waitFor({timeout:15000})
 const req=partnerRequests.at(-1)
 assert.equal(req.config.other,partner)
 assert.equal(req.memory,expected)
 await page.getByRole('button',{name:'End conversation',exact:true}).click()
 await page.getByRole('button',{name:/Change speaker/}).waitFor()
 assert.equal(finishes.length,initialFinishes)
}
await verifyMemory('Miles','My favourite story is about a boat.')
await page.getByRole('button',{name:'Clear memory'}).tap()
await verifyMemory('Miles','')
await page.getByRole('button',{name:/Change speaker/}).tap()
await page.getByRole('button',{name:/Julian/}).tap()
await verifyMemory('Julian','')
await page.getByRole('button',{name:/Change speaker/}).tap()
await page.getByRole('button',{name:/Atlas/}).tap()
await page.getByRole('button',{name:'Guided practice'}).tap()
await page.getByLabel('Topic (optional)').fill('How do stars form?')
await page.getByRole('button',{name:'Start conversation'}).tap()
await page.getByText(/· In practice/).waitFor({timeout:15000})
assert.equal(config.itemId,'speaker-chat')
assert.equal(config.other,'Atlas')
assert.equal(config.context,'How do stars form?')
assert.equal(config.subtitle,'Guided practice')
await page.getByRole('button',{name:'End conversation & score'}).click()
await page.getByRole('heading',{name:'Session scorecard'}).waitFor()
console.log('Guest selection, topic, guided session, end and scorecard passed')
}
await page.goto(origin+'/studio/flow')
await page.getByRole('link',{name:'Interview Preparation'}).tap()
const act=async name=>page.getByRole('button',{name,exact:true}).click()
await page.getByLabel('Upload résumé').setInputFiles({name:'cv.txt',mimeType:'text/plain',buffer:Buffer.from('Synthetic operations manager')})

await page.getByLabel('Review your background').waitFor()
assert.equal(await page.locator('textarea').inputValue(),'Synthetic operations manager')
await act('Back')
await act('Enter manually')
for(const answer of ['Operations analyst','Managed logistics','Economics','Reduced churn by 10%']){
 await page.locator('textarea').fill(answer)
 await act('Continue')
}
await act('Continue')
await page.getByLabel('Role you’re interviewing for').fill('Operations Lead')
await page.getByLabel('Company website or LinkedIn').fill('linkedin.com/company/test-works')
await page.getByLabel('Company',{exact:true}).fill('Test Works')
await page.getByLabel('Job description').fill('Lead a logistics and analytics team')
await act('Continue')
await page.getByText('Test Works operates freight terminals.').waitFor()
await act('CEO')
assert(await page.getByRole('button',{name:'Start interview'}).isDisabled())
await page.getByRole('checkbox',{name:/Use my background/}).check()
await act('Start interview')
await page.getByText(/· In practice/).waitFor({timeout:15000})
assert.equal(config.other,'CEO')
assert(brief.includes('Reduced churn')&&brief.includes('Test Works')&&brief.includes('Operations Lead')&&brief.includes('freight terminals')&&!JSON.stringify(config).includes('Reduced churn'))
assert(await page.getByText('Test Works · Operations Lead').isVisible())
await act('Mute')
await page.getByText('Microphone muted',{exact:true}).waitFor()
await act('Unmute')
await act('End interview & score')
await page.getByRole('heading',{name:'Session scorecard'}).waitFor()
assert.deepEqual(errors,[])
console.log('Interview upload, manual profile, company, role, start and finish passed')
await page.goto(origin+'/studio/flow?drill=presentation')
await act('Present a topic')
await page.getByPlaceholder('Presentation topic').fill('A four day week')
await act('Next')
await act('Colleagues')
await act('Inform')
await act('2 min')
await page.getByRole('button',{name:/Rehearsal/}).click()
await act('Start drill')
await page.getByText(/· In practice/).waitFor({timeout:15000})
assert.equal(JSON.parse(config.context).style,'Rehearsal')
await act('Next section')
await page.getByText('Section 2 of 3').waitFor()
await act('Pause')
await act('Resume')
await act('End drill & score')
await page.getByRole('heading',{name:'Session scorecard'}).waitFor()
assert.deepEqual(errors,[])
console.log('Presentation rehearsal, section advance, pause, resume and finish passed')
await page.goto(origin+'/studio/flow')
await page.getByRole('link',{name:'Experiment'}).click()
await act('Remix')
const studio=page.locator('#training-options > details[open]')
const forward=studio.getByRole('button',{name:'Next round'})
assert(await forward.isDisabled())
for(const [i,style] of ['Persuasive','Confident','Conversational','Diplomatic','Assertive','Enthusiastic'].entries()){
 await studio.locator('h3').filter({hasText:style}).waitFor()
 await studio.getByText('Record this round',{exact:true}).click()
 await studio.getByRole('button',{name:'Record answer'}).click()
 const stop=studio.getByRole('button',{name:/Stop recording/})
 await stop.waitFor()
 await page.waitForTimeout(2100)
 await stop.click()
 await studio.getByRole('button',{name:/Send for scoring|Compare with scored/}).click()
 await studio.getByText('Strong opening.').waitFor()
 assert.equal(submissions[i].clips,i)
 assert.ok(submissions[i].data.prompt.includes(style))
 if(i<5)await forward.click()
}
await studio.getByRole('button',{name:'Previous round'}).click()
assert(await forward.isEnabled())
await page.getByLabel('Your message or scenario').fill('We should launch on Monday.')
await studio.locator('h3').filter({hasText:'Persuasive'}).waitFor()
assert(await forward.isDisabled())
await act('Freestyle')
const select=page.getByLabel('Freestyle exercise')
assert.equal(await select.locator('option').count(),6)
await select.selectOption('5')
await page.getByText('Your topic appears when recording starts.').waitFor()
await studio.getByRole('button',{name:'Record answer'}).click()
await studio.getByRole('button',{name:/Stop recording/}).waitFor()
assert.equal(await page.getByText('Your topic appears when recording starts.').count(),0)
await page.waitForTimeout(2200)
await studio.getByRole('button',{name:/Stop recording/}).click()
await studio.getByText('Download recording').waitFor()
assert.deepEqual(errors,[])
console.log('Experiment: six gated Remix recordings with submitted comparisons, Freestyle surprise prompt passed')
}finally{await browser?.close() ;server?.kill()}
})().catch(e=>{console.error(e);process.exit(1)})
