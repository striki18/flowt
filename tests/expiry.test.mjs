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
