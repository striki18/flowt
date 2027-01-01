const scope=(()=>{try{const id=localStorage.getItem("flowt.profile");return id?"."+id:""}catch{return ""}})()
// Guests use the original local store. Signed-in profiles have separate caches.
export type MemoryKind = 'note' | 'link' | 'bookmark'
export const PAGE_TITLE_LIMIT = 300
export const PAGE_DESCRIPTION_LIMIT = 1_000
export const PAGE_ARTICLE_LIMIT = 30_000
export type PageSnapshot = { title: string; description: string; articleText: string; fetchedAt: number }
export type MemoryItem = { id: string; kind: MemoryKind; title: string; body: string; url?: string; createdAt: number; updatedAt: number; topics: string[]; favourite?: boolean; pinned?: boolean; snoozed?: boolean; bookId?: string; legacyCategory?: string; previewImage?:string; pageSnapshot?: PageSnapshot; remindAt?: number; task?: "open" | "done" }
export type MemoryEdge = { id: string; a: string; b: string; manual: boolean; dismissed?: boolean }
export type NexusData = { items: MemoryItem[]; edges: MemoryEdge[] }
const DB_NAME = 'flowt.nexus.v1'
const STORE_ITEMS = 'items', STORE_EDGES = 'edges', STORE_META = 'meta'
const STOP = new Set('about above after again against along also another because before below between could different every first from have into just like more most much only other over same some than that their them there these they this those through under using very what when where which while with would your http https www com page article notes note'.split(' '))
const now = () => Date.now()
export const uid = () => crypto.randomUUID()
const textTokens = (s: string) => [...new Set((s.toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter(w => !STOP.has(w)))].slice(0, 120)
export function topicsFor(item: Pick<MemoryItem, 'title'|'body'|'url'>): string[] {
  const title = textTokens(item.title)
  const body = textTokens(item.body + ' ' + (item.url || ''))
  return [...new Set([...title.slice(0, 8), ...body.slice(0, 12)])].slice(0, 12)
}
export function makeMemory(kind: MemoryKind, body: string, title = '', url?: string): MemoryItem {
  const clean = body.trim()
  const derived = title.trim() || (kind === 'note' ? clean.split('\n').find(Boolean)?.slice(0, 72) : url ? (() => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return 'Saved link' } })() : '') || 'Untitled'
  const item = { id: uid(), kind, title: derived, body: clean, ...(url ? { url } : {}), createdAt: now(), updatedAt: now(), topics: [] as string[] }
  item.topics = topicsFor(item)
  return item
}
export function normalizeUrl(input: string): string | null {
  try {
    const url = new URL(input.trim())
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null
  } catch { return null }
}
export function related(item: MemoryItem, others: MemoryItem[], max = 6): { item: MemoryItem; shared: string[] }[] {
  const a = new Set(item.topics)
  const titles = new Set(textTokens(item.title).filter(t=>/^[a-z]{5,}$/.test(t) && !['untitled','reading','bookmark','meeting','update','project','practice','important','reminder'].includes(t)))
  return others.filter(other => other.id !== item.id).map(other => {
    const shared = other.topics.filter(word => a.has(word))
    return { item: other, shared }
  }).filter(pair => pair.shared.length >= 2 || pair.shared.some(t=>titles.has(t)&&textTokens(pair.item.title).includes(t))).sort((x, y) => y.shared.length - x.shared.length || y.item.updatedAt - x.item.updatedAt).slice(0, max)
}
function request<T>(r: IDBRequest<T>): Promise<T> { return new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error || new Error('Storage error')) }) }
function transactionDone(tx: IDBTransaction): Promise<void> { return new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error || new Error('Storage failed')); tx.onabort = () => reject(tx.error || new Error('Storage aborted')) }) }
export function openNexus(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { reject(new Error('This browser cannot save Drop data.')); return }
    const req = indexedDB.open(DB_NAME+scope, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      for (const name of [STORE_ITEMS, STORE_EDGES, STORE_META]) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' })
    }
    req.onerror = () => reject(req.error || new Error('Unable to open Drop'))
    req.onsuccess = () => resolve(req.result)
  })
}
export const legacyNotesKey = 'flowt.notes.v1'+scope

