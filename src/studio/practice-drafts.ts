const scope=(()=>{try{const id=localStorage.getItem("flowt.profile");return id?"."+id:""}catch{return ""}})()
import type { SessionConfig, Track, Turn, VoiceActivity } from './services'

export type PendingSave = { id:string; config:SessionConfig; duration:number; turns:Turn[]; audio?:Blob; recordedAt?:number; audioExpired?:boolean; activity?:VoiceActivity; coachedFrom?:string; timedEnd?:boolean }
const database='flowt-practice-drafts-v1'
const store='pending'
function open():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    if(typeof indexedDB==='undefined'){reject(new Error('Local practice storage unavailable.'));return}
    const req=indexedDB.open(database+scope,1)
    req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(store))req.result.createObjectStore(store)}
    req.onerror=()=>reject(req.error||new Error('Local practice storage unavailable.'))
    req.onblocked=()=>reject(new Error('Local practice storage is blocked by another tab.'))
    req.onsuccess=()=>resolve(req.result)
  })
}
async function transaction<T>(mode:IDBTransactionMode,perform:(s:IDBObjectStore,returnValue:(value:T)=>void)=>void):Promise<T>{
  const db=await open()
  try{return await new Promise<T>((resolve,reject)=>{
    const tx=db.transaction(store,mode)
    let value:T
    tx.oncomplete=()=>resolve(value)
    tx.onerror=()=>reject(tx.error||new Error('Could not access local practice storage.'))
    tx.onabort=()=>reject(tx.error||new Error('Local practice storage was interrupted.'))
    perform(tx.objectStore(store),v=>{value=v})
  })}finally{db.close()}
}
// Legacy blobs have no creation timestamp. Start their retention clock
// on first migration rather than discarding a recoverable attempt.
export function expireDraftAudio(row:PendingSave, now=Date.now()){
  if(!row.audio)return false
  if(row.recordedAt===undefined){row.recordedAt=now;return true}
  if(now-row.recordedAt<14*86400000)return false
  delete row.audio
  row.audioExpired=true
  return true
}
export function readPending(track:Track){
  return transaction<PendingSave|undefined>('readwrite',(s,done)=>{
    const req=s.get(track)
    req.onsuccess=()=>{const data=req.result as PendingSave|undefined;if(data&&expireDraftAudio(data))s.put(data,track);done(data?.config?.track===track&&typeof data.id==='string'&&Array.isArray(data.turns)?data:undefined)}
  })
}
export function putPending(data:PendingSave){
  return transaction<void>('readwrite',(s,done)=>{
    const existing=s.get(data.config.track)
    existing.onsuccess=()=>{
      // A second tab must not silently overwrite a different unsaved recording.
      if(existing.result?.id&&existing.result.id!==data.id){s.transaction.abort();return}
      expireDraftAudio(data)
      s.put(data,data.config.track).onsuccess=()=>done(undefined)
    }
  })
}
export function removePending(track:Track,id:string){
  return transaction<void>('readwrite',(s,done)=>{
    const req=s.get(track)
    req.onsuccess=()=>{if(req.result?.id===id)s.delete(track).onsuccess=()=>done(undefined);else done(undefined)}
  })
}
