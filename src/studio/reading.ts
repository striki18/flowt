// Parse text only. Never render embedded objects or execute document scripts.
export async function extractReading(file:File,cover?:(url:string)=>void, author?:(name:string)=>void) {
  if(file.size>20*1024*1024)throw new Error('Choose a file under 20 MB.')
  let body=''
  if(/\.epub$/i.test(file.name))body=await (await import('./epub')).epub(file,cover,author)
  else if(/\.(txt|md)$/i.test(file.name))body=(await file.text()).trim()
  else if(/\.pdf$/i.test(file.name)){
    const pdf=await import('pdfjs-dist')
    pdf.GlobalWorkerOptions.workerSrc=new URL('pdfjs-dist/build/pdf.worker.min.mjs',import.meta.url).href
    const task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),useWorkerFetch:false,disableFontFace:true})
    try{
      const doc=await task.promise
      if(author){
        const meta=await doc.getMetadata().catch(()=>null)
        const name=(meta?.info as {Author?:unknown})?.Author
        if(typeof name==="string")author(name.trim())
      }
      if(doc.numPages>400)throw new Error('Choose a shorter document of up to 400 pages.')
      const pages:string[]=[]
      for(let n=1;n<=doc.numPages;n++){
        const page=await doc.getPage(n)
        if(n===1&&cover){
          try{
            const viewport=page.getViewport({scale:340/page.getViewport({scale:1}).width})
            if(viewport.height<=720){
              const canvas=document.createElement('canvas')
              canvas.width=340;canvas.height=viewport.height
              await page.render({canvas,viewport}).promise
              cover(canvas.toDataURL('image/jpeg',.8))
            }
          }catch{/* A preview is optional. */}
        }
        const content=await page.getTextContent()
        const text=content.items.map(part=>'str' in part?part.str+(part.hasEOL?'\n':' '):'').join('').trim()
        if(text)pages.push('Page '+n+'\n'+text)
        page.cleanup()
      }
      body=pages.join('\n\n')
    }finally{await task.destroy()}
  }else throw new Error('Choose a PDF, EPUB, TXT or Markdown file.')
  if(!body && /\.pdf$/i.test(file.name))throw new Error('No selectable text found. For scanned pages, use text recognition (OCR) to create a searchable PDF, then import it again.')
  if(!body)throw new Error('No readable text found. Choose a file with text.')
  if(body.length>3000000)throw new Error('Choose a shorter excerpt under 3 million characters.')
  return body
}
