// Run after npm run build with node tests/browser-offline.cjs.
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const path = require('node:path')
const { chromium } = require('playwright')

const port = Number(process.env.FLOWT_TEST_PORT || 4183)
const origin = 'http://127.0.0.1:' + port


function samplePdf(){
  let pdf='%PDF-1.4\n'
  const stream='BT /F1 12 Tf 30 180 Td (Synthetic mountain lesson) Tj ET'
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
async function run() {
  const server = process.env.FLOWT_ORIGIN ? null : spawn(process.execPath, [path.join(__dirname, '../node_modules/vite/bin/vite.js'),
    'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' })
  let browser
  try {
    for (let attempt = 0; server && attempt < 40; attempt++) {
      if (server.exitCode !== null) throw new Error('Preview server failed.')
      if (await fetch(origin).then(response => response.ok).catch(() => false)) break
      if (attempt === 39) throw new Error('Preview server did not start.')
      await new Promise(resolve => setTimeout(resolve, 250))
    }
    const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
    browser = await chromium.launch({ executablePath, args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'] })
    const context = await browser.newContext({ permissions:['microphone'], viewport: { width: 390, height: 844 } })
    context.setDefaultTimeout(15000)
    const url = process.env.FLOWT_ORIGIN || origin
    await context.route('**/*', route => new URL(route.request().url()).origin === url ? route.continue() : route.abort())
    let page = await context.newPage()
    await page.goto(url)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, {timeout:45000})
    for (const section of ['train','notes']) {
      const target = page.locator('main:visible a[href="/studio/'+section+'"]:visible')
      const box = await target.boundingBox()
      console.log(section,box)
      assert(box.width === 390 && Math.abs(box.height - 422) < 2)
      await target.click()
      await page.waitForURL('**/studio/'+section)
      if (section === 'train') await page.goto(url)
    }
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    if (!process.env.FLOWT_ORIGIN) {
      const ts = require('typescript')
      const source = require('node:fs').readFileSync(path.join(__dirname, '../src/studio/nexus-voice.ts'), 'utf8')
      const code = ts.transpileModule(source, { compilerOptions: {
        module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022
      }}).outputText
      const results = await page.evaluate(async code => {
        const voice = await import(URL.createObjectURL(new Blob([code], {type:'text/javascript'})))
        const audio = new Blob(['voice'], {type:'audio/webm'})
        const save = (id, age=0) => voice.storePendingVoice({id, audio, createdAt:Date.now()-age})
        await save('old', voice.VOICE_TTL)
        const expired = (await voice.listVoice())[0]
        await save('next')
        await save('second')
        const rejected = await save('next').then(()=>false,()=>true)
        await voice.clearPendingVoice('old')
        const next = (await voice.listVoice()).find(r=>r.id==='next')
        await voice.markTranscribed('second')
        if (!(await voice.listVoice()).some(r=>r.id==='second' && r.transcribed)) throw Error('Missing archive')
        await voice.clearPendingVoice('second')
        await voice.clearPendingVoice('next')
        return [expired, rejected, next.id, await next.audio.text(), (await voice.listVoice())[0]]
      }, code)
      assert.deepEqual(results, [undefined, true, 'next', 'voice', undefined])
      console.log('Audio expiry, overwrite prevention and stale cleanup passed')
    }
    await context.setOffline(true)
    const switchTo = name => page.getByRole('navigation',{name:'Switch workspace'}).getByRole('link',{name,exact:true}).click()
    await switchTo('Flowt')
    await page.waitForURL('**/studio/train')
    await page.getByRole('button',{name:'Rehearse',exact:true}).click()
    await page.getByLabel('Conversation situation').fill('Upcoming manager conversation')
    assert(await page.getByRole('button',{name:'Start live rehearsal'}).isDisabled())
    await page.getByRole('button',{name:'Remix',exact:true}).click()
    await page.getByLabel('Your message or scenario').fill('Explain a red bicycle.')
    await page.getByRole('button',{name:'Next round'}).click()
    await page.getByText(/Round 2 of 6 · Compress/).waitFor()
    await page.getByText('Record this round',{exact:true}).click()
    await page.getByText(/Explain a red bicycle. Speak to/).waitFor()
    await page.getByText('Record this round',{exact:true}).click()
    await page.getByRole('button',{name:'Solo',exact:true}).click()
    await page.getByRole('button',{name:'Record solo'}).click()
    await page.getByRole('button',{name:/Stop solo/}).waitFor()
    await page.waitForTimeout(1300)
    await page.getByRole('button',{name:/Stop solo/}).click()
    await page.getByText('Download recording',{exact:true}).waitFor()
    await page.goto(url+'/studio/track')
    await page.getByText(/Daily workout ·/).click()
    await page.getByLabel('Practice goal').selectOption('Negotiation')
    await page.getByLabel('Programme length').selectOption('30')
    await page.getByLabel('Available minutes').selectOption('5')
    await page.getByRole('button',{name:'Save workout'}).click()
    await page.reload()
    await page.getByText('Daily workout · 5 minutes',{exact:true}).click()
    assert.equal(await page.getByLabel('Practice goal').inputValue(),'Negotiation')
    assert.equal(await page.getByLabel('Programme length').inputValue(),'30')
    await page.getByText(/Active vocabulary/).click()
    await page.getByLabel('Word or phrase').fill('understated')
    await page.getByRole('button',{name:'Add phrase'}).click()
    await page.getByText('Vocabulary saved locally.').waitFor()
    await page.reload()
    await page.getByText('Active vocabulary · 1 due').click()
    await page.getByText('understated',{exact:true}).waitFor()
    await page.getByRole('button',{name:'Retire phrase'}).click()
    await page.getByText('Active vocabulary · 0 due').waitFor()
    await page.getByText('Solo recordings and data downloads',{exact:true}).click()
    await page.getByLabel('Solo playback').waitFor()
    const history=page.waitForEvent('download')
    await page.getByRole('button',{name:'Download history JSON'}).click()
    const archive=JSON.parse(require('node:fs').readFileSync(await (await history).path()))
    assert.equal(archive.solo.length,1)
    const csv=page.waitForEvent('download')
    await page.getByRole('button',{name:'Download history CSV'}).click()
    assert.match(require('node:fs').readFileSync(await (await csv).path(),'utf8'),/"solo".*"unscored",""/)
    console.log('CSV export preserved unscored attempt')
    assert(!('audio' in archive.solo[0]))
    page.once('dialog',d=>d.accept())
    await page.getByRole('button',{name:'Delete solo attempt'}).click()
    await page.getByLabel('Solo playback').waitFor({state:'detached'})
    console.log('Offline solo capture, Track history, archive and deletion passed')
    await page.goto(url+'/studio/settings')
    await page.getByText('Device check',{exact:true}).click()
    await page.getByRole('button',{name:'Check device and microphone'}).click()
    await page.getByLabel('Device check playback').waitFor()
    await page.getByText(/Cached shell · Found/).waitFor()
    console.log('Offline device diagnostics and microphone playback passed')
    await switchTo('Notes')
    const note = 'Offline cedar forest'
    await page.getByLabel('Capture a memory').fill(note)
    await page.getByRole('button',{name:'Save memory'}).click()
    await page.getByRole('button',{name:/Offline cedar/}).first().waitFor()
    await page.close()
    page = await context.newPage()
    await page.goto(url+'/studio/notes')
    await page.getByLabel('Search all memories').fill('cedar')
    await page.getByRole('button',{name:/Offline cedar/}).first().waitFor()
    const button = name => page.getByRole('button',{name,exact:true})
    for (let i=0;i<2;i++){
      await button('Speak').click()
      await button('Stop recording').waitFor()
      await page.waitForTimeout(1200)
      await button('Stop recording').click()
      await button('Download audio').nth(i).waitFor()
    }
    await page.reload()
    await button('Download audio').nth(1).waitFor()
    const download = page.waitForEvent('download')
    await button('Download audio').first().click()
    assert(require('node:fs').statSync(await (await download).path()).size>0)
    page.once('dialog',d=>d.accept())
    await button('Discard audio').first().click()
    await button('Discard audio').nth(1).waitFor({state:'detached'})
    await page.reload()
    await button('Download audio').first().waitFor()
    assert.equal(await button('Download audio').count(),1)
    console.log('Two offline recordings, restart, download and selective removal passed')
    await page.getByLabel('Search all memories').fill('')
    const capture=()=>page.getByLabel('Capture a memory')
    const original='Salary negotiation practice with the recruiter'
    await capture().fill(original)
    await page.reload()
    await capture().waitFor()
    assert.equal(await capture().inputValue(),original)
    await button('Save memory').click()
    await page.getByText('Add reminder',{exact:true}).click()
    await page.getByLabel('Reminder time').fill('next Friday at 3 pm')
    await button('Set reminder').click()
    await button('Add to calendar').waitFor()
    await capture().fill(original)
    await page.getByText(/Already saved/).first().waitFor()
    await capture().fill(original+' tomorrow')
    await page.getByText(/Similar memory/).first().waitFor()
    await button('Save memory').click()
    await button('Graph').click()
    await page.getByLabel('Find a graph memory').fill('compensation')
    await button(original).click()
    await page.getByText(/Shared topics/).first().waitFor()
    await button('Dismiss').click()
    await button('Dismiss').waitFor({state:'detached'})
    await button('Import / export').click()
    const backup=page.waitForEvent('download')
    await button('Download backup').click()
    const buffer=require('node:fs').readFileSync(await (await backup).path())
    const data=JSON.parse(buffer)
    assert(data.items.some(i=>i.remindAt))
    assert(data.edges.some(e=>e.dismissed))
    assert(!buffer.toString().includes('audio/webm'))
    const fresh=await browser.newContext({viewport:{width:360,height:800}})
    await fresh.route('**/*',route=>new URL(route.request().url()).origin===url?route.continue():route.abort())
    const restored=await fresh.newPage()
    restored.setDefaultTimeout(15000)
    await restored.goto(url+'/studio/notes')
    await restored.getByRole('button',{name:'Import / export'}).click()
    await restored.getByLabel('Import bookmarks or Nexus backup').setInputFiles({name:'restore.json',mimeType:'application/json',buffer})
    await restored.getByText(/3 memories restored/).waitFor()
    await restored.getByLabel('Search all memories').fill('compensation')
    await restored.getByRole('button',{name:/Salary negotiation/}).first().waitFor()
    if (!process.env.FLOWT_ORIGIN || process.env.TEST_DRIVE) {
      await fresh.route('https://accounts.google.com/gsi/client',route=>route.fulfill({
        contentType:'application/javascript',
        body:"window.google={accounts:{oauth2:{initTokenClient(c){if(c.scope!=='https://www.googleapis.com/auth/drive.appdata'||c.include_granted_scopes)throw Error('Scope');return {requestAccessToken(){c.callback({access_token:'test-grant',expires_in:3600})}}},revoke(t,cb){cb()}}}}"
      }))
      let saved
      await fresh.route('https://www.googleapis.com/**',async route=>{
        const request=route.request()
        assert.equal(request.headers().authorization,'Bearer test-grant')
        if(request.method()==='POST'){
          const type=request.headers()['content-type']
          assert(type.startsWith('multipart/related; boundary='))
          const parts=request.postData().split('--'+type.split('boundary=')[1])
          assert(parts[1].includes('appDataFolder'))
          saved=JSON.parse(parts[2].split('\r\n\r\n')[1])
          assert.equal(saved.items.length,3)
          assert(!JSON.stringify(saved).includes('test-grant'))
          return route.fulfill({json:{id:'example'}})
        }
        return route.fulfill({json:request.url().includes('alt=media')?saved:{files:[{id:'example',size:'1234',createdTime:new Date().toISOString()}]}})
      })
      const hit=name=>restored.getByRole('button',{name,exact:true}).click()
      await hit('Import / export')
      await restored.getByText('Google Drive backup',{exact:true}).click()
      await restored.getByLabel('Google OAuth web client ID').fill('test.apps.googleusercontent.com')
      await hit('Load Google sign-in')
      await hit('Connect Drive')
      await hit('Back up now')
      await restored.getByText(/New backup saved/).waitFor()
      await hit('Find backups')
      restored.once('dialog',dialog=>dialog.accept())
      await hit('Restore backup')
      await restored.getByText(/Restored 0 memories/).waitFor()
      await hit('Disconnect')
      await restored.getByText(/Drive disconnected/).waitFor()
      console.log('Simulated Drive app-data grant, upload, idempotent restore and disconnect passed')
    }
    for(const term of ['espresso','arabica']){
      await restored.getByLabel('Capture a memory').fill(term+' beans roast grinder')
      await restored.getByRole('button',{name:'Save memory'}).click()
      await restored.getByText('Saved on this device.',{exact:true}).waitFor()
    }
    await restored.getByLabel('Search all memories').fill('espresso')
    await restored.getByRole('button',{name:/arabica beans/}).first().waitFor()
    await restored.getByLabel(/Include related words/).uncheck()
    await restored.getByRole('button',{name:/arabica beans/}).first().waitFor({state:'hidden'})
    assert.equal(await restored.getByRole('button',{name:/espresso beans/}).first().isVisible(),true)
    await restored.getByRole('button',{name:/espresso beans/}).first().click()
    assert.equal(await restored.getByText(/Practise this memory aloud/).count(),0)
    await restored.setViewportSize({width:1280,height:800})
    for(const tab of ['train','flow','tools','track','settings','notes']){
      await restored.goto(url+'/studio/'+tab)
      await restored.getByRole('navigation',{name:'Switch workspace'}).waitFor()
      assert.equal(await restored.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    }
    await restored.getByRole('button',{name:'Import / export'}).click()
    await restored.getByLabel('Import reading material').setInputFiles({name:'mountain.pdf',mimeType:'application/pdf',buffer:samplePdf()})
    await restored.getByText(/Extracted text saved/).waitFor()
    assert.match(await restored.getByLabel('Memory body').inputValue(),/Synthetic mountain lesson/)
    console.log('PDF extraction passed')
    await fresh.close()
    console.log('Desktop studio routes passed')
    await context.setOffline(false)
    await page.evaluate(()=>localStorage.setItem('flowt.gemini-key.v1','fake-test-only'))
    let tries=0
    await context.route('**/functions/v1/flowt-api',route=>{
      if(!route.request().postDataBuffer()?.includes('transcribeNote'))return route.abort()
      tries++
      return route.fulfill(tries===1?{status:503,json:{error:'Simulated outage'}}:{json:{text:'Cedar voice transcript'}})
    })
    await button('Transcribe saved recording').click()
    await page.getByText(/Simulated outage/).waitFor()
    await page.reload()
    await button('Transcribe saved recording').click()
    await page.getByText(/Voice note saved/).waitFor()
    await page.reload()
    await page.getByLabel('Search all memories').fill('transcript')
    await page.getByRole('button',{name:/Cedar voice transcript/}).first().waitFor()
    assert.equal(await button('Transcribe saved recording').count(),0)
    assert.equal(await button('Download audio').count(),1)
    console.log('Transcription outage, retry after reload, retained original and transcript passed')
    console.log('Draft, reminder, duplicates, graph dismissal, JSON restore and related-word search passed')
    console.log('Offline reopen and search passed')
  } finally { await browser?.close(); server?.kill() }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
