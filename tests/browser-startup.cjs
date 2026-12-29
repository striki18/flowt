const {chromium,devices}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const http=require('node:http')
let dir='dist', broken=false
const server=http.createServer((req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname
 let file=dir+path
 if(!fs.statSync(file,{throwIfNoEntry:false})?.isFile() || (broken && /index-.*js$/.test(path))) file=dir+'/index.html'
 res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html; charset=utf-8':'application/octet-stream')
 res.setHeader('Cache-Control','no-store')
 res.end(fs.readFileSync(file))
})
;(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const origin='http://127.0.0.1:'+server.address().port
 const browser=await chromium.launch()
 try {
 const p=await browser.newPage({...devices['Pixel 5'],serviceWorkers:'block'})
 let tries=0
 await p.route('**/assets/index-*.js',r=>++tries===1?r.abort():r.continue())
 await p.goto(origin,{waitUntil:'commit'})
 await p.getByRole('button',{name:'Skip'}).click({timeout:8000})
 await p.getByRole('link',{name:'Flow Speaking drills'}).waitFor({timeout:8000})
 assert.equal(tries,2)
 await p.unrouteAll()
 await p.route('**/assets/index-*.js',r=>r.abort())
 await p.reload({waitUntil:'commit'})
 await p.getByText('Try again').waitFor({timeout:9000})
 await p.unrouteAll()
 await p.getByText('Try again').click()
 await p.getByRole('link',{name:'Flow Speaking drills'}).waitFor()
 console.log('Automatic recovery and manual retry passed')
 dir=process.env.PREVIOUS_BUILD||'dist';const q=await browser.newPage(devices['Pixel 5'])
 await q.goto(origin)
 if(!process.env.PREVIOUS_BUILD)await q.getByRole('button',{name:'Skip'}).click()
 await q.evaluate(async()=>{localStorage.setItem('nexus.capture.draft','saved');await navigator.serviceWorker.ready})
 const old=await q.evaluate(()=>caches.keys())
 if(process.env.PREVIOUS_BUILD){
 dir='dist'
 broken=true
 await q.evaluate(async()=>{const reg=await navigator.serviceWorker.ready;await reg.update();const w=reg.installing;if(w)await new Promise(resolve=>w.onstatechange=()=>['redundant','activated'].includes(w.state)&&resolve())})
 assert(await q.evaluate(name=>caches.has(name),old[0]))
 broken=false
 await q.evaluate(async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()})
 await q.waitForFunction(async name=>!(await caches.has(name)),old[0],{timeout:10000})
 }
 await q.context().setOffline(true)
 await q.reload()
 await q.getByRole('link',{name:'Flow Speaking drills'}).waitFor({timeout:5000})
 assert.equal(await q.evaluate(()=>localStorage.getItem('nexus.capture.draft')),'saved')
 console.log('Offline startup and draft preserved')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())



