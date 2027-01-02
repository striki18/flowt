const env = (name: string) => Deno.env.get(name) || ''
const maxAudio = 8_000_000
const maxWait = 115_000
const idPattern = /^[0-9a-f-]{36}$/
const noStore = { 'Cache-Control': 'no-store' }
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: noStore })

async function rest(path: string, method = 'GET', value?: unknown) {
  const secret = (JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default || env('SUPABASE_SERVICE_ROLE_KEY')) as string
  if (!secret) throw new Error('Missing backend configuration')
  const response = await fetch(env('SUPABASE_URL') + '/rest/v1/' + path, {
    method,
    headers: {
      apikey: secret,
      ...(secret.startsWith('eyJ') ? { Authorization: 'Bearer ' + secret } : {}),
      'Content-Type': 'application/json',
      Prefer: path.startsWith('rpc/') ? 'return=representation' : 'return=minimal',
    },
    body: value === undefined ? undefined : JSON.stringify(value),
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw new Error('Queue request failed with HTTP ' + response.status)
  return response
}

async function authorized(req: Request, name: string) {
  const expected = env(name)
  const supplied = req.headers.get('Authorization') || ''
  if (expected.length < 32 || supplied.length !== expected.length + 7 || !supplied.startsWith('Bearer ')) return false
  const encode = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encode.encode(expected), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const candidate = await crypto.subtle.importKey('raw', encode.encode(supplied.slice(7)), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  const message = encode.encode('flowt-speech-relay')
  return crypto.subtle.verify('HMAC', candidate, await crypto.subtle.sign('HMAC', key, message), message)
}

async function analyse(req: Request) {
  const heartbeat = await rest('flowt_speech_heartbeat?select=seen_at&id=eq.true').then(r => r.json())
  if (!(Date.parse(heartbeat[0]?.seen_at) > Date.now() - 18_000)) return reply({ error: 'Worker is stopped or busy' }, 503)
  const audio = new Uint8Array(await req.arrayBuffer())
  if (!audio.length || audio.length > maxAudio) return reply({ error: 'Recording size invalid' }, 413)
  const id = crypto.randomUUID()
  const row = 'flowt_speech_jobs?id=eq.' + id
  const end = Date.now() + maxWait
  try {
    const encoded = []
    for (let offset = 0; offset < audio.length; offset += 24_576) {
      encoded.push(btoa(String.fromCharCode(...audio.subarray(offset, offset + 24_576))))
    }
    await rest('flowt_speech_jobs', 'POST', { id, audio: encoded.join('') })
    while (!req.signal.aborted && Date.now() < end) {
      const rows = await rest(row + '&select=result').then(r => r.json())
      if (rows[0]?.result) {
        const result = rows[0].result
        return result.error ? reply({ error: 'Recording analysis unavailable' }, 422) : reply(result)
      }
      await new Promise(resolve => setTimeout(resolve, 900))
    }
    return reply({ error: 'Recording analysis timed out' }, 504)
  } finally {
    await rest(row, 'DELETE').catch(() => {})
  }
}

Deno.serve(async req => {
  const path = new URL(req.url).pathname.split('/').pop()
  const worker = path === 'claim' || path === 'result'
  if (!worker && path !== 'analyse' && path !== 'healthz') return reply({ error: 'Unknown route' }, 404)
  if (!await authorized(req, worker ? 'FLOWT_RELAY_WORKER_TOKEN' : 'FLOWT_RELAY_BACKEND_TOKEN')) return reply({ error: 'Access denied' }, 401)
  if (path === 'healthz' && req.method !== 'GET' || path !== 'healthz' && req.method !== 'POST') return reply({ error: 'Invalid method' }, 405)
  try {
    if (path === 'healthz') {
      const rows = await rest('flowt_speech_heartbeat?select=seen_at&id=eq.true').then(r => r.json())
      return new Response(null, { headers: noStore, status: Date.parse(rows[0]?.seen_at) > Date.now() - 18_000 ? 200 : 503 })
    }
    if (path === 'claim') {
      const jobs = await rest('rpc/flowt_claim_speech_job', 'POST', {}).then(r => r.json())
      return reply(jobs[0] || null)
    }
    if (path === 'analyse') return await analyse(req)
    const body = await req.text()
    if (body.length > 3_000_000) return reply({ error: 'Result too large' }, 413)
    const { id, result } = JSON.parse(body)
    if (typeof id !== 'string' || !idPattern.test(id) || !result || typeof result !== 'object') return reply({ error: 'Invalid result' }, 400)
    await rest('flowt_speech_jobs?id=eq.' + id + '&claimed_at=not.is.null&result=is.null', 'PATCH', { audio: null, result })
    return reply({ ok: true })
  } catch (error) {
    console.error('Speech relay', path, error instanceof Error ? error.name : 'unexpected error')
    return reply({ error: 'Speech relay unavailable' }, 502)
  }
})
