const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const origin=process.env.FLOWT_ORIGIN||'http://127.0.0.1:5367'
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:360,height:692},serviceWorkers:'block'})
  page.setDefaultTimeout(9000)
  const quote='I can look at it and let you know.'
  const targets=[['word','verify','Check accuracy'],['phrase','follow up','Contact someone again'],['sentence','Let me clarify that.','Repair a misunderstanding']]
  const result={id:'language-test',finishedAt:Date.now()-2*86400000,duration:14,turns:1,config:{track:'train',itemId:'workwords-sentences',title:'Upgrade your sentences',level:'beginner',context:'An update',prompts:[]},transcript:[{speaker:'user',text:quote}],score:{status:'scored',overall:7,skills:[{name:'Clarity',value:7,evidence:[quote]}],coverage:{eligible:true},audioAnalyzed:true,model:'mock',rubricVersion:'flowt-v4',language:targets.map(([kind,target,hint])=>({turn:0,quote,kind,target,hint,use:false,intent:'verify'}))}}
  await page.route('**/*',r=>{
   const url=new URL(r.request().url())
   if(url.origin===origin)return r.continue()
   if(url.hostname.endsWith('supabase.co'))return r.fulfill({json:{workspace:{sessions:[result],used:{},settings:{accent:'uk',reminder:false,time:'18:00',record:true,readAloud:true}}},headers:{'access-control-allow-origin':'*'}})
   return r.abort()
  })
  await page.clock.install()
  await page.goto(origin+'/studio/train',{waitUntil:'domcontentloaded'})
  await page.getByRole('button',{name:/Daily Recap/}).click()
  for(const [,target,hint] of targets){
   await page.getByText(hint,{exact:true}).waitFor()
   assert(!(await page.locator('body').innerText()).includes(target))
   await page.clock.fastForward(7100)
   await page.getByText('Example · '+target,{exact:true}).waitFor()
   await page.clock.fastForward(2900)
  }
  await page.clock.fastForward(21000)
  await page.getByText('Recap complete').waitFor()
  console.log('Three delayed language cards, hidden answers and 50-second recap passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
