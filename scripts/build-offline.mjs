import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join, posix } from 'node:path'
const root = 'dist'
async function walk(dir) {
  const entries = await readdir(join(root, dir), { withFileTypes: true })
  const nested = await Promise.all(entries.map(e => e.isDirectory() ? walk(posix.join(dir,e.name)) : posix.join(dir,e.name)))
  return nested.flat()
}
const files = (await walk('')).filter(p => p === 'flowt-mic.js' || p === 'index.html' || p.startsWith('assets/') || p === 'manifest.webmanifest' || p === 'flowt-icon.svg').sort()
const hash = createHash('sha256').update('root-shell-v2')
for (const file of files) hash.update(file).update(await readFile(join(root,file)))
const cache = 'flowt-shell-' + hash.digest('hex').slice(0,16)
const urls = files.map(p => p === 'index.html' ? '/' : '/' + p.replaceAll('\\','/'))
await writeFile(join(root,'sw.js'), `
const CACHE = ${JSON.stringify(cache)};
const FILES = ${JSON.stringify(urls)};
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('flowt-shell-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(caches.open(CACHE).then(cache => cache.match('/', { ignoreVary: true })).then(response => response || fetch(request)));
  } else if (FILES.includes(url.pathname) && !url.search) {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(request, { ignoreVary: true })).then(response => response || fetch(request)));
  }
});
`)
