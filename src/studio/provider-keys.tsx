import {useState, type FormEvent} from 'react'
import {scope} from './account-session'
import {button, secondary} from './layout'

type ProviderKey={baseUrl:string;apiKey:string}
const storageKey='flowt.provider-keys.v1'+scope

function validBaseUrl(value:string){
  try{
    const url=new URL(value.trim())
    const loopback=['localhost','127.0.0.1','[::1]'].includes(url.hostname)
    if((url.protocol!=='https:'&&!(loopback&&url.protocol==='http:'))||
      url.username||url.password||url.search||url.hash)return
    return url.origin+url.pathname.replace(/\/+$/,'')
  }catch{return}
}

function readProviderKeys():ProviderKey[]{
  try{
    const entries=JSON.parse(localStorage.getItem(storageKey)||'[]')
    return Array.isArray(entries)?entries.filter(entry=>
      typeof entry?.baseUrl==='string'&&validBaseUrl(entry.baseUrl)===entry.baseUrl&&
      typeof entry.apiKey==='string'&&entry.apiKey.length>0):[]
  }catch{return []}
}

export function ProviderKeys(){
  const [entries,setEntries]=useState(readProviderKeys)
  const [editing,edit]=useState<string|null>(null)
  const [baseUrl,setBaseUrl]=useState('')
  const [apiKey,setApiKey]=useState('')
  const [error,setError]=useState('')

  function show(url:string|null){
    edit(url);setBaseUrl(url||'');setApiKey('');setError('')
  }
  function persist(next:ProviderKey[]){
    try{
      if(next.length)localStorage.setItem(storageKey,JSON.stringify(next))
      else localStorage.removeItem(storageKey)
      setEntries(next)
      show(null)
    }catch{setError('Could not save API keys on this device.')}
  }
  function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const url=validBaseUrl(baseUrl)
    if(!url){setError('Enter a valid HTTPS base URL, such as https://integrate.api.nvidia.com/v1.');return}
    const key=apiKey.trim()||(url===editing?entries.find(entry=>entry.baseUrl===editing)?.apiKey:undefined)
    if(!key||/\s/.test(key)){setError('Enter a valid API key.');return}
    if(editing!==url&&entries.some(entry=>entry.baseUrl===url)){setError('A key already exists for this base URL. Use Edit to replace it.');return}
    persist([...entries.filter(entry=>entry.baseUrl!==editing),{baseUrl:url,apiKey:key}])
  }

  return <div className="mt-4 space-y-3 border-t border-border pt-4">
    {entries.map(entry=><div key={entry.baseUrl} className="flex flex-wrap items-center gap-x-3 text-sm">
      <span className="min-w-0 flex-1 break-all">{entry.baseUrl}</span>
      <button type="button" aria-label={'Edit key for '+entry.baseUrl} className="min-h-11 text-primary" onClick={()=>show(entry.baseUrl)}>Edit</button>
      <button type="button" aria-label={'Remove key for '+entry.baseUrl} className="min-h-11 text-muted" onClick={()=>persist(entries.filter(item=>item.baseUrl!==entry.baseUrl))}>Remove</button>
    </div>)}
    {editing===null?<button type="button" className={secondary} onClick={()=>show('')}>Add key</button>:
      <form className="grid gap-3" onSubmit={save} aria-label="Provider key">
        <label className="grid gap-1 text-sm">Base URL
          <input type="url" required maxLength={512} autoCapitalize="none" spellCheck={false} value={baseUrl} onChange={event=>{setBaseUrl(event.target.value);setError('')}}
            className="min-h-11 rounded-xl border border-input bg-card px-3 text-base" placeholder="https://integrate.api.nvidia.com/v1"/>
        </label>
        <label className="grid gap-1 text-sm">API key
          <input type="password" required={!editing} maxLength={2048} autoComplete="off" spellCheck={false} value={apiKey} onChange={event=>{setApiKey(event.target.value);setError('')}}
            className="min-h-11 rounded-xl border border-input bg-card px-3 text-base" placeholder={editing&&validBaseUrl(baseUrl)===editing?'Leave blank to keep saved key':'Paste your API key'}/>
        </label>
        <div className="flex flex-wrap gap-2"><button type="submit" className={button}>Save key</button><button type="button" className={secondary} onClick={()=>show(null)}>Cancel</button></div>
      </form>}
    {error&&<p className="text-sm" role="alert">{error}</p>}
  </div>
}
