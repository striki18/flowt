const assert=require('node:assert/strict')
const {chromium}=require('playwright')
async function verify(p,origin){
 p.setDefaultTimeout(10000)
 await p.goto(origin+'/studio/read')
 const tap=name=>p.getByRole('button',{name,exact:true}).tap()
 await tap('Paste text')
 const text='Orchard walk. The river was quiet. Green leaves floated under the bridge. We watched the evening sky turn orange and pink. Then we walked along the shore until the last fishing boats returned. '
 await p.getByLabel('Reading text').fill(Array.from({length:30},(_,i)=>text.replace('fishing boats','fishing boats numbered '+i)).join(''))
 await p.evaluate(()=>document.activeElement.blur())
 await tap('Add to bookshelf')
 await tap('Listen')
 await tap('Full screen')
 await p.locator('.audio-title .print-art').waitFor()
 await p.evaluate(()=>{
   window.say=[]
   speechSynthesis.speak=u=>window.say.push(u)
   speechSynthesis.cancel=()=>window.say=[]
 })
 const first=p.locator('[data-passage="0"]')
 await first.getByText('Green',{exact:true}).tap()
 assert.match(await p.evaluate(()=>say[0].text),/^Green leaves/)
 await first.getByText('river',{exact:true}).tap()
 assert.match(await p.evaluate(()=>say[0].text),/^The river/)
 await tap('Next page')
 await p.getByRole('button',{name:'Follow'}).waitFor()
 const scroll=()=>p.locator('article').evaluate(e=>e.scrollTop)
 const pos=await scroll()
 await p.evaluate(()=>say.shift().onend())
 await p.locator('[data-active-passage][data-passage="1"]').waitFor()
 assert.equal(await scroll(),pos)
 await tap('Follow')
 await p.locator('[data-sentence]').first().waitFor()
 await tap('Stop player')
 console.log('Sentence taps, page navigation during playback and Follow passed')
 await p.evaluate(()=>{
   window.clips=[]
   const start=AudioBufferSourceNode.prototype.start
   AudioBufferSourceNode.prototype.start=function(at,offset,duration){
     window.clips.push({at,duration:duration/this.playbackRate.value})
     return start.apply(this,arguments)
   }
   const get=Storage.prototype.getItem
   Storage.prototype.getItem=function(k){return k==='flowt.gemini-key.v1'?'test':get.call(this,k)}
 })
 const wav=Buffer.alloc(48044)
 wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8)
 wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22)
 wav.writeUInt32LE(24000,24);wav.writeUInt32LE(48000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34)
 wav.write('data',36);wav.writeUInt32LE(48000,40)
 let requests=0
 await p.route('https://generativelanguage.googleapis.com/**',async r=>{
   requests++
   await new Promise(resolve=>setTimeout(resolve,150))
   await r.fulfill({json:{steps:[{type:'model_output',content:[{type:'audio',data:wav.toString('base64')}]}]}})
 })
 await p.getByLabel('Voice',{exact:true}).selectOption('Kore')
 await tap('Play')
 await p.waitForFunction(()=>clips.length>=3)
 await tap('Pause')
 const page=()=>p.locator('[data-active-passage]').getAttribute('data-passage')
 const before=await page()
 await p.waitForTimeout(1100)
 assert.equal(await page(),before)
 await tap('Resume')
 await p.waitForFunction(()=>clips.length>=6)
 const times=await p.evaluate(()=>clips)
 const gaps=times.slice(1).map((c,i)=>Math.round(1000*(c.at-times[i].at-times[i].duration)))
 console.log('Scheduled transition gaps in ms',gaps)
 assert(gaps.every(ms=>ms===0))
 await tap('Previous passage')
 await tap('Next passage')
 await tap('Stop player')
 console.log('Pause/resume, buffered skip and stop passed, requests',requests)
 const slider=p.getByLabel('Jump to passage')
 const last=Number(await slider.getAttribute('max'))
 await slider.press('End')
 await tap('Previous passage')
 await p.waitForFunction(n=>Number(document.querySelector('[data-active-passage]').dataset.passage)===n,last-1)
 await p.evaluate(()=>{window.clips=[]})
 await tap('Play')
 await p.waitForFunction(()=>clips.length===2)
 await p.getByRole('button',{name:'Play',exact:true}).waitFor()
 assert.equal(Number(await page()),last)
 assert.equal(await p.evaluate(()=>clips.length),2)
 await p.getByLabel('Voice',{exact:true}).selectOption('')
 await tap('Previous passage')
 await tap('Play')
 assert.deepEqual(await p.evaluate(()=>{
   const utterances=say.map(u=>u.text)
   say.shift().onend()
   say.shift().onend()
   return [new Set(utterances).size,say.length]
 }),[2,0])
 await p.getByRole('button',{name:'Play',exact:true}).waitFor()
 await p.getByLabel('Voice',{exact:true}).selectOption('Puck')
 await p.route('https://generativelanguage.googleapis.com/**',r=>r.fulfill({status:429,headers:{'retry-after':'120','access-control-expose-headers':'Retry-After'},json:{}}))
 await tap('Play')
 await tap('Continue with device voice')
 assert.equal(await p.getByLabel('Voice',{exact:true}).inputValue(),'')
 assert.equal(await p.evaluate(()=>say[0].text),await p.locator('[data-active-passage]').textContent())
 await tap('Stop player')
 console.log('Quota fallback to device voice passed')
 console.log('Both playback modes stop after the last passage without repeating')
}
module.exports=verify
if(require.main===module)(async()=>{
 const browser=await chromium.launch()
 try{await verify(await browser.newPage({viewport:{width:360,height:800},hasTouch:true}),process.env.FLOWT_ORIGIN||'http://127.0.0.1:5398')}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
