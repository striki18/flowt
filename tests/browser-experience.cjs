const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
;(async()=>{
 const server=process.env.FLOWT_ORIGIN?null:await (await import('vite')).preview({preview:{host:'127.0.0.1',port:5326,strictPort:true}})
 const origin=process.env.FLOWT_ORIGIN||'http://127.0.0.1:5326'
 const browser=await chromium.launch()
 try{
 const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(12000)
 const sessions=[1,3,9,19,81].map((d,i)=>({
  id:'demo'+i,finishedAt:Date.now()-d*86400000,duration:70,turns:2,transcript:[{speaker:'user',text:'We improved the customer experience.'}],
  config:{title:'One-minute talk',itemId:'one-minute-talk',level:'beginner',track:'train',prompts:['Discuss your work'],context:'Test',other:'Coach',subtitle:'Public speaking'},
  score:{status:'scored',overall:8-i*.55,rubricVersion:'flowt-v2',feedback:'Lead with the result.',skills:[{name:'Structure',value:7,evidence:['customer experience']}]}
 }))
 await p.route('**/*',r=>{
   const u=new URL(r.request().url())
   if(u.origin===origin)return r.continue()
   if(u.hostname.endsWith('supabase.co'))return r.fulfill({json:{workspace:{sessions,used:{},settings:{accent:'uk',time:'18:00'}},geminiConfigured:true}})
   return r.abort()
 })
 const go=async path=>{await p.goto(origin+'/studio/'+path);await p.locator('main h1').first().waitFor()}
 const click=name=>p.getByRole('button',{name,exact:true}).click()
 const snap=async name=>{
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' overflow')
   if(process.env.FLOWT_CAPTURE)await p.screenshot({path:'../new-'+name+'.png'})
 }
 await go('train')
 await click('Show all')
 await p.getByRole('group',{name:'Choose a skill'}).getByRole('button',{name:/Business Communication/}).click()
 await p.getByRole('button',{name:'Show all',exact:true}).waitFor()
 assert(await p.locator('#flow-skills').evaluate(el=>{
   const rect=el.getBoundingClientRect(),active=el.querySelector('[aria-pressed=true]').getBoundingClientRect()
   return active.top>=rect.top-1&&active.bottom<=rect.bottom+1
 }))
 await go('track')
 const chart=p.locator('.insights svg circle')
 await chart.first().waitFor()
 assert.equal(await chart.count(),4)
 assert.equal(await p.locator('.heat i').count(),112)
 await snap('progress')
 await click('7D');assert.equal(await chart.count(),2)
 await click('90D');assert.equal(await chart.count(),5)
 await go('read')
 for(const title of ['The Quiet Hour','The River Path','Map of Elsewhere']){
  await click('Paste text')
  await p.getByLabel('Reading text').fill(title+'\n\n'+'The ferry pulled away from the quay as the town fell quiet. '.repeat(90))
  await click('Add to bookshelf')
  await p.locator('.book-feature h2').getByText(title).waitFor()
 }
 assert.equal(await p.locator('.covers button').count(),3)
 await snap('shelf')
 await click('Open The Quiet Hour')
 await p.locator('.book-feature h2').getByText('The Quiet Hour').waitFor()
 await click('Listen')
 await p.locator('.now-playing').evaluate(e=>e.scrollIntoView({block:'center'}))
 await p.getByLabel('Sleep timer').selectOption('10')
 await snap('player')
 await click('Read')
 await click('Full screen')
 await snap('reading')
 await click('Exit full screen')
 await go('notes')
 await p.getByLabel('Capture a memory').fill('Take a breath before speaking.')
 await click('Send')
 await p.getByRole('button',{name:/Take a breath/}).waitFor()
 await p.getByLabel('Capture a memory').fill('https://example.com/practice')
 await click('Send')
 await p.locator('.link-story').waitFor()
 await snap('messages')
 await click('Links')
 await snap('links')
 await go('flow?interview=1')
 await click('Enter manually')
 await snap('profile')
 assert.deepEqual(errors,[])
 console.log('Chart ranges, calendar, shelf, listening, full-screen text, message stream, links and interview wizard passed')
 }finally{await browser.close();server?.httpServer.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
