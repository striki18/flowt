const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
function samplePdf(sentence='Synthetic mountain lesson'){
  let pdf='%PDF-1.4\n'
  const stream='BT /F1 12 Tf 30 180 Td ('+sentence+') Tj ET'
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream']
  const offsets=[]
  for(const [index,object] of objects.entries()){
    offsets.push(pdf.length)
    pdf+=(index+1)+' 0 obj\n'+object+'\nendobj\n'
  }
  const xref=pdf.length
  pdf+='xref\n0 6\n0000000000 65535 f \n'+offsets.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')
  return Buffer.from(pdf+'trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n'+xref+'\n%%EOF\n')
}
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
  score:{model:'fixture',status:'scored',overall:8-i*.55,rubricVersion:'flowt-v2',feedback:'Lead with the result.',skills:[{name:'Structure',value:7,evidence:['customer experience']}]}
 }))
 sessions[0].score.goals=[{label:'Open with a hook',status:'achieved',quote:'We improve',note:'Effective opening.'},{label:'Develop two distinct points',status:'developing',quote:sessions[0].transcript[0].text,note:'Separate the second idea.'},{label:'Emphasise the main claim',status:'unobserved'}]
 const talk={v:1,style:'Rehearsal',audience:'Clients',objective:'Pitch',minutes:5,material:true,topic:'Follow-ups',sections:['Meetings','Follow-up']}
 const example=sessions[4]
 example.config={...example.config,itemId:'presentation',title:talk.topic,context:JSON.stringify(talk),subtitle:'Rehearsal · Clients'}
 example.score.sections=[{index:1,at:1,first:0,last:0,value:7,seconds:4,note:'Strong ending',correction:'Name the next step.'}]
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
 await p.goto(origin+'/')
 await p.getByText('Speaking is a skill you can learn.').waitFor()
 await click('Next')
 await click('Next')
 await p.getByRole('button',{name:/Everyday phrases/}).click()
 await click('Get started')
 await p.locator('.drill-sheet h2').filter({hasText:'Natural grammar and phrasing'}).waitFor()
 await p.locator('blockquote').filter({hasText:'Confirming a request'}).waitFor()
 const lesson=p.locator('.drill-sheet [aria-label="Quick example"]')
 await lesson.getByText('After',{exact:true}).waitFor()
 await lesson.getByText('Skip',{exact:true}).click()
 assert.equal(await lesson.locator('p').count(),0)
 await lesson.getByText('Show example').click()
 await lesson.getByText('Before',{exact:true}).waitFor()
 assert.equal(await p.locator('.drill-sheet section[aria-label="Your goals"] li').count(),3)
 await go('train')
 await click('Show all')
 await p.getByRole('group',{name:'Choose a skill'}).getByRole('button',{name:/Business Communication/}).click()
 await p.getByRole('button',{name:'Show all',exact:true}).waitFor()
 assert(await p.locator('#flow-skills').evaluate(el=>{
   const rect=el.getBoundingClientRect(),active=el.querySelector('[aria-pressed=true]').getBoundingClientRect()
   return active.top>=rect.top-1&&active.bottom<=rect.bottom+1
 }))
 await p.locator('.drill-sheet:focus').waitFor()
 await snap('chosen')
 const pos=await p.locator('.drill-sheet').getByRole('button',{name:'Start drill'}).boundingBox()
 assert(pos.y>70&&pos.y+pos.height<760,JSON.stringify(pos))
 await go('flow')
 await p.getByRole('heading',{name:'Confidence Booster'}).waitFor()
 assert.deepEqual(await p.locator('.train-menu a').allTextContents(),['Interview Preparation','Sales calls','Negotiation','Presentation'])
 assert.equal(await p.getByText('What are we practising?').count(),0)
 await snap('sales')
 await p.getByRole('link',{name:/Presentation/}).click()
 await click('Present a topic')
 await click('Surprise me')
 await p.getByPlaceholder('Presentation topic').fill('A shorter meeting')
 await click('Next')
 await click('Investors')
 await click('Pitch')
 await click('5 min')
 await p.getByText('Realistic',{exact:false}).first().click()
 await p.getByText(/Investors · Pitch/).waitFor()
 assert.equal(await p.locator('.drill-sheet [aria-label="Your goals"] li').count(),3)
 await p.getByRole('button',{name:'Start drill'}).waitFor()
 await snap('presentation')
 await go('flow?drill=presentation')
 await click('Present from material')
 const doc=require('cfb'), fixture=doc.utils.cfb_new()
 const word=Buffer.alloc(1024),table=Buffer.alloc(32)
 word.writeUInt16LE(0xa5ec);word.writeUInt32LE(11,76)
 table[0]=2;table.writeUInt32LE(16,1);table.writeUInt32LE(11,9)
 table.writeUInt32LE(0x40000000+1200,15);word.write('Legacy talk',600)
 doc.utils.cfb_add(fixture,'WordDocument',word)
 doc.utils.cfb_add(fixture,'0Table',table)
 for(const [name,buffer,value] of [
  ['Example.doc',doc.write(fixture,{type:'buffer'}),'Legacy talk'],
  ['Example.docx',Buffer.from(require('fflate').zipSync({'word/document.xml':Buffer.from('<doc><p>Word talk</p></doc>')})),'Word talk'],
  ['Example.pdf',samplePdf('Text talk'),'Text talk']
 ]){
   await p.getByLabel('Upload material').setInputFiles({name,mimeType:'application/octet-stream',buffer})
   await p.waitForFunction(v=>document.querySelector('textarea')?.value.includes(v),value)
 }
 await p.route('https://example.test/brief',r=>r.fulfill({contentType:'text/html',headers:{'Access-Control-Allow-Origin':'*'},body:'<title>Article</title><article>Source brief for our presentation. Explain what this trial showed to a new audience in plain language.</article>'}))
 await p.getByPlaceholder('Article URL').fill('https://example.test/brief')
 await click('Import')
 await p.waitForFunction(()=>document.querySelector('textarea')?.value.includes('Source brief'))
 await p.getByLabel('Upload material').setInputFiles({name:'Example.txt',mimeType:'text/plain',buffer:Buffer.from('First section\n\nSecond section')})
 await p.waitForFunction(()=>document.querySelector('textarea')?.value.includes('Second section'))
 await click('Next')
 await click('Students')
 await click('Educate')
 await click('2 min')
 await p.getByRole('button',{name:/Guided/}).click()
 await p.getByText(/2 sections/).waitFor()
 await go('flow?drill=presentation')
 await p.getByText('Previous presentations',{exact:true}).click()
 await p.getByRole('link',{name:/Review ·/}).first().click()
 await p.getByText(/Section 2 · 4s/).click()
 await p.getByText('Name the next step.',{exact:true}).waitFor()
 await p.getByRole('link',{name:'Retry section'}).click()
 await p.getByText(/Guided ·|· Guided/i).first().waitFor()
 await p.getByText(/1 section/).waitFor()
 await p.locator('.return-link').click()
 await p.getByRole('link',{name:'Sales calls'}).click()
 await p.getByText('What are we practising?').waitFor()
 await p.locator('.return-link').click()
 await p.locator('.train-menu').waitFor()
 await p.locator('.train-menu a').filter({hasText:'Negotiation'}).click()
 await p.getByLabel('Negotiation exercise').waitFor()
 assert.equal(await p.locator('select[aria-label="Negotiation exercise"] option').count(),10)
 await go('track')
 const chart=p.locator('.insights svg circle')
 await chart.first().waitFor()
 assert.equal(await chart.count(),4)
 assert.equal(await p.locator('.heat i').count(),112)
 await snap('progress')
 await click('7D');assert.equal(await chart.count(),2)
 await click('90D');assert.equal(await chart.count(),5)
 await p.getByRole('link',{name:'Skill retention'}).click()
 await p.getByRole('heading',{name:'Skill retention'}).waitFor()
 await p.getByText('Goal reviews',{exact:true}).waitFor()
 await p.getByText(/Develop two distinct points/).first().click()
 await p.getByRole('link',{name:'Review goal'}).waitFor()
 await p.locator('.return-link').click()
 await p.getByRole('link',{name:'Session history'}).click()
 await p.getByRole('button',{name:/8.0 \/ 10/}).first().click()
 await p.getByText('Not observed',{exact:true}).waitFor()
 await p.getByText('Lead with the result.',{exact:true}).first().waitFor()
 await go('read')
 for(const title of ['The Quiet Hour','The River Path','Map of Elsewhere']){
  await click('Paste text')
  await p.getByLabel('Reading text').fill(title+'\n\n'+'The ferry pulled away from the quay as the town fell quiet. '.repeat(90))
  await click('Add to bookshelf')
  await p.locator('.book-feature h2').getByText(title).waitFor()
 }
 assert.equal(await p.locator('.covers button').count(),3)
 await snap('shelf')
 await click('Library')
 await snap('library')
 await p.getByLabel('Search library').fill('quiet')
 assert.equal(await p.locator('.book-library button').count(),1)
 await p.locator('.book-library button').click()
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
