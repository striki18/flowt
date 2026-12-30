import {conversationPartners} from '../../supabase/functions/flowt-api/goals'
import {memoryKey} from './partner-memory'
import { profile, scope } from './account-session'
import { get, set, setMany, delMany } from './library-store'
import { archive, deviceData } from './device-backup'
import { openNexus, parseImport } from './nexus-store'
import { putReview, removeReview } from './practice-local'
import { cloud } from './services'

type Rows=Record<string,string>
const baseKey='sync-state'
const place=(id:string,i:number)=>'reader-place:'+scope+id+':'+i
async function collect(){
  const data=await deviceData([],false)
  const notes=parseImport(data.notes)
  const rows:Rows={}
  const name=localStorage.getItem('flowt.name'+scope)
  if(name&&profile!=='shared')rows.displayName=name.slice(0,50)
  const priorities=localStorage.getItem('flowt.priorities'+scope)
  if(priorities)rows.priorities=priorities
  if(profile!=='shared')for(const {name} of conversationPartners){
    const value=localStorage.getItem(memoryKey(name))
    if(value)rows['partner:'+name]=value
  }
  for(const [kind,list] of Object.entries({item:notes.items,edge:notes.edges,book:data.books,review:data.reviews})){
    for(const row of list)rows[kind+':'+row.id]=JSON.stringify(row)
  }
  for(const entry of data.reading)rows['reading:'+entry.time]=JSON.stringify(entry)
  for(const b of data.books)for(let i=0;i<3;i++){
    const pos=localStorage.getItem(place(b.id,i))
    if(pos)rows['pos'+i+':'+b.id]=pos
  }
  if(data.last)rows.last=data.last
  return rows
}
async function apply(before:Rows,rows:Rows){
  const list=(kind:string)=>Object.keys(rows).filter(k=>k.startsWith(kind+':')).map(k=>JSON.parse(rows[k]))
  const notes=parseImport(JSON.stringify({format:'flowt-nexus',version:1,items:list('item'),edges:list('edge')}))
  const data=archive.parse({format:'flowt-device-v1',books:list('book'),last:rows.last,reading:list('reading').sort((a,b)=>b.time-a.time).slice(0,100),reviews:list('review'),notes:'',sessions:[],solo:[],voice:[]})
  if(profile!=='shared'&&typeof rows.displayName==='string')localStorage.setItem('flowt.name'+scope,rows.displayName.slice(0,50))
  if(profile!=='shared')for(const {name} of conversationPartners){
    const k='partner:'+name
    if(rows[k]===before[k])continue
    if(!rows[k])localStorage.removeItem(memoryKey(name))
    else if(typeof rows[k]==='string'&&rows[k].length<=9000)localStorage.setItem(memoryKey(name),rows[k])
  }
  if(rows.priorities&&rows.priorities!==before.priorities&&rows.priorities.length<300)localStorage.setItem('flowt.priorities'+scope,rows.priorities)
  const gone=Object.keys(before).filter(k=>!(k in rows))
  const db=await openNexus()
  try{
    const tx=db.transaction(['items','edges'],'readwrite')
    const done=new Promise<void>((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)})
    for(const k of gone)if(k.startsWith('item:')||k.startsWith('edge:'))tx.objectStore(k.startsWith('item:')?'items':'edges').delete(k.slice(5))
    for(const item of notes.items)if(before['item:'+item.id]!==rows['item:'+item.id])tx.objectStore('items').put(item)
    for(const edge of notes.edges)if(before['edge:'+edge.id]!==rows['edge:'+edge.id])tx.objectStore('edges').put(edge)
    await done
  }finally{db.close()}
  for(const k of gone){
    if(k.startsWith('review:'))await removeReview(k.slice(7))
    if(k.startsWith('book:book:'))await delMany([k.slice(5),'text:'+k.slice(5)])
  }
  for(const row of data.reviews)if(before['review:'+row.id]!==rows['review:'+row.id])await putReview(row)
  for(const {content,...book} of data.books){
    if(before['book:'+book.id]!==rows['book:'+book.id])await setMany([[book.id,book],['text:'+book.id,content]])
    for(let i=0;i<3;i++){
      const pos=rows['pos'+i+':'+book.id]
      if(pos&&/^\[\d+,\d+(?:\.\d+)?\]$/.test(pos))localStorage.setItem(place(book.id,i),pos)
    }
  }
  if(data.last&&data.books.some(b=>b.id===data.last))await set('reader-last',data.last)
  await set('reader-log',data.reading)
}
const equal=(a:Rows,b:Rows)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>a[k]===b[k])
async function sync(){
  if(!profile||!navigator.onLine)return false
  const base=await get<Rows>(baseKey)??{}
  const local=await collect()
  const remote=await cloud.sync()
  const merged={...remote.payload}
  for(const k of new Set([...Object.keys(local),...Object.keys(base)])){
    if(local[k]===base[k])continue
    if(merged[k]!==base[k]&&merged[k]!==local[k]&&k.startsWith('item:')&&local[k]&&merged[k]){
      const copy=JSON.parse(local[k])
      copy.id=crypto.randomUUID()
      merged['item:'+copy.id]=JSON.stringify(copy)
      continue
    }
    if(k in local)merged[k]=local[k]
    else delete merged[k]
  }
  if(!equal(local,await collect()))throw Error('Still editing. Sync again shortly.')
  if(!equal(merged,remote.payload))await cloud.sync(remote.revision,merged)
  const changed=!equal(local,merged)
  if(changed){
    if(!equal(local,await collect()))throw Error('Still editing. Sync again shortly.')
    await apply(local,merged)
  }
  await set(baseKey,merged)
  localStorage.setItem('flowt.synced'+scope,String(Date.now()))
  window.dispatchEvent(new Event('flowt-profile-update'))
  return changed
}
let running:Promise<boolean>|undefined
export function syncNow(){
  return running??=(navigator.locks?navigator.locks.request('sync'+scope,sync).then(value=>value):sync()).finally(()=>{running=undefined})
}

