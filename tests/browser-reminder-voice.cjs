const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:process.env.FLOWT_BROWSER,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
 try{
  const page=await browser.newPage({viewport:{width:360,height:800},hasTouch:true,serviceWorkers:'block'})
  page.setDefaultTimeout(9000)
  const origin=process.env.FLOWT_ORIGIN||'http://127.0.0.1:5398'
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  let transcript='Remind me tomorrow at six thirty p.m. to pick up my book.'
  let uploads=0
  await page.route('**/*',r=>{
   if(r.request().url().startsWith(origin+'/'))return r.continue()
   if(r.request().postDataBuffer()?.includes('transcribeNote'))uploads++
   return r.abort()
  })
  await page.addInitScript(()=>{
    window.CapacitorCustomPlatform={name:'android'}
    window.Capacitor={PluginHeaders:[{name:'DropSpeech',methods:[{name:'decode',rtype:'promise'}]}],
      nativePromise:async(name,method,packet)=>{
        if(name!=='DropSpeech')return {}
        if(!packet.last)return {text:''}
        if(!window.clockTest)return {text:window.mockSpeech}
        const text=packet.commandOnly?'[unk]':packet.timeOnly?'[unk] tomorrow at five pm [unk]':window.mockSpeech
        return {text,words:text.split(' ').map((word,i)=>({word,start:i*.06,end:i*.06+.04,conf:packet.timeOnly?.95:.62}))}
      }}
  })
  await page.goto(origin+'/studio/notes')
  await page.getByLabel('Capture a memory').waitFor()
  await page.evaluate(t=>window.mockSpeech=t,transcript)
  await page.context().setOffline(true)
  const touch=await page.context().newCDPSession(page)
  const press=async cancel=>{
    const box=await page.getByRole('button',{name:'Speak',exact:true}).boundingBox()
    const x=box.x+box.width/2,y=box.y+box.height/2
    const event=(type,points)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:points})
    await event('touchStart',[{x,y}])
    await page.getByLabel('Stop recording').waitFor()
    await page.waitForTimeout(550)
    if(cancel)await event('touchMove',[{x:x-90,y}])
    await event('touchEnd',[])
  }
  await press(true)
  await page.getByText('Recording cancelled.').waitFor()
  assert.equal(await page.getByRole('group',{name:'Reminder suggestion'}).count(),0)
  await press(false)
  await page.getByRole('group',{name:'Reminder suggestion'}).waitFor()
  assert.equal(await page.getByLabel('Reminder date and time').count(),0)
  await click('Confirm')
  await page.getByLabel('Scheduled reminder').waitFor()
  await click('Tasks')
  await click('Scheduled reminder')
  assert.match(await page.getByLabel('Reminder date and time').inputValue(),/T18:30$/)
  await click('Dismiss')
  await click('All')
  await page.evaluate(()=>window.mockSpeech='Buy groceries.')
  await click('Speak')
  await page.waitForTimeout(850)
  await click('Stop recording')
  await page.getByRole('checkbox',{name:/groceries/i}).waitFor()
  await click('Tasks')
  assert.equal(await page.locator('[data-task=open]').count(),2)
  assert.equal(uploads,0)
  await click('All')
  await page.evaluate(()=>window.mockSpeech='Remind me to call the library.')
  await press(false)
  await page.getByLabel('Unsaved voice transcript').fill('Remind me tomorrow at seven pm to call the library.')
  await click('Continue')
  await page.getByRole('group',{name:'Reminder suggestion'}).waitFor()
  await page.getByRole('group',{name:'Reminder suggestion'}).getByRole('button',{name:'Dismiss',exact:true}).click()
  assert.equal(await page.getByLabel('Scheduled reminder').count(),1)
  console.log('Unclear reminder supports transcript editing and dismissal')
  await page.evaluate(()=>{window.mockSpeech='also remind me to call the library at five pm';window.clockTest=true})
  await press(false)
  const suggestion=page.getByRole('group',{name:'Reminder suggestion'})
  await suggestion.waitFor()
  await suggestion.getByRole('button',{name:'Change time'}).click()
  assert.match(await suggestion.getByLabel('Reminder date and time').inputValue(),/T17:00$/)
  await suggestion.getByRole('button',{name:'Dismiss'}).click()
  assert.equal(await page.getByLabel('Scheduled reminder').count(),1)
  console.log('Recovered reminder asks for confirmation directly')
  for(const [text,clock] of [
    ['remind me to cancel chatgpt on jan 12','09:00'],
    ['remin me to cancel before...on jan 12','09:00'],
    ['drop book on wednesday 2 pm','14:00']
  ]){
    const input=page.getByLabel('Capture a memory')
    await input.fill(text)
    await click('Send')
    await page.waitForFunction(()=>document.querySelector('[aria-label="Capture a memory"]')?.value==='')
    const suggestion=page.getByRole('group',{name:'Reminder suggestion'})
    await suggestion.waitFor()
    await suggestion.getByRole('button',{name:'Change time'}).click()
    assert.ok((await suggestion.getByLabel('Reminder date and time').inputValue()).endsWith('T'+clock))
    await suggestion.getByRole('button',{name:'Dismiss'}).click()
    assert.equal(await page.getByLabel('Saved messages').getByText(text,{exact:true}).count(),1)
  }
  console.log('Three typed reminders save on one Send and offer the right time')
  console.log('Voice task with simulated transcription passed')
  assert.equal(uploads,0)
  console.log('Voice recording with simulated transcript: immediate confirmation and 18:30 schedule passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
