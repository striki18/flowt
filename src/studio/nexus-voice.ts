const scope=(()=>{try{const id=localStorage.getItem("flowt.profile");return id?"."+id:""}catch{return ""}})()
const DB = 'flowt.nexus.voice.v1'
export const VOICE_TTL = 14 * 86400000
export type PendingVoice = { id: string; audio: Blob; createdAt: number; transcribed?: boolean; temporary?: boolean }
async function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve,reject) => {
    const req = indexedDB.open(DB+scope,1)
    req.onupgradeneeded = () => req.result.createObjectStore('voice')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  try {
    return await new Promise<T>((resolve,reject) => {
      const tx = db.transaction('voice',mode)
      const req = run(tx.objectStore('voice'))
      tx.oncomplete = () => resolve(req.result)
      tx.onabort = tx.onerror = () => reject(tx.error || new Error('Voice storage failed'))
    })
  } finally { db.close() }
}
// Keep the legacy "pending" key readable. New recordings use independent IDs.
async function scan(change?: (row: PendingVoice, cursor: IDBCursorWithValue) => void) {
  const rows: PendingVoice[] = []
  await transact('readwrite', store => {
    const req = store.openCursor()
    req.onsuccess = () => {
      const cursor = req.result
      if (!cursor) return
      const row: PendingVoice = cursor.value
      if (Date.now() >= row.createdAt + VOICE_TTL) cursor.delete()
      else {
        rows.push(row)
        change?.(row, cursor)
      }
      cursor.continue()
    }
    return req
  })
  return rows.sort((a,b) => b.createdAt - a.createdAt)
}
export const listVoice = () => scan()
export async function storePendingVoice(item: PendingVoice) {
  await transact('readwrite', s => s.add(item, 'audio:' + item.id))
}
export async function clearPendingVoice(id: string) {
  await scan((row,cursor) => { if (row.id === id) cursor.delete() })
}
export async function markTranscribed(id: string) {
  await scan((row,cursor) => { if (row.id === id) cursor.update({...row, transcribed:true}) })
}
