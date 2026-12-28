const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {spawn}=require('child_process')
const origin=process.env.FLOWT_ORIGIN||'http://127.0.0.1:5178'
const server=process.env.FLOWT_ORIGIN?null:spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','5178','--strictPort'])
;(async()=>{
  if(server)for(let i=0;i<80;i++){
    if(await fetch(origin).then(r=>r.ok).catch(()=>false))break
    await new Promise(resolve=>setTimeout(resolve,150))
  }
  const browser=await chromium.launch()
  try{
    const p=await browser.newPage({viewport:{width:360,height:800},serviceWorkers:'block',colorScheme:'light'})
    p.setDefaultTimeout(12000)
    await p.route('**/*',r=>{
      const url=new URL(r.request().url())
      if(url.origin===origin)return r.continue()
      if(url.hostname.endsWith('supabase.co'))return r.fulfill({json:{workspace:{sessions:[],used:{},settings:{accent:'uk',time:'18:00',reminder:false}},geminiConfigured:true}})
      return r.abort()
    })
    const verify=async(theme)=>{
      const bg={Light:'rgb(247, 246, 242)',Charcoal:'rgb(41, 42, 44)',Black:'rgb(0, 0, 0)'}[theme]
      await p.waitForFunction(expected=>getComputedStyle(document.body).backgroundColor===expected,bg)
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),p.url())
    }
    const visit=async path=>{await p.goto(origin+path);await p.locator('main h1:visible').first().waitFor()}
    await visit('/studio/settings')
    await verify('Light')
    await p.emulateMedia({colorScheme:'dark'})
    await verify('Charcoal')
    for(const theme of ['Black','Charcoal','Light']){
      await visit('/studio/settings')
      await p.getByText('Appearance',{exact:true}).click()
      await p.getByText(theme,{exact:true}).click()
      await p.reload();await p.getByText('Appearance',{exact:true}).click()
      await p.getByRole('radio',{name:theme,checked:true}).waitFor({state:'attached'})
      await verify(theme)
      for(const el of [p.locator('.settings-group details[open] > summary'),p.locator('.theme-picker input:checked + span')]){
        assert.deepEqual(await el.evaluate(node=>[getComputedStyle(node).backgroundColor,getComputedStyle(node).color]),['rgb(25, 48, 91)','rgb(255, 255, 255)'])
      }
      for(const route of ['train','flow','notes','read','tools','track','settings']){
        await visit('/studio/'+route)
        await verify(theme)
        if(route!=='settings')assert(!/gemini/i.test(await p.locator('body').innerText()),route)
        if(route==='train')await p.waitForFunction(()=>!document.querySelector('.drill-sheet > button').disabled)
        if(process.env.FLOWT_CAPTURE)await p.screenshot({path:'../'+route+theme+'.png'})
        if(route==='tools'){
          const top=p.getByRole('region',{name:'Featured tool'})
          const pick=theme==='Black'?'Hyperbound':'Simmie AI'
          await p.getByRole('button',{name:pick,exact:true}).click()
          await top.getByRole('link',{name:'Open '+pick}).waitFor()
          await p.waitForFunction(()=>document.querySelector('.tools-next').getBoundingClientRect().top<110)
          await p.reload()
          await top.getByRole('link',{name:'Open '+pick}).waitFor()
          assert.equal(await p.locator('.tool-list article').count(),11)
        }
        if(route==='train'){
          await p.getByText('All exercises',{exact:false}).first().click()
          await p.locator('#train-skill').selectOption('negotiation')
          await p.locator('#train-exercise').selectOption({index:1})
          await p.locator('.drill-label').click()
          await p.getByRole('group',{name:'Exercise difficulty'}).waitFor()
          await verify(theme)
        }
      }
      console.log(theme,'all studio pages, selection and reload passed')
    }
    await p.getByText('Appearance',{exact:true}).click()
    await p.getByText('System',{exact:true}).click()
    await verify('Charcoal')
    await p.emulateMedia({colorScheme:'light'})
    await verify('Light')
    console.log('System changes passed')
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server?.kill())
