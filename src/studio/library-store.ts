import * as db from 'idb-keyval'
import {scope} from './account-session'
const store=scope?db.createStore('flowt.library'+scope,'library'):undefined
export const get=<T=any>(key:IDBValidKey)=>db.get<T>(key,store)
export const keys=()=>db.keys(store)
export const set=(key:IDBValidKey,value:unknown)=>db.set(key,value,store)
export const setMany=(entries:[IDBValidKey,unknown][])=>db.setMany(entries,store)
export const delMany=(keys:IDBValidKey[])=>db.delMany(keys,store)
export const update=<T>(key:IDBValidKey,fn:(old:T|undefined)=>T)=>db.update<T>(key,fn,store)

