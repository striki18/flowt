import {useEffect,useState} from 'react'
import {Link} from 'react-router'
import {button,secondary,panel,eyebrow,FlowOptionContent} from './layout'
import {scope} from './account-session'
import {Goals} from './learning'
import {resumeText} from './interview'
import {fetchPageSnapshot} from './nexus-link-extraction'
import {legacyWord,planOf,fromSection,sourceSections,sectionsFor,setupPlan,onePart,type Plan} from './presentation'
import type {SessionConfig,Result} from './services'
import {nextDifficulty} from './comparison'

const field='w-full rounded-xl border border-border bg-background p-3 text-base'
const suggestions=['Pitch a four-day working week','Explain a hobby to a newcomer','Convince a client to try a pilot','Tell a story about a mistake that changed your mind','Pitch a community project']
const defaults:Plan={v:1,topic:'',material:false,sections:['Open with a hook','Explain your main point with evidence','Close with a clear takeaway'],audience:'General audience',objective:'Inform',minutes:5,style:'Realistic'}
const key='flowt.presentation.draft'+scope
export function checkpoint(p:Plan,index:number){
 try{localStorage.setItem(key,JSON.stringify({p,index}))}catch{}
}
export function clearCheckpoint(c:SessionConfig){
 try{if(c.itemId==='presentation'&&JSON.stringify(readDraft()?.p)===c.context)localStorage.removeItem(key)}catch{}
}
function readDraft():{p:Plan;index:number}|undefined{
 try{const d=JSON.parse(localStorage.getItem(key)||'null');if(d?.p?.sections?.[d.index])return d}catch{}
}
export function PresentationSetup({sessions,start,disabled,repeatId,cue,pitchPack=false}:{pitchPack?:boolean;sessions:Result[];start:(c:SessionConfig)=>void;disabled:boolean;repeatId?:string;cue:string}){
 const history=sessions.filter(s=>planOf(s.config))
 const repeat=history.find(s=>s.id===repeatId)
 const retryIndex=new URLSearchParams(location.search).get('sectionRetry')
 const fromHistory=repeat&&planOf(repeat.config)
 const [p,set]=useState<Plan>(()=>fromHistory&&retryIndex!==null&&fromHistory.sections[Number(retryIndex)]?onePart(fromHistory,Number(retryIndex)):fromHistory||(pitchPack?{...defaults,topic:'Client pilot pitch',audience:'Clients',objective:'Pitch',
   sections:['Lead with a client problem','Explain the value of a pilot and how you would measure success','Ask for one next step and answer an objection']}:{...defaults}))
 const [step,go]=useState(repeat||pitchPack?6:0)
 const [text,write]=useState(p.material?sourceSections(p).join('\n\n'):'')
 const [url,link]=useState('')
 const [busy,wait]=useState(false)
 const [error,warn]=useState('')
 const [index,select]=useState(0)
 useEffect(()=>{
   if(step>=2&&p.material&&p.sections.length&&Number.isInteger(p.minutes)&&p.minutes>=1&&p.minutes<=20)checkpoint(p,index)
 },[p,index,step])
 const draft=readDraft()
 const update=(changes:Partial<Plan>)=>set(old=>({...old,...changes}))
 const level=index?'beginner':repeat&&repeat.config.context===JSON.stringify(p)&&repeat.config.level||nextDifficulty(sessions.filter(s=>s.config.context===JSON.stringify(p)),{track:'train',itemId:'presentation'})
 const load=(v:Plan,i=0)=>{set(v);select(i);write(v.material?sourceSections(v).join('\n\n'):'');go(6);warn('')}
 async function importText(file?:File){
   wait(true);warn('')
   try{
     const page=file?undefined:await fetchPageSnapshot(url.trim(),AbortSignal.timeout(12000),'presentation')
     const content=file?await (/\.doc$/i.test(file.name)?legacyWord(file):resumeText(file)):page?.articleText
     if(!content?.trim())throw Error('No readable text. Paste the material instead.')
     write(content.trim());update({topic:(file?.name.replace(/\.[^.]+$/,'')||page?.title||'My presentation').slice(0,140)})
   }catch{warn('Could not read this source. Try a text document or paste the relevant passage.')}
   finally{wait(false)}
 }
 function launch(){
   const plan=index?fromSection(p,index):p
   try{
    const config=setupPlan(plan,level)
    checkpoint(plan,0);start(config)
   }catch(e){warn((e as Error).message)}
 }
 const choices=(options:string[],choose:(v:string)=>void)=><div className="settings-group flow-option-list">{options.map(o=><button key={o} className="flow-option" onClick={()=>choose(o)}><span className="flow-option-title flex-1">{o}</span></button>)}</div>
 const heading=['How would you like to practise?','What are you presenting?', 'Who’s your audience?','What’s your objective?','How much time do you have?','How would you like to practise?',p.topic][step]
 return <section className={panel+' presentation-setup space-y-3 break-words'}>
 {pitchPack&&step===6&&<button className="text-sm text-primary underline" onClick={()=>go(0)}>Use your own material</button>}
 {step>0&&<button className="return-link" disabled={busy} onClick={()=>{go(step-1);warn('')}}>Back</button>}
 <h2 className="text-lg font-semibold">{heading}</h2>
 {step===0&&<>
 {draft&&<button className={secondary+' w-full'} onClick={()=>load(draft.p,draft.index)}>Continue · {draft.p.topic} · Section {draft.index+1}</button>}
 <div className="settings-group flow-option-list">{(['Present a topic','Present from material'] as const).map((label,i)=><button className="flow-option" key={label} onClick={()=>{set({...defaults,material:!!i});write('');link('');select(0);go(1)}}><FlowOptionContent title={label} icon={i?'book':'mic'}/></button>)}</div>
 {history.length>0&&<details><summary className="py-2 cursor-pointer">Previous presentations</summary>{history.map(s=><div key={s.id} className="py-3 border-b border-border text-sm"><p>{s.config.title} · {s.config.subtitle}</p><div className="flex justify-between gap-2"><button className="py-2 text-primary" onClick={()=>load(planOf(s.config)!)}>Practise again</button><Link className="py-2 text-primary" to={'/studio/track?section=history&session='+s.id}>Review</Link></div></div>)}</details>}
 </>}
 {step===1&&<>
 {p.material&&<>
 <label className={secondary+' relative w-full'}>PDF · TXT · DOC · DOCX<input aria-label="Upload material" type="file" disabled={busy} className="absolute inset-0 opacity-0 w-full" accept=".pdf,.txt,.doc,.docx" onChange={e=>{const f=e.target.files?.[0];if(f)void importText(f);e.target.value=''}}/></label>
 <div className="flex gap-2"><input className={field+' min-w-0'} type="url" placeholder="Article URL" value={url} onChange={e=>link(e.target.value)}/><button disabled={!url.trim()||busy} className={secondary} onClick={()=>void importText()}>Import</button></div>
 {busy&&<p role="status">Reading…</p>}
 <textarea className={field} rows={6} placeholder="Paste or edit your material" value={text} onChange={e=>write(e.target.value)}/>
 <p className="text-xs text-muted">Separate sections with blank lines.</p>
 </>}
 <input className={field} placeholder="Presentation topic" maxLength={140} value={p.topic} onChange={e=>update({topic:e.target.value})}/>
 {!p.material&&<button className={secondary} onClick={()=>{const list=suggestions.filter(v=>v!==p.topic);update({topic:list[Math.floor(Math.random()*list.length)]})}}>Surprise me</button>}
 <button className={button+' w-full'} disabled={busy||!p.topic.trim()||(p.material&&!text.trim())} onClick={()=>{const next={...p,topic:p.topic.trim(),sections:p.material?sectionsFor(text):defaults.sections,part:undefined,before:undefined,after:undefined}
   try{setupPlan(next,'beginner')}catch(e){warn((e as Error).message);return}
   set(next);select(0);go(2);warn('')}}>Next</button>
 </>}
 {step===2&&choices(['Clients','Investors','Colleagues','Students','Management','General audience'],audience=>{update({audience});go(3)})}
 {step===3&&choices(['Inform','Persuade','Educate','Inspire','Pitch'],objective=>{update({objective});go(4)})}
 {step===4&&<>
 {choices(['2 min','5 min','10 min','15 min'],v=>{update({minutes:parseInt(v)});go(5)})}
 <label className="block text-sm">Custom minutes (1–20)<input className={field} type="number" min="1" max="20" value={p.minutes||''} onChange={e=>update({minutes:Number(e.target.value)})}/></label>
 <button className={button} disabled={!Number.isInteger(p.minutes)||p.minutes<1||p.minutes>20} onClick={()=>go(5)}>Next</button></>}
 {step>=2&&step<=4&&<button className="text-primary text-sm py-2" onClick={()=>{if(step===4)update({minutes:5});go(step+1)}}>Skip</button>}
 {step===5&&<div className="settings-group flow-option-list">{(['Guided','Rehearsal','Realistic'] as const).map((style,i)=><button className="flow-option" key={style} onClick={()=>{update({style});go(6)}}><FlowOptionContent title={style} detail={['Feedback and retries by section','Speak uninterrupted','Audience questions and objections'][i]} icon={(['book','mic','chat'] as const)[i]}/></button>)}</div>}
 {step===6&&<>
 <p className={eyebrow}>{level} · {p.style}</p>
 <p className="text-sm">{p.audience} · {p.objective} · {p.minutes} min</p>
 {p.style==='Realistic'&&<p className="text-sm text-muted">{level==='advanced'?'Answer two objections and restate your request.':level==='intermediate'?'Address one sceptical question.':'Take one audience question before finishing.'}</p>}
 {cue&&<p>{cue}</p>}
 <details><summary className="py-2 cursor-pointer">{p.sections.length} {p.sections.length===1?'section':'sections'} · Start at {index+1}</summary>
 {p.sections.map((s,i)=><button key={i} aria-pressed={index===i} className="presentation-section-choice block rounded-lg text-left text-sm w-full py-2 px-2" onClick={()=>select(i)}>{i+1}. {s}</button>)}</details>
 <Goals id="presentation" level={level} mode={p.style==='Realistic'?undefined:p.style}/>
 {p.material&&<p className="text-xs text-muted">Starting sends the full text for coaching and saves it with your session.</p>}
 <button disabled={disabled} className={button+' w-full'} onClick={launch}>Start drill</button>
 </>}
 {error&&<p role="alert">{error}</p>}
 </section>
}
export function SectionReview({result,repeat}:{result:Result;repeat?:(c:SessionConfig)=>void}){
 const p=planOf(result.config)
 if(!p)return null
 return <div className="space-y-2 text-sm">
 {result.score.sections?.map(s=><details key={s.index} className="border-b border-border py-2">
 <summary className="cursor-pointer">Section {s.index+1} · {s.seconds}s</summary>
 <p className="my-2 break-words">{p.sections[s.index]}</p>
 <blockquote className="my-2 text-muted">{result.transcript.slice(s.first,s.last+1).filter(t=>t.speaker==='user').map(t=>t.text).join(' ')}</blockquote>
 <p>{s.note}</p><p className="my-2">{s.correction}</p>
 {result.recording&&<button className={secondary} onClick={()=>window.dispatchEvent(new CustomEvent('flowt:seek',{detail:{id:result.id,time:s.at}}))}>Play from here</button>}
 {repeat?<button className={secondary} onClick={()=>repeat(setupPlan(onePart(p,s.index),result.config.level))}>Retry section</button>:<Link className={secondary} to={'/studio/flow?drill=presentation&sectionRetry='+s.index} state={{repeatId:result.id}}>Retry section</Link>}
 </details>)}
 {repeat?<button className={secondary} onClick={()=>repeat(result.config)}>Practise again</button>:<Link className={secondary} to="/studio/flow?drill=presentation" state={{repeatId:result.id}}>Practise again</Link>}
 </div>
}