export function parseLegacyNotes(raw: string | null): MemoryItem[] {
  if (raw === null) return []
  const entries: unknown = JSON.parse(raw)
  if (!Array.isArray(entries)) throw new Error('The original Drop data is invalid.')
  const ids = new Set<string>()
  return entries.map(entry => {
    if (!entry || typeof entry.id !== 'string' || !entry.id || ids.has(entry.id)
      || typeof entry.title !== 'string' || typeof entry.body !== 'string'
      || typeof entry.category !== 'string' || !Number.isFinite(entry.updatedAt)) {
      throw new Error('The original Drop data contains invalid or duplicate records.')
    }
    ids.add(entry.id)
    const item: MemoryItem = {
      id: entry.id, kind: 'note', title: entry.title, body: entry.body,
      createdAt: entry.updatedAt, updatedAt: entry.updatedAt,
      legacyCategory: entry.category, topics: [],
    }
    item.topics = topicsFor(item)
    return item
  })
}

async function readThenWrite<T>(
  tx: IDBTransaction,
  read: IDBRequest<T>,
  write: (result: T) => void,
) {
  const done = transactionDone(tx)
  const queued = new Promise<void>((resolve, reject) => {
    read.onerror = () => reject(read.error)
    read.onsuccess = () => {
      try {
        write(read.result)
        resolve()
      } catch (error) {
        tx.abort()
        reject(error)
      }
    }
  })
  await Promise.all([queued, done])
}

