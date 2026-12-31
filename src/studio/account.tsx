import {clearPhone} from './phone-reminders'
import {Welcome,focusKey} from './learning'
import {useEffect,useState} from 'react'
import {useLocation} from 'react-router'
import {auth,profile,scope} from './account-session'
import {button,secondary,useStudio} from './layout'
import {cloud} from './services'

async function sync(){
  return (await import('./account-sync')).syncNow()
}
export function useAccountSync(){
  const {pathname}=useLocation()
  const [ready,setReady]=useState(!profile||!navigator.onLine)
  useEffect(()=>{
    if(!profile)return
    const release=()=>setReady(true)
    const timer=setTimeout(release,8000)
    void sync().then(release,release)
    return ()=>clearTimeout(timer)
  },[])
  useEffect(()=>{
    if(!profile)return
    const update=()=>{if(navigator.onLine)void sync().then(changed=>{
      if(changed)window.dispatchEvent(new Event('flowt-sync'))
    }).catch(()=>window.dispatchEvent(new Event('flowt-sync-error')))}
    const timer=setInterval(update,20000)
    window.addEventListener('online',update)
    document.addEventListener('visibilitychange',update)
    update()
    return ()=>{clearInterval(timer);window.removeEventListener('online',update);document.removeEventListener('visibilitychange',update)}
  },[pathname])
  return ready
}
function Profile(){
 const {workspace}=useStudio()
 const [name,setName]=useState(profile==='shared'?'v':localStorage.getItem('flowt.name'+scope)||'')
 const [last,setLast]=useState(()=>Number(localStorage.getItem('flowt.synced'+scope)))
 const [message,status]=useState('')
 useEffect(()=>{
   function refresh(){setLast(Number(localStorage.getItem('flowt.synced'+scope)));if(profile!=='shared')setName(localStorage.getItem('flowt.name'+scope)||'')}
   window.addEventListener('flowt-profile-update',refresh)
   return ()=>window.removeEventListener('flowt-profile-update',refresh)
 },[])
 return <details className="mb-3 text-sm"><summary className="cursor-pointer py-3 font-semibold">Profile · {name||'My account'}</summary>
 {profile!=='shared'&&<form className="flex gap-2" onSubmit={async e=>{e.preventDefault();const data=new FormData(e.currentTarget);const n=String(data.get('name')||'').trim();if(!n)return
 try{localStorage.setItem('flowt.name'+scope,n);setName(n);if(!navigator.onLine)throw Error();await sync();status('Saved')}catch{status('Check your connection and sync again.')}}}>
 <input key={name} name="name" defaultValue={name} maxLength={50} className="min-w-0 flex-1 rounded-xl border bg-background px-2" placeholder="Display name" aria-label="Display name" required/><button className={secondary}>Save</button></form>}
 <p className="my-2">{workspace.sessions.length} sessions · {workspace.sessions.filter(s=>s.score.status==='scored').length} scored</p>
 <p>Notes · Books · Reading progress · Reviews</p>
 <p className="text-muted">{last?'Last sync · '+new Date(last).toLocaleString():'Awaiting sync'}</p><p role="status">{message}</p></details>
}
export function Account(){
  const [intro,showIntro]=useState(()=>!!profile&&profile!=='shared'&&!localStorage.getItem(focusKey))
  const [mode,choose]=useState('')
  const [login,user]=useState('')
  const [password,pass]=useState('')
  const [busy,lock]=useState(false)
  const [message,show]=useState('')
  useEffect(()=>{
    const ok=()=>show('New data synced. Reopen the page to see changes.')
    const fail=()=>show('Sync paused. Try Sync now.')
    window.addEventListener('flowt-sync',ok)
    window.addEventListener('flowt-sync-error',fail)
    return ()=>{window.removeEventListener('flowt-sync',ok);window.removeEventListener('flowt-sync-error',fail)}
  },[])
  async function act(action:string){
    lock(true);show('')
    try{
      if(action==='Sign out'){
        try{await sync()}catch{/* Keep unsynced data in its own offline cache. */}
        if(profile!=='shared')await auth.auth.signOut({scope:'local'})
        localStorage.removeItem('flowt.profile');localStorage.removeItem('flowt.demo')
      }else if(action==='Sync now'){
        if(!navigator.onLine)throw Error('Reconnect to sync.')
        await sync()
      }else{
        const email=login.trim()
        if(email==='v'&&action==='Sign in'){
          await cloud.demo(password)
          localStorage.setItem('flowt.demo',password)
          localStorage.setItem('flowt.profile','shared')
        }else{
          if(!email.includes('@'))throw Error('Enter an email address.')
          const {data,error}=action==='Join'?await auth.auth.signUp({email,password,options:{emailRedirectTo:location.origin+'/studio/settings'}}):await auth.auth.signInWithPassword({email,password})
          if(error)throw error
          if(!data.session){show('Check your email to confirm, then sign in.');choose('Sign in');pass('');return}
          localStorage.setItem('flowt.profile',data.session.user.id)
        }
      }
      await clearPhone()
      location.assign('/studio/settings')
    }catch(e){show(e instanceof Error?e.message:'Please try again.')}
    finally{lock(false)}
  }
  if(intro)return <div className="fixed inset-0 z-50 overflow-auto bg-background"><Welcome done={()=>showIntro(false)}/></div>
  const actions=profile?['Sync now','Sign out']:['Sign in','Join']
  return <section className="rounded-2xl border border-border bg-card p-3">
    {profile&&<Profile/>}
    {profile&&<p className="mb-2 text-sm">{profile==='shared'?'v · Shared workspace · Anyone with this login can read and change synced data.':'Signed in · Sync enabled'}</p>}
    <div className="grid grid-cols-2 gap-2">{actions.map(a=><button key={a} disabled={busy} className={mode===a?button:secondary} onClick={()=>{if(profile)void act(a);else{pass('');show('');choose(mode===a?'':a)}}}>{a}</button>)}</div>
    {mode&&<form className="mt-3 grid gap-3 text-sm" onSubmit={e=>{e.preventDefault();void act(mode)}}>
      <input className="rounded-xl border border-border bg-background p-3" required autoComplete="username" placeholder="Email or username" aria-label="Email or username" value={login} onChange={e=>user(e.target.value)}/>
      <input className="rounded-xl border border-border bg-background p-3" type="password" required minLength={mode==='Join'?8:1} autoComplete={mode==='Join'?'new-password':'current-password'} placeholder="Password" aria-label="Password" value={password} onChange={e=>pass(e.target.value)}/>
      {login.trim()==='v'&&<p>Shared workspace. Keep private material out.</p>}
      <button className={button} disabled={busy}>Continue</button>
    </form>}
    {message&&<p role="status" className="mt-2 text-sm">{message}</p>}
  </section>
}
