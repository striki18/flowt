import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'

test('scheduled audio expiry authenticates, applies 14 days, retries failed files and preserves history',async()=>{
  const source=await fs.readFile('supabase/functions/flowt-audio-expiry/index.ts','utf8')
  let handler
  const calls=[]
  const storage=[]
  let cutoff
  const db={
    rpc:async(name,{candidate})=>({data:candidate==='x'.repeat(72)}),
    from(name){assert.equal(name,'flowt_recordings');return this},
    select(){return this},eq(k,v){if(k==='id')calls.push(v);return this},
    lte(k,v){cutoff=Date.parse(v);return this},order(){return this},
    limit(){return {data:['fresh','expired','failed'].map((id,i)=>({id,created:Date.now()-i*15*86400000,workspace_id:'w',session_id:id,object_path:'w/'+id+'/mic.webm'})).filter(r=>r.created<=cutoff)}},
    storage:{from(name){assert.equal(name,'flowt-recordings');return this},remove([path]){storage.push(path);return {error:path.includes('failed')}}},
    delete(){return this}
  }
  const code=ts.transpileModule(source.replace(/^import .*$/m,''),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText
  new Function('Deno','createClient',code)({serve:h=>handler=h,env:{get:()=>''}},()=>db)
  const send=t=>handler(new Request('https://example.invalid',{method:'POST',headers:{'x-flowt-job':t}}))
  assert.equal((await send('z'.repeat(72))).status,403)
  assert.equal(storage.length,0)
  const response=await send('x'.repeat(72))
  assert.equal(response.status,503)
  assert(Math.abs(Date.now()-cutoff-14*86400000)<5000)
  assert.deepEqual(calls,['expired'])
  assert.deepEqual(storage,['w/expired/mic.webm','w/failed/mic.webm'])
})

test('practice draft keeps transcript and removes audio at 14 days, including legacy migration',async()=>{
 const source=await fs.readFile('src/studio/practice-drafts.ts','utf8')
 const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
 const {expireDraftAudio}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))
 const row={turns:[{text:'retained'}],audio:new Blob(['original'])}
 assert(expireDraftAudio(row,100))
 assert.equal(row.recordedAt,100)
 assert.equal(expireDraftAudio(row,99+14*86400000),false)
 assert(expireDraftAudio(row,100+14*86400000))
 assert.equal(row.audio,undefined)
 assert.equal(row.turns[0].text,'retained')
})