export async function migrateLegacy(db: IDBDatabase): Promise<void> {
  const tx = db.transaction([STORE_ITEMS, STORE_META], 'readwrite')
  const meta = tx.objectStore(STORE_META)
  await readThenWrite(tx, meta.get('legacy-notes'), marker => {
    if (marker?.version === 2) return
    const notes = parseLegacyNotes(localStorage.getItem(legacyNotesKey))
    const items = tx.objectStore(STORE_ITEMS)
    for (const note of notes) {
      const existing = items.get(note.id)
      existing.onsuccess = () => {
        const current: MemoryItem | undefined = existing.result
        if (current?.kind === 'note' && current.legacyCategory === undefined) {
          items.put({ ...current, legacyCategory: note.legacyCategory })
        } else if (!current && !marker) {
          items.add(note)
        }
      }
    }
    meta.put({ id: 'legacy-notes', version: 2, completedAt: now() })
  })
}
export async function loadNexus(db: IDBDatabase): Promise<NexusData> {
  const tx = db.transaction([STORE_ITEMS, STORE_EDGES], 'readonly')
  const [items, edges] = await Promise.all([
    request(tx.objectStore(STORE_ITEMS).getAll()) as Promise<MemoryItem[]>,
    request(tx.objectStore(STORE_EDGES).getAll()) as Promise<MemoryEdge[]>,
  ])
  for(const item of items)if(item.remindAt&&!item.task)item.task="open"
  return { items: items.sort((a,b) => b.updatedAt-a.updatedAt), edges }
}
export async function putRecord(db: IDBDatabase, store: 'items'|'edges', record: MemoryItem | MemoryEdge) {
  const tx = db.transaction(store, 'readwrite'); const done = transactionDone(tx); tx.objectStore(store).put(record); await done
}
export async function updateMemory(db: IDBDatabase, id: string, update: (item: MemoryItem) => MemoryItem | undefined) {
  const tx = db.transaction(STORE_ITEMS, 'readwrite')
  const items = tx.objectStore(STORE_ITEMS)
  let updated: MemoryItem | undefined
  await readThenWrite(tx, items.get(id) as IDBRequest<MemoryItem | undefined>, current => {
    if (!current) return
    updated = update(current)
    if (updated) items.put(updated)
  })
  return updated
}
export async function deleteRecord(db: IDBDatabase, store: 'items'|'edges', id: string) {
  const tx = db.transaction(store, 'readwrite'); const done = transactionDone(tx); tx.objectStore(store).delete(id); await done
}
export async function deleteMemory(db: IDBDatabase, id: string) {
  const tx = db.transaction([STORE_ITEMS, STORE_EDGES], 'readwrite')
  const edges = tx.objectStore(STORE_EDGES)
  await readThenWrite(tx, edges.getAll() as IDBRequest<MemoryEdge[]>, records => {
    tx.objectStore(STORE_ITEMS).delete(id)
    for (const edge of records) {
      if (edge.a === id || edge.b === id) edges.delete(edge.id)
    }
  })
}
export function parseBookmarkHtml(html: string): MemoryItem[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const entries = Array.from(doc.querySelectorAll('a[href]'))
  const seen = new Set<string>()
  return entries.flatMap(a => {
    const url = normalizeUrl(a.getAttribute('href') || '')
    if (!url || seen.has(url)) return []
    seen.add(url)
    return [makeMemory('bookmark', '', a.textContent?.trim() || '', url)]
  })
}
export function exportNexus(data: NexusData) {
  return JSON.stringify({ format: 'flowt-nexus', version: 1, exportedAt: new Date().toISOString(), ...data }, null, 2)
}
function parsePageSnapshot(value: unknown): PageSnapshot | undefined {
  if (value === undefined) return
  const page = value as Partial<PageSnapshot> | null
  if (!page || typeof page.title !== 'string' || page.title.length > PAGE_TITLE_LIMIT
    || typeof page.description !== 'string' || page.description.length > PAGE_DESCRIPTION_LIMIT
    || typeof page.articleText !== 'string' || page.articleText.length > PAGE_ARTICLE_LIMIT
    || typeof page.fetchedAt !== 'number' || !Number.isFinite(page.fetchedAt) || page.fetchedAt < 0
    || ![page.title, page.description, page.articleText].some(field => field.trim())) {
    throw new Error('Backup contains invalid saved page text.')
  }
  return { title: page.title, description: page.description, articleText: page.articleText, fetchedAt: page.fetchedAt }
}
export function parseImport(json: string): NexusData {
  const obj: unknown = JSON.parse(json)
  if (!obj || typeof obj !== 'object') throw new Error('Invalid backup file')
  const value = obj as Record<string, unknown>
  if (value.format !== 'flowt-nexus' || value.version !== 1 || !Array.isArray(value.items) || !Array.isArray(value.edges)) throw new Error('This is not a Drop backup')
  const ids = new Set<string>()
  const items = value.items.map((entry: unknown): MemoryItem => {
    const item = entry as Partial<MemoryItem> | null
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id)
      || (item.kind !== 'note' && item.kind !== 'link' && item.kind !== 'bookmark')
      || typeof item.title !== 'string' || typeof item.body !== 'string'
      || (item.task !== undefined && item.task!=="open" && item.task!=="done")
      || (item.remindAt !== undefined && (!Number.isSafeInteger(item.remindAt) || item.remindAt<1 || item.remindAt>8640000000000000))
      || !Number.isFinite(item.createdAt) || !Number.isFinite(item.updatedAt)
      || (item.url !== undefined && (typeof item.url !== 'string' || !normalizeUrl(item.url)))
      || (item.pinned !== undefined && typeof item.pinned !== 'boolean')
      || (item.snoozed !== undefined && typeof item.snoozed !== 'boolean')
      || (item.favourite !== undefined && typeof item.favourite !== 'boolean')
      || (item.bookId !== undefined && (typeof item.bookId !== 'string'||!/^book:[a-f0-9-]{36}$/i.test(item.bookId)))
      || (item.legacyCategory !== undefined && typeof item.legacyCategory !== 'string')
      || (item.topics !== undefined && (!Array.isArray(item.topics) || !item.topics.every(topic => typeof topic === 'string')))) {
      throw new Error('Backup contains an invalid or duplicate memory.')
    }
    ids.add(item.id)
    const pageSnapshot = parsePageSnapshot(item.pageSnapshot)
    if (pageSnapshot && (item.kind === 'note' || !item.url)) throw new Error('Backup contains page text without a link.')
    return { ...item, topics: item.topics ?? topicsFor(item as MemoryItem), ...(pageSnapshot ? { pageSnapshot } : {}) } as MemoryItem
  })
  const edgeIds = new Set<string>()
  const edges = value.edges.map((entry: unknown): MemoryEdge => {
    const edge = entry as Partial<MemoryEdge> | null
    if (!edge || typeof edge.id !== 'string' || !edge.id || edgeIds.has(edge.id)
      || typeof edge.a !== 'string' || typeof edge.b !== 'string' || edge.a === edge.b
      || !ids.has(edge.a) || !ids.has(edge.b) || (edge.dismissed !== undefined && typeof edge.dismissed !== 'boolean') || typeof edge.manual !== 'boolean') {
      throw new Error('Backup contains an invalid or duplicate connection.')
    }
    edgeIds.add(edge.id)
    return edge as MemoryEdge
  })
  return { items, edges }
}

function sameMemory(a: MemoryItem, b: MemoryItem) {
  const one = a.pageSnapshot
  const two = b.pageSnapshot
  const samePage = !one || !two || (one.title === two.title && one.description === two.description && one.articleText === two.articleText)
  return samePage && !!a.pinned===!!b.pinned && !!a.snoozed===!!b.snoozed && a.task===b.task && a.remindAt===b.remindAt && a.kind === b.kind && a.title === b.title && a.body === b.body && a.url === b.url
    && !!a.favourite === !!b.favourite && a.bookId===b.bookId && a.legacyCategory === b.legacyCategory && a.createdAt === b.createdAt && a.updatedAt === b.updatedAt
}

