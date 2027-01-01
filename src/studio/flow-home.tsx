import type {ReactNode} from 'react'
import {FlowTabs} from './flow-tabs'
import {Link} from 'react-router'
import {benchmarkState,benchmarkUrl} from './benchmark'
import {FlowOptionLink,Icon,button,panel} from './layout'
import {categoryIcons,drills,practiceSectionId,practiceSections} from './catalog'
import {onPhone} from './phone-reminders'
import {recommend} from './recommend'
import {nextPractice} from './learning'
import {languageReviews} from './retention'
import {learnable} from './comparison'
import type {Result} from './services'
const flow='/studio/train'
export function FlowHome({sessions,today,browse,section,actions}:{sessions:Result[],today:boolean,browse?:boolean,section?:string|null,actions?:ReactNode}){
 const b=benchmarkState(sessions)
 const focus=recommend(b.latest&&learnable(b.latest)?b.latest:undefined)
 const next=nextPractice(sessions)
 const due=languageReviews(sessions).find(p=>p.due!==null&&p.due<=Date.now())
 const first=focus.weakest?focus.drill:drills.find(d=>d.id==='no-fillers')!
 const second=first.id==='word-endings'?'pause-practice':'word-endings'
 const useNext=next&&next.id!==first.id&&next.id!==second
 const apply=useNext?next.url:'/studio/flow?drill=negotiation-interests'
 const weekly=<Link className={'growth-link'+(b.due?'':' feature')} to={benchmarkUrl}><Icon name="trend"/><span className="flex-1">{!b.latest?'Start baseline':b.due?'Speaking benchmark':'Weekly benchmark due'}{!b.due&&<small>2 min · {b.latest?'Compare with your last attempt':'Unlock Practice and Apply'}</small>}</span>{b.due?b.label:<Icon name="arrow"/>}</Link>
 const sections=practiceSections(onPhone).filter(c=>c.id!=='negotiation')
 if(today)return <div className="flow-index space-y-4"><Link className="return-link" to={flow}>‹ Flow</Link>
 <h1 className="font-display text-3xl">Today’s practice</h1><p className="text-sm text-muted">8 min · 3 exercises</p>
 <div className={panel}><small>1 of 3 · 2 min</small><h2 className="my-2 font-display text-2xl">{first.name}</h2><p>{first.tagline}</p><Link className={button+' mt-4 w-full'} to={flow+'?drill='+first.id}>Start practice</Link></div>
 <h2>Up next</h2><div className="settings-group"><Link to={flow+'?drill='+second}><Icon name="mic"/>{drills.find(d=>d.id===second)?.name} · 2 min</Link><Link to={apply} state={useNext?{repeatId:next.repeatId,customConfig:sessions.find(s=>s.id===next.repeatId&&s.config.itemId==='custom-conversation')?.config}:undefined}><Icon name="phone"/>{useNext?next.label:'Negotiation'} · 4 min</Link></div>
 {due&&<div className={panel}><b>Use it again</b><p>{due.entry.hint||due.entry.intent}</p></div>}
 </div>
 if(onPhone||browse){
 const selected=sections.find(item=>item.id===section)
 const drillList='/studio/train?library=1'
 if(browse||selected)return <div className="flow-index">
   <Link className="return-link" to={selected?drillList:flow}>‹ Back</Link>
   <h1 className="studio-heading mb-4 text-3xl font-display">{selected?.name??'Speaking drills'}</h1>
   <div className="settings-group flow-option-list">{selected
     ? drills.filter(d=>d.id!=='benchmark-speaking'&&practiceSectionId(d.category,true)===selected.id).map(d=><FlowOptionLink key={d.id} to={flow+'?section='+selected.id+'&drill='+d.id} icon={categoryIcons[selected.id]} title={d.name} detail={d.tagline}/>)
     : sections.map(c=><FlowOptionLink key={c.id} to={drillList+'&section='+c.id} icon={categoryIcons[c.id]} title={c.name} detail={c.blurb}/>)}</div>
 </div>
 return <div className="flow-index"><FlowTabs/>{actions}{!b.latest&&weekly}
   <div className="settings-group flow-option-list">
     <FlowOptionLink to={flow+'?today=1'} icon="mic" title="Today’s practice" detail="A short guided session"/>
     <FlowOptionLink to={drillList} icon="grid" title="Speaking drills" detail="Browse by skill"/>
     {b.latest&&<FlowOptionLink to={benchmarkUrl} icon="trend" title="Speaking benchmark" detail={b.due?b.label:'Weekly benchmark due'}/>}
   </div>
 </div>
 }
 return <div className="flow-index"><FlowTabs/>{actions}{!b.due&&weekly}
 <Link className={'growth-link'+(b.due?' feature':'')} to={flow+'?today=1'}><span>Today’s practice<small>8 min · {focus.weakest?.name||'Fluency'} &amp; {second==='word-endings'?'articulation':'pacing'}</small></span><Icon name="arrow"/></Link>
 <h2>Speaking drills</h2><div className="settings-group flow-option-list">{sections.map(c=>{
 const d=drills.find(x=>practiceSectionId(x.category,onPhone)===c.id&&x.id!=='benchmark-speaking')!
 return <FlowOptionLink key={c.id} to={flow+'?drill='+d.id} icon={categoryIcons[c.id]} title={c.name} detail={c.blurb}/>
 })}</div>{!!b.due&&weekly}</div>
}
