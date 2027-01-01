import {ConversationEntry} from './conversation-entry'
import {FlowTabs} from './flow-tabs'
import {Link} from 'react-router'
import {benchmarkState,benchmarkUrl} from './benchmark'
import {Icon,button,panel} from './layout'
import {categories,drills} from './catalog'
import {recommend} from './recommend'
import {nextPractice} from './learning'
import {languageReviews} from './retention'
import {learnable} from './comparison'
import type {Result} from './services'
import {DailyWorkout} from './workouts'
import {Recap} from './recap'
const flow='/studio/train'
export function FlowHome({sessions,today}:{sessions:Result[],today:boolean}){
 const b=benchmarkState(sessions)
 const focus=recommend(b.latest&&learnable(b.latest)?b.latest:undefined)
 const next=nextPractice(sessions)
 const due=languageReviews(sessions).find(p=>p.due!==null&&p.due<=Date.now())
 const first=focus.weakest?focus.drill:drills.find(d=>d.id==='no-fillers')!
 const second=first.id==='word-endings'?'pause-practice':'word-endings'
 const useNext=next&&next.id!==first.id&&next.id!==second
 const apply=useNext?next.url:'/studio/flow?drill=negotiation-interests'
 const weekly=<Link className={'growth-link'+(b.due?'':' feature')} to={benchmarkUrl}><Icon name="trend"/><span className="flex-1">{!b.latest?'Start baseline':b.due?'Speaking benchmark':'Weekly benchmark due'}{!b.due&&<small>2 min · {b.latest?'Compare with your last attempt':'Unlock Practice and Apply'}</small>}</span>{b.due?b.label:<Icon name="arrow"/>}</Link>
 if(today)return <div className="flow-index space-y-4"><Link className="return-link" to={flow}>‹ Flow</Link>
 <h1 className="font-display text-3xl">Today’s practice</h1><p className="text-sm text-muted">8 min · 3 exercises</p>
 <div className={panel}><small>1 of 3 · 2 min</small><h2 className="my-2 font-display text-2xl">{first.name}</h2><p>{first.tagline}</p><Link className={button+' mt-4 w-full'} to={flow+'?drill='+first.id}>Start practice</Link></div>
 <h2>Up next</h2><div className="settings-group"><Link to={flow+'?drill='+second}><Icon name="mic"/>{drills.find(d=>d.id===second)?.name} · 2 min</Link><Link to={apply} state={useNext?{repeatId:next.repeatId,customConfig:sessions.find(s=>s.id===next.repeatId&&s.config.itemId==='custom-conversation')?.config}:undefined}><Icon name="phone"/>{useNext?next.label:'Negotiation'} · 4 min</Link></div>
 {due&&<div className={panel}><b>Use it again</b><p>{due.entry.hint||due.entry.intent}</p></div>}
 <Recap sessions={sessions}/><DailyWorkout sessions={sessions}/>
 </div>
 return <div className="flow-index"><FlowTabs/>{!b.due&&weekly}<ConversationEntry compact/>
 <Link className={'growth-link'+(b.due?' feature':'')} to={flow+'?today=1'}><span>Today’s practice<small>8 min · {focus.weakest?.name||'Fluency'} &amp; {second==='word-endings'?'articulation':'pacing'}</small></span><Icon name="arrow"/></Link>
 <h2>Speaking drills</h2><div className="settings-group">{categories.filter(c=>!['negotiation','expression'].includes(c.id)).map((c,i)=>{
 const d=drills.find(x=>x.category===c.id&&x.id!=='benchmark-speaking')!
 return <Link key={c.id} to={flow+'?drill='+d.id}><Icon name={(['mic','audio','book','chat','trend','grid','note','case'] as const)[i]} size={19}/><span>{c.name}{c.id==='publicspeaking'&&<small className="block text-muted">Short speeches and openings</small>}</span></Link>
 })}</div>{!!b.due&&weekly}</div>
}
