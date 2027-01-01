const {chromium}=require('playwright'),assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const origin='http://127.0.0.1:5218'
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','5218','--strictPort'])
;(async()=>{
let b
try{
for(let i=0;i<220;i++){if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;await new Promise(r=>setTimeout(r,150))}
b=await chromium.launch(process.env.CHROME?{channel:'chrome'}:{})
const p=await b.newPage({viewport:{width:360,height:800},serviceWorkers:'block'})
p.setDefaultTimeout(4000)
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
let sessions=[],audio=[]
const row=(days,overall)=>({id:'sample-'+days,finishedAt:Date.now()-days*86400000,duration:90,recording:true,turns:1,transcript:[{speaker:'user',text:'We need to prepare a report.'}],config:{title:'Speaking benchmark',itemId:'benchmark-speaking',track:'train',level:'beginner',benchmark:true,prompts:['A sample task'],context:'Example'},score:{rubricVersion:'flowt-v4',model:'test',status:'scored',audioAnalyzed:true,overall,feedback:'Test',skills:['Structure','Clarity','Fluency'].map(name=>({name,value:overall,evidence:['prepare a report']})),coverage:{eligible:true,needsRecording:[]},analytics:{words:156,speakingSeconds:60,wordsPerMinute:156,fillers:2,repeatedWords:[]}}})
await p.addInitScript(()=>{localStorage.setItem('flowt.gemini-key.v1','mock-only');localStorage.setItem('flowt.priorities','[]')})
await p.route('**/*',async r=>{
const req=r.request(),u=new URL(req.url())
if(u.origin===origin)return r.continue()
if(!u.hostname.endsWith('supabase.co'))return r.abort()
const d=req.postDataJSON()||{}
if(d.action==='recording'){audio.push(d.id);return r.fulfill({json:{url:'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='}})}
return r.fulfill({json:{workspace:{sessions,settings:{accent:'uk',time:'18:00'},used:{}},geminiConfigured:true}})
})
async function page(path,text){
await p.goto(origin+'/studio/'+path)
try{await p.getByText(text).first().waitFor()}catch(e){console.log(path,await p.locator('body').innerText(),errors);throw e}
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path)
}
await page('train','Speaking drills')
await page('flow','Interview Preparation')
await page('flow?interview=1','Start baseline')
await page('train?drill=no-fillers','Start baseline')
sessions=[row(2,6)]
sessions[0].score.coverage.uncertain=true
await page('train','Start baseline')
sessions=[]
await page('settings','Account & data')
assert.equal(await p.getByText('Daily reminder',{exact:true}).count(),0)
await page('track','Goals met')
sessions=[row(7,7.6),row(14,7.3),row(21,6.2)]
await page('train','Weekly benchmark due')
await p.getByRole('link',{name:/^Fluency/}).waitFor()
const rowMetrics=()=>p.locator('.flow-option-list > .flow-option').evaluateAll(rows=>rows.map(row=>{
 const rect=row.getBoundingClientRect(),icon=row.querySelector('svg').getBoundingClientRect()
 return [Math.round(rect.height),Math.round(rect.width),Math.round(icon.width),Math.round(icon.x-rect.x),getComputedStyle(row).columnGap]
}))
const practiceMetrics=await rowMetrics()
assert(practiceMetrics.length>0)
const nav=p.getByRole('navigation',{name:'Studio mobile navigation'})
await p.getByRole('link',{name:'Apply',exact:true}).click()
await p.getByRole('link',{name:/^Interview preparation/i}).waitFor()
await p.getByRole('link',{name:/^Cold calls/i}).waitFor()
const applyMetrics=await rowMetrics()
assert(applyMetrics.length>0)
assert([...practiceMetrics,...applyMetrics].every(row=>JSON.stringify(row)===JSON.stringify(practiceMetrics[0])))
assert.equal(await p.getByText('Five-minute practice',{exact:true}).count(),0)
await p.getByRole('link',{name:/^Experiment/i}).waitFor()
await p.getByRole('link',{name:/^Sales calls/i}).click()
await p.getByRole('button',{name:/^Full call/i}).waitFor()
const modes=await rowMetrics()
assert.equal(modes.length,3)
assert(modes.every(row=>row[0]===practiceMetrics[0][0]))
await p.getByRole('button',{name:/^Full call/i}).click()
await p.getByRole('button',{name:'Continue',exact:true}).click()
const scenarios=await rowMetrics()
assert(scenarios.length>1&&scenarios.every(row=>row[0]===practiceMetrics[0][0]))
await page('flow','Real situations')
await nav.getByText('Drop').click()
await p.locator('.library-compose').waitFor()
assert(await p.evaluate(()=>document.querySelector('.library-compose').getBoundingClientRect().bottom<=document.querySelector('[aria-label="Studio mobile navigation"]').getBoundingClientRect().top))
await nav.getByText('Flow',{exact:true}).click()
await p.getByRole('link',{name:/^Interview preparation/i}).waitFor()
await p.getByRole('link',{name:'Practice',exact:true}).click()
await p.getByText('Speaking drills',{exact:true}).waitFor()
await p.goto(origin+'/')
await p.waitForURL('**/studio/notes')
await nav.getByText('Flow',{exact:true}).click()
await p.getByText('Speaking drills',{exact:true}).waitFor()
await page('train?today=1','Start practice')
assert.equal(await p.getByText(/Daily Recap/).count(),0)
await page('train?drill=benchmark-speaking','An activity worth trying')
await page('flow','Interview Preparation')
await page('track','Improved on retry')
assert.equal(await p.locator('.track-heatmap .track-cell').count(),91)
assert.equal(await p.locator('.track-heatmap').count(),1)
assert(!/since baseline|average observed score/.test(await p.locator('body').innerText()))
await page('track?section=benchmark','Benchmark goals')
await p.getByText('Compare recordings ›').click()
await p.getByText('Play recording').first().click()
await p.getByText('Play recording').last().click()
await p.waitForFunction(()=>document.querySelectorAll('audio').length===2)
assert.deepEqual(audio,['sample-21','sample-7'])
sessions=[row(1,6.1),row(8,9)]
sessions[1].score.model='different-model'
await page('track','Stuck later')
assert(!/since baseline/.test(await p.locator('body').innerText()))
const goal=(label,status,note)=>({label,status,note,quote:'prepare a report',turn:0})
const comparisonRows=[row(4,7),row(3,7)].map((entry,index)=>({
 ...entry,config:{...entry.config,title:'Give a clear update',itemId:'business-update',benchmark:false},
 score:{...entry.score,goals:[
   goal('State the problem first',index?'achieved':'developing','Opened with a specific problem.'),
   goal('Give one concrete reason','achieved'),
   goal('Avoid fillers',index?'achieved':'developing'),
   {label:'Agree on a next step',status:'achieved',quote:'not actually spoken'}
 ]}
}))
sessions=[...sessions,...comparisonRows]
await page('track','1 of 2 → 2 of 2 goals met')
await p.getByText('Opened with a specific problem.').waitFor()
assert.equal(await p.getByText('Agree on a next step').count(),0)
assert.equal(await p.getByText('Avoid fillers').count(),0)
await page('track?section=history&session=sample-3','This attempt')
const comparison=p.getByRole('region',{name:'Attempt score'})
await comparison.getByText('1/2 goals met',{exact:true}).waitFor()
await comparison.getByText('2/2 goals met',{exact:true}).waitFor()
assert.equal(await comparison.locator('details').count(),4)
await comparison.getByText('Not yet → Met',{exact:true}).waitFor()
sessions.push({...comparisonRows[1],id:'later-repeat',finishedAt:Date.now()-2*86400000})
await page('track?section=history&session=later-repeat','This attempt')
await comparison.getByText('1/2 goals met',{exact:true}).waitFor()
await comparison.getByText('2/2 goals met',{exact:true}).waitFor()
const partial=row(1,7)
partial.id='partial-filler'
partial.config={...partial.config,benchmark:false,itemId:'no-fillers',title:'No-filler challenge'}
partial.transcript=[{speaker:'coach',text:'Please go ahead.',startMs:0,endMs:2000},
 {speaker:'user',text:'We need to prepare a report.',startMs:3000,endMs:9000}]
partial.score={...partial.score,status:'insufficient_evidence',goals:[{...goal('Plan with a short pause','achieved','Used a quiet pause.'),turn:1}],
 coverage:{eligible:false,needsRecording:[],events:[{word:'um',second:1},{word:'uh',second:5}]},
 analytics:{...partial.score.analytics,source:'recording-estimate',elapsedPace:150}}
sessions=[partial,{...partial,id:'empty',transcript:[],config:{...partial.config,title:'Empty test attempt'}}]
await page('track?section=history','Session history')
await p.getByRole('button',{name:/^No-filler challenge/}).waitFor()
assert.equal(await p.getByText('Empty test attempt',{exact:true}).count(),0)
await page('track?section=history&session=partial-filler','Partial feedback')
await p.getByText('Assessment details',{exact:true}).click()
await p.getByText('150 words/min',{exact:true}).waitFor()
const fullTranscript=p.locator('details').filter({has:p.getByText('Full transcript',{exact:true})})
await fullTranscript.locator('summary').click()
await fullTranscript.getByRole('button',{name:'Possible uh · 0:05'}).waitFor()
assert.equal(await fullTranscript.getByRole('button',{name:'Possible um · 0:01'}).count(),0)
sessions=[row(1,6.1)]
await page('train','In 6 days')
await page('train?drill=no-fillers','Start drill')
await p.evaluate(()=>window.scrollTo(0,0))
const startButton=await p.getByRole('button',{name:'Start drill',exact:true}).boundingBox()
const navBounds=await nav.boundingBox()
assert(startButton&&navBounds&&startButton.y>=0&&startButton.y+startButton.height<=navBounds.y,'Start drill should be visible above mobile navigation')

await page('train','Speaking drills')
assert.equal(await p.locator('.conversation-link').count(),0)
await page('flow','What’s coming up?')
assert.equal(await p.locator('.conversation-link').count(),1)
await p.locator('.conversation-link').click()
await p.getByRole('heading',{name:'Plan a conversation'}).waitFor()
assert.equal(await p.getByRole('link',{name:/^Sales calls/}).count(),0)
await p.getByRole('link',{name:'Back to Apply'}).click()
await p.getByRole('link',{name:/^Sales calls/}).waitFor()
await page('flow?conversation=1','Plan a conversation')
await p.getByLabel('Situation',{exact:true}).fill('Tell my manager we need another day')
await p.getByLabel('What do you want to happen?').fill('Agree on Tuesday')
await p.getByRole('button',{name:'Find a rehearsal'}).click()
await p.getByRole('link',{name:'Open Rehearse'}).waitFor()
await p.getByLabel('Did you get the outcome?').selectOption('Yes')
await p.getByLabel('Where did it get hard, or what did they misunderstand?').fill('Needed to explain why testing was incomplete.')
await p.getByRole('button',{name:'Save follow-up'}).click()
await page('track','Self-reported')
await page('flow?interview=1','Sales and GTM hiring scenarios')
await p.getByText('Sales and GTM hiring scenarios').click()
await p.getByRole('button',{name:/GTM Engineer/}).click()
await p.getByText('RelayDesk',{exact:true}).waitFor()
sessions=[...sessions,{...row(0,7),id:'pause',config:{...row(0,7).config,itemId:'pause-practice',benchmark:false,title:'Pause practice'}}]
await page('track?section=history&session=pause','What would you change?')
assert.equal(await p.getByRole('button',{name:'Retry this exercise'}).count(),0)
await p.getByRole('button',{name:'Pauses',exact:true}).click()
await p.getByRole('link',{name:'Retry this exercise'}).waitFor()
for (const width of [360,1280]) {
 await p.setViewportSize({width,height:850})
 await page('flow?interview=1','Set up an interview')
 await p.getByRole('button',{name:'Set up an interview'}).click()
 await p.getByRole('heading',{name:'Interview setup'}).waitFor()
 assert.equal(await p.getByLabel('Company',{exact:true}).count(),0)
 const persona=p.locator('.interview-personas button[aria-pressed=true]')
 assert.equal(await persona.count(),1)
 assert(await persona.evaluate(el=>{
   const role=getComputedStyle(el),start=getComputedStyle(document.querySelector('.interview-actions .bg-primary'))
   return role.backgroundImage===start.backgroundImage&&role.backgroundColor===start.backgroundColor&&role.color===start.color
 }))
 await p.getByRole('button',{name:'Add details'}).click()
 await p.getByLabel('Job title').fill('Product Designer')
 await p.getByRole('button',{name:'Save details'}).click()
 await p.getByText('Product Designer',{exact:true}).waitFor()
 await p.getByRole('button',{name:'Back',exact:true}).click()
 await p.getByRole('button',{name:'Set up an interview'}).waitFor()
 await page('flow?drill=presentation','Present a topic')
 const options=await p.locator('.presentation-setup .flow-option').evaluateAll(rows=>rows.map(row=>row.getBoundingClientRect().height))
 assert.equal(options.length,2)
 assert.equal(options[0],options[1])
 await p.getByRole('button',{name:'Present a topic'}).click()
 await p.getByPlaceholder('Presentation topic').fill('Improve handovers')
 await p.getByRole('button',{name:'Next',exact:true}).click()
 await p.getByRole('button',{name:'Colleagues',exact:true}).click()
 await p.getByRole('button',{name:'Inform',exact:true}).waitFor()
 await p.getByRole('button',{name:'Back',exact:true}).click()
 await p.getByRole('button',{name:'Colleagues',exact:true}).waitFor()
}
await p.setViewportSize({width:1280,height:850})
await page('track','Goals met')
assert.equal(await p.locator('.track-heatmap').count(),1)
assert.equal(await p.locator('.track-overview').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2)
await page('train','Speaking drills')
const desktopPractice=await rowMetrics()
await page('flow','Real situations')
assert((await rowMetrics()).every(row=>JSON.stringify(row)===JSON.stringify(desktopPractice[0])))
await p.setViewportSize({width:360,height:800})
const checkSegments=async(label,count)=>{
 const group=p.locator('[aria-label="'+label+'"]')
 await group.waitFor()
 for(const theme of ['Light','Black','Charcoal']){
   await p.evaluate(value=>document.documentElement.dataset.theme=value,theme)
   const items=await group.locator(':scope > *').evaluateAll(nodes=>nodes.map(node=>{
     const style=getComputedStyle(node)
     return {width:node.getBoundingClientRect().width,divider:style.borderInlineStartWidth,background:style.backgroundImage==='none'?style.backgroundColor:style.backgroundImage,
       selected:node.matches('[aria-current="page"],[aria-pressed=true],[aria-expanded=true]')}
   }))
   assert.equal(items.length,count,label+' '+theme)
   assert(items.every(item=>Math.abs(item.width-items[0].width)<1),label+' widths')
   assert(items.slice(1).every(item=>item.divider==='1px'),label+' dividers')
   const inactive=items.find(item=>!item.selected)
   assert(items.filter(item=>item.selected).every(item=>item.background!==inactive?.background),label+' selected state')
 }
}
await page('flow','Real situations')
await checkSegments('Flow sections',2)
await page('train?drill=no-fillers','Start drill')
await p.locator('summary.drill-label').click()
await checkSegments('Exercise difficulty',3)
await page('notes','Send yourself a thought, link or book.')
await checkSegments('Drop sections',5)
await page('read','Your bookshelf')
await checkSegments('Add reading material',3)
const imports=p.getByRole('group',{name:'Add reading material'})
assert.equal(new Set(await imports.locator(':scope > *').evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).backgroundColor))).size,1)
await p.getByRole('button',{name:'URL',exact:true}).click()
await p.getByLabel('Article URL').waitFor()
await checkSegments('Add reading material',3)
await p.getByLabel('Import file').setInputFiles({name:'Example.txt',mimeType:'text/plain',buffer:Buffer.from('A test passage about a quiet morning. It had clear skies and gentle wind.')})
await checkSegments('Reading mode',3)
await p.getByRole('button',{name:'Read aloud',exact:true}).click()
await p.getByRole('button',{name:'Read aloud',exact:true,pressed:true}).waitFor()
await p.getByRole('button',{name:'Listen',exact:true}).click()
await p.getByRole('button',{name:'Listen',exact:true,pressed:true}).waitFor()
assert.deepEqual(errors,[])
console.log('Passed mobile gate, weekly cadence, prompts, charts, report and recording selection')
}finally{await b?.close();server.kill()}
})()
