// Local-only pending voice capture. One slot is intentional: never overwrite unsaved audio.
const DB = 'flowt.nexus.voice.v1'
export const VOICE_TTL = 14 * 86400000
export type PendingVoice = { id: string; audio: Blob; createdAt: number }
async function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve,reject) => {
    const req = indexedDB.open(DB,1)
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
export async function readPendingVoice(): Promise<PendingVoice | undefined> {
  const item = await transact<PendingVoice | undefined>('readonly', s => s.get('pending'))
  if (item && Date.now() - item.createdAt >= VOICE_TTL) { await clearPendingVoice(item.id); return undefined }
  return item
}
export async function storePendingVoice(item: PendingVoice) {
  await transact('readwrite', s => s.add(item,'pending'))
}
// A different tab may already have saved this note and started a new one.
// Compare and delete in one transaction so the newer recording survives.
export async function clearPendingVoice(id: string) {
  await transact('readwrite', store => {
    const request = store.get('pending')
    request.onsuccess = () => {
      if (request.result?.id === id) store.delete('pending')
    }
    return request
  })
}
