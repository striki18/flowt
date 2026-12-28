import {createClient} from '@supabase/supabase-js'
export const auth=createClient('https://fupjihyuizrovtuipkro.supabase.co','sb_publishable_KkVEZcrEOeFp4SywQXAaoQ_zhyZMOr_', {auth:{detectSessionInUrl:false}})
export const profile=(()=>{try{return localStorage.getItem("flowt.profile")||""}catch{return ""}})()
export const scope=profile?'.'+profile:''
export async function identity():Promise<Record<string,string>>{
  if(profile!==(localStorage.getItem('flowt.profile')||''))throw Error('Account changed. Reload Flowt.')
  if(profile==='shared')return {'x-flowt-demo':localStorage.getItem('flowt.demo')||''}
  if(profile){
    const {data:{session}}=await auth.auth.getSession()
    if(!session||session.user.id!==profile)throw Error('Please sign in again.')
    return {'x-flowt-user':session.access_token}
  }
  let device=localStorage.getItem('flowt.device')
  if(!device){device=crypto.randomUUID();localStorage.setItem('flowt.device',device)}
  return {'x-flowt-guest':device}
}
window.addEventListener('storage',e=>{if(e.key==='flowt.profile')location.reload()})

