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
await page('track','Goals met')
sessions=[row(7,7.6),row(14,7.3),row(21,6.2)]
await page('train','Weekly benchmark due')
await p.getByRole('link',{name:'Fluency',exact:true}).waitFor()
const nav=p.getByRole('navigation',{name:'Studio mobile navigation'})
await p.getByRole('link',{name:'Apply',exact:true}).click()
await p.getByRole('link',{name:/^Interview preparation/i}).waitFor()
await p.getByRole('link',{name:/^Cold calls/i}).waitFor()
await p.getByRole('link',{name:/^Experiment/i}).waitFor()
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
sessions=[row(1,6.1)]
await page('train','In 6 days')
await page('train?drill=no-fillers','Start drill')
await page('flow?conversation=1','What’s coming up?')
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
await p.setViewportSize({width:1280,height:850})
await page('track','Goals met')
assert.equal(await p.locator('.track-heatmap').count(),1)
assert.equal(await p.locator('.track-overview').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2)
assert.deepEqual(errors,[])
console.log('Passed mobile gate, weekly cadence, prompts, charts, report and recording selection')
}finally{await b?.close();server.kill()}
})()
