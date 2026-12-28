// Nexus keeps its private library in the browser. Nothing here is sent to Supabase.
export type MemoryKind = 'note' | 'link' | 'bookmark'
export type MemoryItem = { id: string; kind: MemoryKind; title: string; body: string; url?: string; createdAt: number; updatedAt: number; topics: string[] }
export type MemoryEdge = { id: string; a: string; b: string; manual: boolean }
export type NexusReminder = { id: string; itemId?: string; text: string; dueAt: number; done: boolean; notified: boolean }
export type NexusData = { items: MemoryItem[]; edges: MemoryEdge[]; reminders: NexusReminder[] }
const DB_NAME = 'flowt.nexus.v1'
const STORE_ITEMS = 'items', STORE_EDGES = 'edges', STORE_REMINDERS = 'reminders', STORE_META = 'meta'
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
// Simple on-device reminder commands work without an AI service.
// Example: "Remind me to review the article tomorrow at 10 PM".
export function reminderFromText(input: string): { text: string; dueAt: number } | null {
  const match = input.trim().match(/^remind me (?:to )?(.+?)\\s+(today|tomorrow)\\s+(?:at\\s+)?(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)?[.!]?$/i)
  if (!match) return null
  const hour = Number(match[3]), minute = Number(match[4] || 0), suffix = match[5]?.toLowerCase()
  if (minute > 59 || hour > (suffix ? 12 : 23) || hour < (suffix ? 1 : 0)) return null
  const due = new Date()
  if (match[2].toLowerCase() === 'tomorrow') due.setDate(due.getDate() + 1)
  due.setHours(suffix ? hour % 12 + (suffix === 'pm' ? 12 : 0) : hour, minute, 0, 0)
  return due.getTime() > Date.now() ? { text: match[1].trim(), dueAt: due.getTime() } : null
}
export function normalizeUrl(input: string): string | null {
  try {
    const url = new URL(input.trim())
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null
  } catch { return null }
}
export function related(item: MemoryItem, others: MemoryItem[], max = 6): { item: MemoryItem; shared: string[] }[] {
  const a = new Set(item.topics)
  return others.filter(other => other.id !== item.id).map(other => {
    const shared = other.topics.filter(word => a.has(word))
    return { item: other, shared }
  }).filter(pair => pair.shared.length >= 2).sort((x, y) => y.shared.length - x.shared.length || y.item.updatedAt - x.item.updatedAt).slice(0, max)
}
function request<T>(r: IDBRequest<T>): Promise<T> { return new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error || new Error('Storage error')) }) }
function transactionDone(tx: IDBTransaction): Promise<void> { return new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error || new Error('Storage failed')); tx.onabort = () => reject(tx.error || new Error('Storage aborted')) }) }
export function openNexus(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { reject(new Error('This browser cannot save Nexus data.')); return }
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      for (const name of [STORE_ITEMS, STORE_EDGES, STORE_REMINDERS, STORE_META]) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' })
    }
    req.onerror = () => reject(req.error || new Error('Unable to open Nexus'))
    req.onsuccess = () => resolve(req.result)
  })
}
function legacyNotes(): MemoryItem[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem('flowt.notes.v1') || '[]')
    if (!Array.isArray(value)) return []
    return value.filter(n => n && typeof n.id === 'string' && typeof n.body === 'string' && typeof n.title === 'string').map(n => {
      const entry = n as { id: string; body: string; title: string; updatedAt?: number; category?: string }
      const body = entry.body || ''
      const title = entry.title || body.split('\n')[0]?.slice(0, 72) || 'Untitled'
      const item: MemoryItem = { id: entry.id, kind: 'note', title, body, createdAt: entry.updatedAt || now(), updatedAt: entry.updatedAt || now(), topics: [] }
      item.topics = topicsFor(item)
      return item
    })
  } catch { return [] }
}
export async function migrateLegacy(db: IDBDatabase): Promise<void> {
  const tx = db.transaction([STORE_ITEMS, STORE_META], 'readwrite')
  const done = transactionDone(tx)
  const meta = tx.objectStore(STORE_META)
  const migrated = await request(meta.get('legacy-notes'))
  if (!migrated) {
    const items = tx.objectStore(STORE_ITEMS)
    for (const item of legacyNotes()) items.put(item)
    meta.put({ id: 'legacy-notes', completedAt: now() })
  }
  await done
  // Keep old localStorage data as a second, untouched recovery copy.
}
export async function loadNexus(db: IDBDatabase): Promise<NexusData> {
  const tx = db.transaction([STORE_ITEMS, STORE_EDGES, STORE_REMINDERS], 'readonly')
  const [items, edges, reminders] = await Promise.all([
    request(tx.objectStore(STORE_ITEMS).getAll()) as Promise<MemoryItem[]>,
    request(tx.objectStore(STORE_EDGES).getAll()) as Promise<MemoryEdge[]>,
    request(tx.objectStore(STORE_REMINDERS).getAll()) as Promise<NexusReminder[]>,
  ])
  return { items: items.sort((a,b) => b.updatedAt-a.updatedAt), edges, reminders: reminders.sort((a,b)=>a.dueAt-b.dueAt) }
}
export async function putRecord(db: IDBDatabase, store: 'items'|'edges'|'reminders', record: MemoryItem | MemoryEdge | NexusReminder) {
  const tx = db.transaction(store, 'readwrite'); const done = transactionDone(tx); tx.objectStore(store).put(record); await done
}
export async function deleteRecord(db: IDBDatabase, store: 'items'|'edges'|'reminders', id: string) {
  const tx = db.transaction(store, 'readwrite'); const done = transactionDone(tx); tx.objectStore(store).delete(id); await done
}
export async function deleteMemory(db: IDBDatabase, id: string, data: NexusData) {
  const tx = db.transaction([STORE_ITEMS, STORE_EDGES, STORE_REMINDERS], 'readwrite'); const done = transactionDone(tx)
  tx.objectStore(STORE_ITEMS).delete(id)
  for (const edge of data.edges.filter(e => e.a === id || e.b === id)) tx.objectStore(STORE_EDGES).delete(edge.id)
  for (const reminder of data.reminders.filter(r => r.itemId === id)) tx.objectStore(STORE_REMINDERS).delete(reminder.id)
  await done
}
export function parseBookmarkHtml(html: string): MemoryItem[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const entries = Array.from(doc.querySelectorAll('a[href]')).slice(0, 2000)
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
export function parseImport(json: string): NexusData {
  const obj: unknown = JSON.parse(json)
  if (!obj || typeof obj !== 'object') throw new Error('Invalid backup file')
  const value = obj as Record<string, unknown>
  if (value.format !== 'flowt-nexus' || value.version !== 1 || !Array.isArray(value.items) || !Array.isArray(value.edges) || !Array.isArray(value.reminders)) throw new Error('This is not a Nexus backup')
  const items: MemoryItem[] = value.items.filter((x: unknown) => {
    if (!x || typeof x !== 'object') return false
    const i = x as Partial<MemoryItem>
    return typeof i.id === 'string' && ['note','link','bookmark'].includes(String(i.kind)) && typeof i.title === 'string' && typeof i.body === 'string' && typeof i.createdAt === 'number' && typeof i.updatedAt === 'number' && (!i.url || !!normalizeUrl(i.url))
  }).slice(0, 10000).map((i: MemoryItem) => ({ ...i, topics: topicsFor(i) }))
  const ids = new Set(items.map(i=>i.id))
  const edges: MemoryEdge[] = value.edges.filter((x: unknown) => {
    const e = x as Partial<MemoryEdge> | null
    return !!e && typeof e.id === 'string' && typeof e.a === 'string' && typeof e.b === 'string' && ids.has(e.a) && ids.has(e.b) && e.a !== e.b
  }).slice(0, 30000)
  const reminders: NexusReminder[] = value.reminders.filter((x: unknown) => {
    const r = x as Partial<NexusReminder> | null
    return !!r && typeof r.id === 'string' && typeof r.text === 'string' && typeof r.dueAt === 'number' && typeof r.done === 'boolean' && (!r.itemId || ids.has(r.itemId))
  }).slice(0, 10000).map((r: NexusReminder)=>({ ...r, notified: !!r.notified }))
  return { items, edges, reminders }
}
export async function mergeImport(db: IDBDatabase, imported: NexusData) {
  const tx = db.transaction([STORE_ITEMS, STORE_EDGES, STORE_REMINDERS], 'readwrite'); const done = transactionDone(tx)
  for (const item of imported.items) tx.objectStore(STORE_ITEMS).put(item)
  for (const edge of imported.edges) tx.objectStore(STORE_EDGES).put(edge)
  for (const reminder of imported.reminders) tx.objectStore(STORE_REMINDERS).put(reminder)
  await done
}
