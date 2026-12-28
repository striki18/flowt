// Only the scheduled job can request cleanup. No client-provided paths or dates.
import { createClient } from 'npm:@supabase/supabase-js@2'
Deno.serve(async req => {
  const token = req.headers.get('x-flowt-job')
  if(req.method !== 'POST' || !token || token.length !== 72) return new Response(null,{status:403})
  const db = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}})
  const {data:allowed,error} = await db.rpc('flowt_cleanup_authorized',{candidate:token})
  if(error || allowed !== true) return new Response(null,{status:403})
  const cutoff = new Date(Date.now()-14*86400000).toISOString()
  const {data:rows,error:queryError}=await db.from('flowt_recordings')
    .select('id,object_path,workspace_id,session_id').eq('bucket_id','flowt-recordings')
    .lte('created_at',cutoff).order('created_at').limit(100)
  if(queryError || !rows)return new Response(null,{status:500})
  let removed=0
  for(const row of rows){
    if(!row.object_path.startsWith(row.workspace_id+'/'+row.session_id+'/mic.') || row.object_path.includes('..'))continue
    const storage=await db.storage.from('flowt-recordings').remove([row.object_path])
    if(storage.error)continue
    const deleted=await db.from('flowt_recordings').delete().eq('id',row.id).lte('created_at',cutoff)
    if(!deleted.error)removed++
  }
  return Response.json({removed,eligible:rows.length},{status:removed===rows.length?200:503})
})

