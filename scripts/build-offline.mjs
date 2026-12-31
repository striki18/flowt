import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join, posix } from 'node:path'
const root = 'dist'
async function walk(dir) {
  const entries = await readdir(join(root, dir), { withFileTypes: true })
  const nested = await Promise.all(entries.map(e => e.isDirectory() ? walk(posix.join(dir,e.name)) : posix.join(dir,e.name)))
  return nested.flat()
}
const files = (await walk('')).filter(p => p === 'flowt-mic.js' || p === 'index.html' || (p.startsWith('assets/') && !p.startsWith('assets/ort-wasm-')) || p.startsWith('voice-samples/') || p.endsWith('.jsep.mjs') || p === 'manifest.webmanifest' || p === 'flowt-icon.svg').sort()
const hash = createHash('sha256').update('root-shell-v4')
for (const file of files) hash.update(file).update(await readFile(join(root,file)))
const cache = 'flowt-shell-' + hash.digest('hex').slice(0,16)
const urls = files.map(p => p === 'index.html' ? '/' : '/' + p.replaceAll('\\','/'))
await writeFile(join(root,'sw.js'), `
const CACHE = ${JSON.stringify(cache)};
const FILES = ${JSON.stringify(urls)};
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES.map(path => new Request(path, {cache:"reload"})));
    // A missing hashed asset can return the SPA HTML with status 200 during rollout.
    const html = await (await cache.match('/', {ignoreVary:true})).text();
    for (const path of FILES.filter(path => path.endsWith('.js') || path.endsWith('.css'))) {
      const asset = await cache.match(path, {ignoreVary:true});
      const type = asset?.headers.get('content-type') || '';
      if (!type.includes(path.endsWith('.js') ? 'javascript' : 'text/css') ||
          (path.startsWith('/assets/index-') && !html.includes(path))) {
        throw new Error('Incomplete offline build');
      }
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('flowt-shell-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('notificationclick', event => {
  if(!event.notification.data?.tasks)return;
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/studio/notes?tasks=1'));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method==='POST' && url.origin===self.location.origin && url.pathname==='/studio/notes/share') {
    event.respondWith((async()=>{
      const back = fragment => Response.redirect(url.origin+'/studio/notes#'+fragment,303);
      try{
        const form=await request.formData();
        const files=form.getAll('book');
        if(files.length>1 || files.some(file=>!(file instanceof File)||file.size>20971520))return back('share-size');
        const pending=await caches.open('flowt-share-v1');
        const id=crypto.randomUUID();
        for(const key of await pending.keys()){
          const old=await pending.match(key);
          if(old && Number(old.headers.get('x-created'))<Date.now()-3600000)await pending.delete(key);
        }
        await pending.put('/shared/'+id,new Response(form,{headers:{'x-created':String(Date.now())}}));
        return back('share-'+id);
      }catch{return back('share-error')}
    })());
    return;
  }
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const online = await fetch(request, {cache:'no-store', signal:AbortSignal.timeout(5000)});
        if (online.ok && online.headers.get('content-type')?.includes('text/html')) return online;
      } catch {}
      return await caches.match('/', {cacheName:CACHE, ignoreVary:true}) || fetch(request);
    })());
  } else if (url.pathname.startsWith('/dictionary/v1/')) {
    event.respondWith(caches.open(CACHE).then(async cache => {
      const saved = await cache.match(request);
      if (saved) return saved;
      const fresh = await fetch(request);
      if (fresh.ok && !fresh.headers.get('content-type')?.includes('text/html')) {
        await cache.put(request, fresh.clone()).catch(()=>{});
      }
      return fresh;
    }));
  } else if (FILES.includes(url.pathname) && !url.search) {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(request, { ignoreVary: true })).catch(() => undefined).then(response => response || fetch(request)));
  }
});
`)
