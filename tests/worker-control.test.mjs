import assert from 'node:assert/strict'
import test from 'node:test'
import { workerControl } from '../supabase/functions/flowt-worker-control/control.ts'

const accessKey = 'a'.repeat(64)
const settings = {
  FLOWT_WORKER_CONTROL_KEY: accessKey,
  FLOWT_CODESPACE_NAME: 'flowt-test',
  FLOWT_CODESPACE_TOKEN: 'synthetic-github-token',
}
const req = (action, key = accessKey) => new Request('https://example.test', {
  method: 'POST',
  headers: { 'x-flowt-worker-control': key },
  body: JSON.stringify({ action }),
})

test('worker controls reject unknown callers before accessing GitHub', async () => {
  const handle = workerControl(name => settings[name], () => assert.fail('Unexpected remote request'))
  assert.equal((await handle(req('start', 'b'.repeat(64)))).status, 401)
  assert.equal((await handle(req('delete'))).status, 400)
})

test('worker controls start only the configured instance and surface blocked usage', async () => {
  let status = 200
  const handle = workerControl(name => settings[name], async (url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer synthetic-github-token')
    if (options.method === 'GET') return Response.json({ state: 'Shutdown' })
    assert.equal(url, 'https://api.github.com/user/codespaces/flowt-test/start')
    return new Response(null, { status })
  })
  assert.deepEqual(await (await handle(req('start'))).json(), { state: 'starting' })
  status = 402
  assert.equal((await handle(req('start'))).status, 402)
})

test('worker is ready only after its HTTPS health check, and can stop on request', async () => {
  let health = new Response('<html>Sign in</html>')
  const handle = workerControl(name => settings[name], async (url, options) => {
    if (url === 'https://flowt-test-8080.app.github.dev/healthz') {
      assert.equal(options.headers, undefined)
      return health
    }
    if (options.method === 'GET') return Response.json({ state: 'Available' })
    assert.equal(url, 'https://api.github.com/user/codespaces/flowt-test/stop')
    return new Response(null, { status: 200 })
  })
  assert.deepEqual(await (await handle(req('status'))).json(), { state: 'unreachable' })
  health = new Response(null, { status: 200 })
  assert.deepEqual(await (await handle(req('status'))).json(), { state: 'ready' })
  assert.deepEqual(await (await handle(req('stop'))).json(), { state: 'stopping' })
})

test('a stable HTTPS health address can replace the development port', async () => {
  const config = { ...settings, FLOWT_WORKER_HEALTH_URL: 'https://speech.example.test/healthz' }
  const handle = workerControl(name => config[name], async (url, options) => {
    if (url.startsWith('https://api.github.com/')) return Response.json({ state: 'Available' })
    assert.equal(url, config.FLOWT_WORKER_HEALTH_URL)
    assert.equal(options.headers, undefined)
    return new Response(null, { status: 200 })
  })
  assert.deepEqual(await (await handle(req('status'))).json(), { state: 'ready' })
  config.FLOWT_WORKER_HEALTH_URL = 'http://speech.example.test/healthz'
  assert.equal((await handle(req('status'))).status, 503)
})

test('the backend key goes only to the same-project relay health route', async () => {
  const project = 'https://flowt.example.test'
  const config = {
    ...settings,
    SUPABASE_URL: project,
    FLOWT_WORKER_HEALTH_URL: project + '/functions/v1/flowt-speech-relay/healthz',
    FLOWT_RELAY_BACKEND_TOKEN: 'synthetic-relay-key',
  }
  const handle = workerControl(name => config[name], async (url, options) => {
    if (url.startsWith('https://api.github.com/')) return Response.json({ state: 'Available' })
    assert.equal(options.headers?.Authorization,
      url.startsWith(project) ? 'Bearer synthetic-relay-key' : undefined)
    return new Response(null, { status: 200 })
  })
  assert.deepEqual(await (await handle(req('status'))).json(), { state: 'ready' })
  config.FLOWT_WORKER_HEALTH_URL = 'https://unrelated.example.test/healthz'
  assert.deepEqual(await (await handle(req('status'))).json(), { state: 'ready' })
})
