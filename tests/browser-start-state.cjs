const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch()
 try{
  for(const key of [true,false]){
   const p=await browser.newPage({viewport:{width:360,height:692},serviceWorkers:'block'})
   if(key)await p.addInitScript(()=>localStorage.setItem('flowt.gemini-key.v1','local-fixture-only'))
   await p.route('**/functions/v1/flowt-api',r=>r.abort())
   await p.goto((process.env.FLOWT_ORIGIN||'http://localhost:5362')+'/studio/train?drill=state-point-first')
   const retry=p.getByRole('button',{name:'Retry',exact:true})
   await retry.waitFor({timeout:6000})
   await retry.click()
   await retry.waitFor()
   await p.waitForTimeout(500)
   assert.equal(await p.getByRole('button',{name:'Start drill',exact:true}).isEnabled(),key)
   await p.close()
  }
  console.log('Offline workspace: saved and missing key checks passed')
 }finally{await browser.close()}
})()
