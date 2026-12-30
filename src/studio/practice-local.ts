const scope=(()=>{try{const id=localStorage.getItem("flowt.profile");return id?"."+id:""}catch{return ""}})()
import type {Result} from './services'
export const expiry=14*86400000
export type Solo={variation?:string;id:string;title:string;prompt:string;createdAt:number;duration:number;audio?:Blob}
type Store='sessions'|'solo'|'reviews'
async function transaction<T>(name:Store,action:(store:IDBObjectStore)=>IDBRequest<T>,mode:IDBTransactionMode='readwrite'){
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
    const open=indexedDB.open('flowt.local.practice'+scope,1)
    open.onupgradeneeded=()=>{for(const store of ['sessions','solo','reviews'])open.result.createObjectStore(store,{keyPath:'id'})}
    open.onsuccess=()=>resolve(open.result)
    open.onerror=()=>reject(open.error)
  })
  try{
    return await new Promise<T>((resolve,reject)=>{
      const tx=db.transaction(name,mode)
      const req=action(tx.objectStore(name))
      tx.oncomplete=()=>resolve(req.result)
      tx.onabort=()=>reject(tx.error||new Error('Local write failed'))
    })
  }finally{db.close()}
}
export const saveSession=(row:Result)=>transaction('sessions',s=>s.put(row))
export const readSessions=()=>transaction<Result[]>('sessions',s=>s.getAll(),'readonly')
export const saveSolo=(row:Solo)=>transaction('solo',s=>s.put(row))
export const removeSolo=(id:string)=>transaction('solo',s=>s.delete(id))
export const putReview=(row:{id:string})=>transaction('reviews',s=>s.put(row))
export const readReviews=<T,>()=>transaction<T[]>('reviews',s=>s.getAll(),'readonly')
export function combineSessions(remote:Result[],local:Result[]){
  return [...new Map([...local,...remote].map(row=>[row.id,row])).values()].sort((a,b)=>b.finishedAt-a.finishedAt)
}
export async function readSolo(){
  const rows:Solo[]=[]
  await transaction('solo',s=>{
    const request=s.openCursor()
    request.onsuccess=()=>{
      const cursor=request.result
      if(!cursor)return
      const row:Solo=cursor.value
      if(row.audio&&Date.now()>=row.createdAt+expiry){delete row.audio;cursor.update(row)}
      rows.push(row)
      cursor.continue()
    }
    return request
  })
  return rows.sort((a,b)=>b.createdAt-a.createdAt)
}

export async function cacheHistory(sessions:Result[]){
  if(!sessions.length)return
  await transaction('sessions',store=>{
    for(const row of sessions){
      const existing=store.get(row.id)
      existing.onsuccess=()=>{if(!existing.result)store.add(row)}
    }
    return store.count()
  })
}

// A restore must never replace a session, recording or review edited on this device.
export async function restoreMissing(name:'reviews'|'solo',rows:{id:string}[]){
  if(!rows.length)return
  await transaction(name,store=>{
    for(const row of rows){
      const request=store.getKey(row.id)
      request.onsuccess=()=>{if(request.result===undefined)store.add(row)}
    }
    return store.count()
  })
}

export const removeReview=(id:string)=>transaction('reviews',s=>s.delete(id))
