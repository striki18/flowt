const {chromium}=require('playwright')
const assert=require('node:assert/strict')
function samplePdf(){
 const pages=10
 const ids=Array.from({length:pages},(_,i)=>4+i*2)
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids ['+ids.map(id=>id+' 0 R').join(' ')+'] /Count '+pages+' >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
 for(const id of ids){
   const stream='BT /F1 12 Tf 30 740 Td '+Array.from({length:28},(_,i)=>'(An example '+id+' paragraph '+i+' about a walk through the hills and down to the lake.) Tj 0 -19 Td').join(' ')+' ET'
   objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 620 800] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(id+1)+' 0 R >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream')
 }
 let pdf='%PDF-1.4\n'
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
 const server=process.env.FLOWT_ORIGIN?null:await (await import('vite')).preview({preview:{host:'127.0.0.1',port:5373}})
 const origin=process.env.FLOWT_ORIGIN||'http://127.0.0.1:5373'
 const browser=await chromium.launch()
 let snapshot={revision:'1',payload:{}}
 const sessions=[]
 try{
  async function device(width){
    const page=await browser.newPage({viewport:{width,height:844},serviceWorkers:'block'})
    page.setDefaultTimeout(12000)
    page.on('pageerror',e=>console.log(e.message))
    await page.route('**/functions/v1/flowt-api',async r=>{
      const data=r.request().postDataJSON()
      if(data.action==='sync'){
        assert.equal(r.request().headers()['x-flowt-demo'],'fixture')
        if(data.payload){
          assert.equal(snapshot.revision,data.revision)
          snapshot={revision:String(+snapshot.revision+1),payload:data.payload}
        }
        return r.fulfill({json:snapshot})
      }
      return r.fulfill({json:{workspace:{sessions,used:{},settings:{accent:'uk',record:true,reminder:false,time:'18:00',readAloud:true}}}})
    })
    await page.goto(origin+'/studio/settings')
    await page.getByRole('button',{name:'Sign in',exact:true}).click()
    await page.getByLabel('Email or username').fill('v')
    await page.getByLabel('Password',{exact:true}).fill('fixture')
    const synced=page.waitForResponse(async res=>res.url().includes('/functions/v1/flowt-api')&&res.request().postDataJSON()?.action==='sync'&&await page.evaluate(()=>localStorage.getItem('flowt.profile')==='shared').catch(()=>false))
    await page.getByRole('button',{name:'Continue',exact:true}).click()
    await page.getByText('Sign out',{exact:true}).waitFor()
    await synced
    await page.getByRole('button',{name:'Sync now'}).click()
    await page.waitForEvent('load')
    return page
  }
  const p=await device(390)
  await p.goto(origin+'/studio/read')
  await p.locator('input[type=file]').first().setInputFiles({name:'Mountains.pdf',mimeType:'application/pdf',buffer:samplePdf()})
  await p.locator('.book-feature h2').waitFor()
  const next=p.getByRole('button',{name:'Next passage',exact:true})
  await next.click()
  await p.locator('[data-active-passage][data-passage="1"]').waitFor()
  await p.getByRole('button',{name:'Bookmark',exact:true}).click()
  await p.getByRole('link',{name:'Settings',exact:true}).first().click()
  await p.getByRole('button',{name:'Sync now'}).click()
  await p.waitForEvent('load')
  const book=JSON.parse(Object.entries(snapshot.payload).find(([k])=>k.startsWith('book:'))[1])
  assert(book.content.join(' ').includes('An example'))
  assert.deepEqual(book.marks,[book.page])
  const laptop=await device(1280)
  await laptop.goto(origin+'/studio/read')
  await laptop.locator('.book-feature h2').filter({hasText:/Mountains/}).waitFor()
  await laptop.locator('[data-active-passage][data-passage="'+book.page+'"]').waitFor()
  await laptop.getByRole('button',{name:/Unmark/i}).first().waitFor()
  console.log('PDF and bookmark restored on second profile at passage',book.page+1)
 }finally{await browser.close();server?.httpServer.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
