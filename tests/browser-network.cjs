const {chromium}=require('playwright')
const {spawn}=require('child_process')
const assert=require('node:assert/strict')
const origin=process.env.FLOWT_ORIGIN||'http://127.0.0.1:5193'
const server=process.env.FLOWT_ORIGIN?null:spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','5193','--strictPort'])
;(async()=>{
 if(server)for(let i=0;i<90;i++){if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;await new Promise(r=>setTimeout(r,120))}
 const b=await chromium.launch(process.env.CHROME?{channel:'chrome'}:{})
 try{
  const p=await b.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
  await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
  await p.goto(origin+'/')
  await p.getByRole('button',{name:'Skip',exact:true}).click()
  await p.getByRole('heading',{name:'Notes',exact:true}).waitFor()
  await p.getByRole('link',{name:'Flowt home'}).click()
  await p.getByRole('button',{name:'Open Studio'}).click()
  await p.getByRole('heading',{name:'Notes',exact:true}).waitFor()
  assert(!/nexus/i.test(await p.locator('body').innerText()))
  const click=name=>p.getByRole('button',{name,exact:true}).click()
  await click('Import / export')
  const items=[],edges=[]
  for(const topic of ['Negotiation','Speaking','Bookshelf','Clarity','Vocabulary','Planning','Objections','Wellbeing']){
    const base=items.length
    for(const name of ['Practice','Ideas','Questions','Examples','Workshop','Habits','Prompts','Notes','Archive','Goals']){
      const id=String(items.length)
      items.push({id,kind:'note',title:topic+' '+name,body:'',topics:[topic.toLowerCase()],createdAt:1234,updatedAt:1234})
      if(base&&Number(id)===base)edges.push({a:id,b:String(base-10),id:'link'+id,manual:true})
    }
  }
  await p.getByLabel('Import bookmarks or Notes backup').setInputFiles({buffer:Buffer.from(JSON.stringify({format:'flowt-nexus',version:1,items,edges})),name:'graph.json',mimeType:'application/json'})
  await p.getByText(/80 memories restored/).waitFor()
  await click('Graph')
  const map=p.getByRole('group',{name:'Knowledge graph'})
  await map.waitFor()
  assert.equal(await map.getByRole('button').count(),80)
  assert(await map.locator('line').count()>100)
  if(process.env.FLOWT_CAPTURE)await p.screenshot({path:'../network.png'})
  await p.getByLabel('Search all memories').fill('Wellbeing goals')
  await p.getByLabel('Search all memories').press('Enter')
  await click('Open memory')
  assert.equal(await p.getByLabel('Memory title').inputValue(),'Wellbeing Goals')
  console.log('80-node mobile graph, edges, search, focus and open passed')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server?.kill())
