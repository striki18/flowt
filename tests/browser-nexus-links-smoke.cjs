// Run after npm run build with node tests/browser-nexus-links-smoke.cjs.
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const path = require('node:path')
const { chromium } = require('playwright')

const port = Number(process.env.FLOWT_TEST_PORT || 4182)
const origin = 'http://127.0.0.1:' + port
const pages = 'https://pages.invalid'

async function run() {
  const server = spawn(process.execPath, [path.join(__dirname, '../node_modules/vite/bin/vite.js'),
    'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' })
  let browser
  try {
    for (let attempt = 0; attempt < 40; attempt++) {
      if (server.exitCode !== null) throw new Error('Preview server failed.')
      if (await fetch(origin).then(response => response.ok).catch(() => false)) break
      if (attempt === 39) throw new Error('Preview server did not start.')
      await new Promise(resolve => setTimeout(resolve, 250))
    }
    const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
    browser = await chromium.launch({ executablePath })
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const article = `<!doctype html><head><title>Glacial Science</title>
      <meta name="description" content="A field study of alpine glaciers">
      <script src="/subresource"></script></head>
      <body><nav>Ignore navigation</nav><article><h1>Glacial Science</h1>
      <p>Permafrost near the ridge is changing. Researchers surveyed the valley every summer for ten years.</p>
      <p hidden>Ignore hidden content</p><img src="/subresource"><iframe src="/subresource"></iframe>
      <script>window.untrustedArticleRan = true</script></article></body>`
    const fixtures = {
      '/denied': { status: 403 },
      '/login': { body: '<title>Sign in</title><form><input type="password"></form>' },
      '/redirect': { status: 302, location: pages + '/subresource' },
      '/missing': { status: 404 },
      '/non-html': { mime: 'application/pdf' },
      '/oversize': { body: 'x'.repeat(1024 * 1024 + 1) },
      '/metadata': { body: '<meta property="og:title" content="Metadata alone"><meta property="og:description" content="An uncluttered description">' },
    }
    const external = []
    const articleStarted = Promise.withResolvers()
    const releaseArticle = Promise.withResolvers()
    const timeoutStarted = Promise.withResolvers()
    const releaseTimeout = Promise.withResolvers()
    const deleteStarted = Promise.withResolvers()
    const releaseDeleted = Promise.withResolvers()
    let refreshWithoutArticle = false
    await context.route('**/*', async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin === origin) return route.continue()
      if (url.origin !== pages) return route.abort()
      external.push(url.pathname)
      if (url.pathname === '/cors') return route.abort('blockedbyresponse')
      const fixture = fixtures[url.pathname] ?? {}
      const headers = {}
      headers['access-control-allow-origin'] = '*'
      if (fixture.location) headers.location = fixture.location
      if (url.pathname === '/article') {
        const requestHeaders = await request.allHeaders()
        assert.equal(requestHeaders.cookie, undefined)
        assert.equal(requestHeaders.referer, undefined)
        assert.equal(url.hash, '')
        articleStarted.resolve()
        await releaseArticle.promise
      }
      if (url.pathname === '/deleted') {
        deleteStarted.resolve()
        await releaseDeleted.promise
      }
      if (url.pathname === '/timeout') {
        timeoutStarted.resolve()
        await releaseTimeout.promise
        return route.abort().catch(() => {})
      }
      const body = url.pathname === '/article' && refreshWithoutArticle ? '<title>Details only</title>' : fixture.body ?? article
      await route.fulfill({ status: fixture.status ?? 200, contentType: fixture.mime ?? 'text/html', headers, body })
    })
    await context.addCookies([{ name: 'mock-session', value: 'test', url: pages }])
    const page = await context.newPage()
    page.setDefaultTimeout(7000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(origin + '/studio/notes')
    const button = name => page.getByRole('button', { name, exact: typeof name === 'string' })
    const capture = page.getByRole('textbox', { name: 'Capture a memory' })
    const search = page.getByRole('searchbox', { name: 'Search all memories' })
    async function saveUrl(url) {
      await button('Library').click()
      await capture.fill(url)
      await button('Send').click()
      await page.getByRole('button',{name:new RegExp(url.split('/').pop().split('#')[0])}).last().click()
      await page.getByRole('link', { name: url, exact: true }).waitFor()
    }
    await button('Import / export').click()
    await page.getByLabel('Import bookmarks or Notes backup').setInputFiles({
      name: 'bookmarks.html', mimeType: 'text/html', buffer: Buffer.from(`<a href="${pages}/metadata">Saved bookmark</a>`),
    })
    await page.getByText('1 bookmarks imported.').waitFor()
    assert.deepEqual(external, [])
    await button(/Saved bookmark/).click()
    await button('Save page text').click()
    await page.getByText('Page details saved. No readable article text was found.').waitFor()
    await page.getByText('Saved page copy', { exact: true }).click()
    await page.getByText('An uncluttered description', { exact: true }).waitFor()

    await saveUrl(pages + '/article#reference')
    assert.deepEqual(external, ['/metadata'])
    await button('Save page text').click()
    await articleStarted.promise
    const editor = page.getByRole('textbox', { name: 'Memory body' })
    await editor.fill('My personal annotation')
    await page.getByText('link · Saved locally', { exact: true }).waitFor()
    releaseArticle.resolve()
    await page.getByText('Page text saved on this device.').waitFor()
    assert.equal(await editor.inputValue(), 'My personal annotation')
    await page.getByText('Saved page copy', { exact: true }).click()
    await page.getByText('Glacial Science', { exact: true }).waitFor()
    await page.getByText('A field study of alpine glaciers', { exact: true }).waitFor()
    assert.equal(await page.getByText(/Ignore hidden content|Ignore navigation/).count(), 0)
    assert.equal(await page.evaluate(() => window.untrustedArticleRan), undefined)

    refreshWithoutArticle = true
    await button('Refresh page text').click()
    await page.getByText(/previous copy is still saved/).waitFor()
    await page.reload()
    await button(/My personal annotation/).waitFor()
    await context.setOffline(true)
    await button('Search').click()
    const beforeSearch = external.length
    for (const query of ['Glacial Science', 'alpine field', 'permafrost valley']) {
      await search.fill(query)
      await button(/My personal annotation/).waitFor()
    }
    assert.equal(external.length, beforeSearch)
    await context.setOffline(false)
    await search.clear()

    const failures = {
      '/cors': /site may block browser access/,
      '/denied': /requires access/,
      '/login': /requires access/,
      '/redirect': /site may block browser access/,
      '/missing': /page is unavailable/,
      '/non-html': /does not return an HTML page/,
      '/oversize': /too large/,
    }
    for (const [endpoint, message] of Object.entries(failures)) {
      const url = pages + endpoint
      await saveUrl(url)
      await button('Save page text').click()
      await page.getByRole('status').filter({ hasText: message }).waitFor().catch(async error => {
        throw new Error(endpoint + ': ' + (await page.getByRole('status').allTextContents()).join(' · '), { cause: error })
      })
      assert.equal(await page.getByRole('link', { name: url, exact: true }).count(), 1)
      assert.equal(await page.getByText('Saved page copy', { exact: true }).count(), 0)
    }
    await saveUrl(pages + '/deleted')
    const deletedItem = button(/pages\.invalid.*\/deleted/)
    await button('Save page text').click()
    await deleteStarted.promise
    page.once('dialog', dialog => void dialog.accept())
    await button('Delete').click()
    await deletedItem.waitFor({ state: 'detached' })
    releaseDeleted.resolve()
    await button(/My personal annotation/).click()
    await button('Refresh page text').waitFor()
    await page.locator('button:enabled').filter({ hasText: /^Refresh page text$/ }).waitFor()
    assert.equal(await deletedItem.count(), 0)
    await saveUrl(pages + '/timeout')
    await page.clock.install()
    await button('Save page text').click()
    await timeoutStarted.promise
    await page.clock.fastForward(8500)
    await page.getByText('The page took too long to read.').waitFor()
    releaseTimeout.resolve()
    assert(!external.includes('/subresource'), 'Untrusted subresources and redirect targets must not load')
    assert.deepEqual(errors, [])
    console.log('Notes browser checks passed for safe extraction, offline search and failure recovery.')
  } finally {
    await browser?.close()
    server.kill()
  }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
