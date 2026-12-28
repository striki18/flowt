const {chromium}=require('playwright')
const {spawn}=require('node:child_process')
const assert=require('node:assert/strict')
const origin=process.env.FLOWT_ORIGIN||'http://127.0.0.1:5196'
const server=process.env.FLOWT_ORIGIN?null:spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','5196','--strictPort'])
;(async()=>{
 if(server)for(let i=0;i<100;i++){if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;await new Promise(r=>setTimeout(r,120))}
 const b=await chromium.launch()
 try{
  const p=await b.newPage({viewport:{width:360,height:800}})
  p.setDefaultTimeout(15000)
  await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
  const click=name=>p.getByRole('button',{name,exact:true}).click()
  await p.goto(origin+'/studio/notes')
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller)
  await p.evaluate(()=>{
   const f=document.createElement('form')
   f.method='post';f.enctype='multipart/form-data';f.action='/studio/notes/share'
   const input=document.createElement('input')
   input.name='text';input.value='Check the agenda https://example.org/meeting'
   f.appendChild(input);document.body.appendChild(f);f.submit()
  })
  const draft=p.getByLabel('Capture a memory')
  await p.waitForFunction(()=>document.querySelector('#nexus-capture')?.value.includes('agenda'))
  await click('Send')
  const entry=p.getByRole('button',{name:/Check the agenda/})
  await entry.click()
  await click('☆ Favourite')
  await p.getByText('link · Saved locally',{exact:true}).waitFor()
  await click('Library')
  await p.getByLabel('Filter library').selectOption('Favourites')
  await entry.waitFor()
  await draft.fill('A fresh idea for the workshop.')
  await draft.press('Enter')
  await p.getByRole('button',{name:'A fresh idea for the workshop.'}).waitFor()
  if(process.env.FLOWT_CAPTURE)await p.screenshot({path:'../library.png'})
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await p.reload()
  await p.getByLabel('Filter library').selectOption('Favourites')
  await entry.waitFor()
  console.log('Share draft, mixed link, favourite, enter to send, reload passed')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server?.kill())