export async function mergeImport(db: IDBDatabase, imported: NexusData) {
  const tx = db.transaction([STORE_ITEMS, STORE_EDGES], 'readwrite')
  const items = tx.objectStore(STORE_ITEMS)
  const edges = tx.objectStore(STORE_EDGES)
  let added = 0
  let copies = 0
  let pagesRestored = 0
  await readThenWrite(tx, items.getAll() as IDBRequest<MemoryItem[]>, records => {
    const known = new Map(records.map(item => [item.id, item]))
    const incomingIds = new Set(imported.items.map(item => item.id))
    const restoredIds = new Map<string, string>()
    for (const item of imported.items) {
      let id = item.id
      let suffix = 0
      while ((id !== item.id && incomingIds.has(id)) || (known.has(id) && !sameMemory(known.get(id)!, item))) {
        id = JSON.stringify(['nexus-recovery', item.id, ++suffix])
      }
      restoredIds.set(item.id, id)
      const current = known.get(id)
      if (current) {
        if (item.pageSnapshot && !current.pageSnapshot) {
          const enriched = { ...current, pageSnapshot: item.pageSnapshot }
          items.put(enriched)
          known.set(id, enriched)
          pagesRestored++
        }
        continue
      }
      const restored = { ...item, id }
      items.add(restored)
      known.set(id, restored)
      added++
      if (id !== item.id) copies++
    }
    const existing = edges.getAll() as IDBRequest<MemoryEdge[]>
    existing.onsuccess = () => {
      const edgeIds = new Set(existing.result.map(edge => edge.id))
      const pairKey = (a: string, b: string, manual: boolean) => JSON.stringify([...[a, b].sort(), manual])
      const pairs = new Set(existing.result.map(edge => pairKey(edge.a, edge.b, edge.manual)))
      for (const edge of imported.edges) {
        const a = restoredIds.get(edge.a)!
        const b = restoredIds.get(edge.b)!
        const pair = pairKey(a, b, edge.manual)
        if (pairs.has(pair)) continue
        const id = edgeIds.has(edge.id) ? uid() : edge.id
        edges.add({ ...edge, id, a, b })
        edgeIds.add(id)
        pairs.add(pair)
      }
    }
  })
  return { added, copies, pagesRestored }
}

// A retry must never overwrite an already saved or subsequently edited transcript.
export async function insertTranscript(db: IDBDatabase, item: MemoryItem) {
  const tx = db.transaction(STORE_ITEMS, 'readwrite')
  const store = tx.objectStore(STORE_ITEMS)
  let result = item
  await readThenWrite(tx, store.get(item.id), existing => {
    if (existing) result = existing
    else store.add(item)
  })
  return result
}

export async function saveSkillInsight(session:string,skill:string,title:string,body:string) {
  const db=await openNexus()
  try {
    const hub='skill:'+skill.toLowerCase()
    const id='insight:'+session+':'+skill.toLowerCase()
    const tx=db.transaction([STORE_ITEMS,STORE_EDGES],'readwrite')
    const items=tx.objectStore(STORE_ITEMS)
    const done=transactionDone(tx)
    // One editable skill note joins saved examples across both practice modes.
    for(const item of [{...makeMemory('note','Speaking skill',skill),id:hub},{...makeMemory('note',body,title),id}]){
      const lookup=items.get(item.id)
      lookup.onsuccess=()=>{if(!lookup.result)items.add(item)}
    }
    const edges=tx.objectStore(STORE_EDGES)
    const existing=edges.get(id)
    existing.onsuccess=()=>{if(!existing.result)edges.add({id,a:hub,b:id,manual:true})}
    await done
    return id
  } finally { db.close() }
}

export async function restoreMemory(db:IDBDatabase,item:MemoryItem,edges:MemoryEdge[]){
  const tx=db.transaction([STORE_ITEMS,STORE_EDGES],'readwrite')
  const items=tx.objectStore(STORE_ITEMS)
  await readThenWrite(tx,items.getAllKeys(),keys=>{
    const existing=new Set(keys)
    items.add({...item,updatedAt:Date.now()})
    for(const edge of edges){
      if(existing.has(edge.a===item.id?edge.b:edge.a))tx.objectStore(STORE_EDGES).add(edge)
    }
  })
}
