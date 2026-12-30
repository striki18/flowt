const {chromium}=require('playwright');
const {spawn}=require('child_process')
const origin=process.env.FLOWT_ORIGIN||'http://127.0.0.1:5178'
const server=process.env.FLOWT_ORIGIN?null:spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','5178'])
;(async()=>{
if(server)for(let i=0;i<50;i++){if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;await new Promise(resolve=>setTimeout(resolve,100))}
const browser=await chromium.launch()
try{
const page=await browser.newPage({viewport:{width:360,height:800},serviceWorkers:'block'})
await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
for(const route of ['train','flow','read','track','notes','tools','settings']){
await page.goto(origin+'/studio/'+route)
await page.locator('main h1').first().waitFor()
await page.evaluate(()=>document.fonts.ready)
for(const width of [320,360,390,430,768,1280]){
await page.setViewportSize({width,height:800})
const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
if(route!=='notes'){
const nav=page.getByRole('navigation',{name:width<768?'Studio mobile navigation':'Studio',exact:true})
const labels=await nav.getByRole('link').allTextContents()
if(labels.map(x=>x.trim()).join('|')!=='Flow|Train|Read|Track|Settings')throw Error('Navigation '+width+' '+labels)
}
if(route==='train'){
const skills=await page.getByRole('group',{name:'Choose a skill'}).getByRole('button').evaluateAll(nodes=>nodes.map(n=>({top:n.getBoundingClientRect().top, hint:n.lastElementChild.textContent,overflow:n.scrollWidth>n.clientWidth})))
if(skills.length!==8 || skills.some(s=>(width>=1024&&s.top!==skills[0].top)||s.overflow||/\d/.test(s.hint)||!/^\S+(?: \S+){1,2}$/.test(s.hint)))throw Error('Skill row '+width)
if(width<1024&&skills.some((s,i)=>i>0&&s.top<=skills[i-1].top))throw Error('Skill list order '+width)
const title=await page.getByRole('heading',{name:'Flow',exact:true}).boundingBox()
const bench=await page.getByRole('button',{name:'Speaking benchmark'}).boundingBox()
if(bench.y<title.y+title.height||bench.y>title.y+title.height+26)throw Error('Benchmark alignment '+width)
}
if(overflow>0){console.log(route,width,overflow);process.exitCode=1}
if(width===360&&process.env.FLOWT_CAPTURE)await page.screenshot({path:'../'+route+'.png'})
}
if(route==='train'){
 await page.setViewportSize({width:360,height:800})
 await page.locator('.exercise-picker summary').click()
 await page.locator('#train-skill').selectOption('business')
 await page.locator('#train-exercise option[value="business-recap"]').waitFor({state:'attached'})
 if(await page.locator('#train-exercise option').count()!==12)throw Error('Missing business tasks')
 await page.locator('#train-exercise').selectOption('business-recap')
 await page.locator('blockquote[aria-label="Your prompt"]').filter({hasText:/Listen to the meeting update/}).waitFor()
}
if(route==='flow'){
await page.getByRole('link',{name:'Experiment'}).click()
await page.getByRole('group',{name:'Training shortcuts'}).waitFor()
const boxes=await page.getByRole('group',{name:'Training shortcuts'}).getByRole('button').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect()))
if(boxes.length!==3||boxes.some(b=>b.y!==boxes[0].y||Math.abs(b.width-boxes[0].width)>1))throw Error('Shortcut alignment '+JSON.stringify(boxes))
}
if(route==='flow')await page.getByRole('heading',{name:'Train',exact:true}).waitFor()
if(route==='tools')await page.getByRole('heading',{name:'External Tools',exact:true}).waitFor()
if(route==='settings'){
 await page.getByRole('link',{name:'External Tools',exact:true}).click()
 await page.waitForURL('**/studio/settings/tools')
 await page.getByRole('heading',{name:'External Tools',exact:true}).waitFor()
}
console.log(route,'checked')
}
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server?.kill())
