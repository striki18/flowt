import {profile,scope} from './account-session'
import type {SessionConfig,Turn} from './services'

export const memoryKey=(name:string)=>'flowt.partner.'+name+scope
export const freeChat=(c:SessionConfig)=>c.itemId==='speaker-chat'&&c.subtitle==='Free conversation'
export function memory(name:string):{count:number;notes:string[]} {
  try{
    const m=JSON.parse(localStorage.getItem(memoryKey(name))||'null')
    if(m&&Number.isSafeInteger(m.count)&&m.count>=0&&Array.isArray(m.notes)&&m.notes.every((n:unknown)=>typeof n==='string'&&n.length<=400))return {count:m.count,notes:m.notes.slice(-3)}
  }catch{}
  return {count:0,notes:[]}
}
export function remember(c:SessionConfig,turns:Turn[]){
  if(c.itemId!=='speaker-chat')return true
  try{
    if((localStorage.getItem('flowt.profile')||'')!==profile)return false
    const prior=memory(c.other)
    const excerpts=turns.filter(t=>t.speaker==='user'&&t.text.trim().length>=10)
      .map(t=>t.text.trim().slice(0,180)).slice(-2).join(' … ')
    const notes=excerpts?[...prior.notes,excerpts].slice(-3):prior.notes
    localStorage.setItem(memoryKey(c.other),JSON.stringify({count:prior.count+1,notes}))
    return true
  }catch{return false}
}
