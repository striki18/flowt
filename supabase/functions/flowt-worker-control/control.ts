type WorkerState = 'stopped' | 'starting' | 'ready' | 'stopping' | 'unavailable' | 'unreachable'

const controlHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, apikey, x-flowt-worker-control',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
}

function respond(value: { state: WorkerState } | { error: string }, status = 200) {
  return Response.json(value, { status, headers: controlHeaders })
}

async function matches(supplied: string | null, expected: string) {
  if (expected.length < 32 || supplied?.length !== expected.length) return false
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encoder.encode(expected), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
  const message = encoder.encode('flowt-worker-control')
  const signature = await crypto.subtle.sign('HMAC', key, message)
  const candidate = await crypto.subtle.importKey('raw', encoder.encode(supplied), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  return crypto.subtle.verify('HMAC', candidate, signature, message)
}

export function workerControl(env: (name: string) => string, request = fetch) {
  return async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: controlHeaders })
    if (req.method !== 'POST') return respond({ error: 'Use POST.' }, 405)
    if (!await matches(req.headers.get('x-flowt-worker-control'), env('FLOWT_WORKER_CONTROL_KEY'))) {
      return respond({ error: 'Worker access denied.' }, 401)
    }

    const name = env('FLOWT_CODESPACE_NAME')
    const token = env('FLOWT_CODESPACE_TOKEN')
    if (!/^[a-z0-9-]{1,120}$/.test(name) || !token) return respond({ error: 'Worker controls are not configured.' }, 503)
    const url = 'https://api.github.com/user/codespaces/' + name
    const github = (path = '', method = 'GET') => request(url + path, {
      method,
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    })

    try {
      const body = await req.text()
      const action = body.length <= 100 ? JSON.parse(body)?.action : undefined
      if (!['status', 'start', 'stop'].includes(action)) return respond({ error: 'Unknown worker action.' }, 400)
      const lookup = await github()
      if (!lookup.ok) return respond({ error: 'Could not check Codespace status.' }, 502)
      const { state } = await lookup.json()
      if (action === 'start' && ['Shutdown', 'Archived'].includes(state)) {
        const start = await github('/start', 'POST')
        if (start.status === 402) return respond({ error: 'GitHub blocked usage. Check your free Codespaces allowance.' }, 402)
        return start.ok || start.status === 409
          ? respond({ state: 'starting' })
          : respond({ error: 'GitHub could not start the worker.' }, 502)
      }
      if (action === 'stop' && ['Available', 'Starting', 'Queued', 'Provisioning'].includes(state)) {
        const stop = await github('/stop', 'POST')
        return stop.ok
          ? respond({ state: 'stopping' })
          : respond({ error: 'GitHub could not stop the worker.' }, 502)
      }
      if (['Shutdown', 'Archived'].includes(state)) return respond({ state: 'stopped' })
      if (state === 'ShuttingDown') return respond({ state: 'stopping' })
      if (['Queued', 'Provisioning', 'Starting', 'Rebuilding', 'Updating'].includes(state)) return respond({ state: 'starting' })
      if (state !== 'Available') return respond({ state: 'unavailable' })
      const healthUrl = new URL(env('FLOWT_WORKER_HEALTH_URL') || 'https://' + name + '-8080.app.github.dev/healthz')
      if (healthUrl.protocol !== 'https:' || healthUrl.username || healthUrl.password) {
        return respond({ error: 'Worker health URL must use HTTPS.' }, 503)
      }
      const health = await request(healthUrl.href, {
        ...(env('SUPABASE_URL') && healthUrl.origin === new URL(env('SUPABASE_URL')).origin &&
          healthUrl.pathname === '/functions/v1/flowt-speech-relay/healthz' && env('FLOWT_RELAY_BACKEND_TOKEN') ? {
          headers: { Authorization: 'Bearer ' + env('FLOWT_RELAY_BACKEND_TOKEN') },
        } : {}),
        signal: AbortSignal.timeout(5000),
        redirect: 'manual',
      }).catch(() => undefined)
      if (health && health.status === 200 && (await health.text()) === '') return respond({ state: 'ready' })
      return respond({ state: 'unreachable' })
    } catch (error) {
      if (error instanceof SyntaxError) return respond({ error: 'Invalid request.' }, 400)
      return respond({ error: 'Could not reach the speech worker controls.' }, 502)
    }
  }
}
