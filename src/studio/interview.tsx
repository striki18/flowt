import {onPhone} from './phone-reminders'
import {Goals,taskLevel} from './learning'
import {useEffect,useState} from 'react'
import {Link} from 'react-router'
import {button,secondary,panel,h2,useStudio} from './layout'
import {extractReading} from './reading'
import {cloud,type CompanyResearch,type SessionConfig} from './services'

const questions=['What role are you in or working towards?','What experience or projects have you worked on?','What did you study or train in?','What achievement are you proud of?']
const saasRoles=[
  {id:'sdr', interviewer:'SDR Manager', position:'Sales Development Representative', company:'QueuePilot',
   product:'QueuePilot routes support tickets, pulls customer context into the queue and alerts managers before an SLA breach. Buyers are support leaders at B2B SaaS companies with 20–100 agents. It layers over their existing help desk.',
   duties:'Qualify inbound leads and build outbound pipeline. Test a cold opener to a VP of Support, prospect selection and the handoff to an AE. Probe how the candidate would uncover queue pain before offering a demo.'},
  {id:'ae', interviewer:'Sales Director', position:'Mid-market Account Executive', company:'UsageBridge',
   product:'UsageBridge reconciles product usage with invoices for SaaS teams that sell usage-based plans. Finance and billing operations are buyers. It integrates with Stripe Billing and Snowflake. The first goal is a pilot with one product line.',
   duties:'Run discovery, build a business case and progress a multi-stakeholder deal. Ask about incumbent billing tools, a proof of value, stakeholder alignment and how the candidate forecasts a slipping deal.'},
  {id:'enterprise', interviewer:'VP of Sales', position:'Enterprise Account Executive', company:'AccessTrail',
   product:'AccessTrail centralizes employee access reviews and collects audit evidence from identity and HR tools. CISOs and compliance leaders buy it. Security, procurement and IT must approve rollout. It flags gaps but does not grant compliance certification.',
   duties:'Build and close enterprise pipeline. Probe executive discovery, multithreading, procurement, a security review and mutual action plans. Ask how the candidate would quantify impact without making compliance guarantees.'},
] as const
const roles=['HR','Hiring manager','CEO','Owner']
const field='mt-3 w-full rounded-xl border border-border bg-background p-3 text-base'
export async function resumeText(file:File){
  if(!/\.docx$/i.test(file.name))return extractReading(file)
  if(file.size>10000000)throw Error('Choose a smaller document.')
  const {unzipSync,strFromU8}=await import('fflate')
  const files=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:f=>f.name==='word/document.xml'&&f.originalSize<5000000})
  const xml=files['word/document.xml']
  if(!xml)throw Error('No document text found.')
  const doc=new DOMParser().parseFromString(strFromU8(xml),'application/xml')
  return Array.from(doc.getElementsByTagNameNS('*','p'),p=>p.textContent).join('\n').trim()
}

export function Interview({start,disabled}:{start:(c:SessionConfig,brief:string)=>void;disabled:boolean}){
  const {connected,geminiConfigured,workspace}=useStudio()
  const level=taskLevel(workspace.sessions,"interview","Interview Preparation")
  const [step,go]=useState(0)
  const [answers,setAnswers]=useState(questions.map(()=>''))
  const [manual,setManual]=useState(false)
  const [profile,setProfile]=useState('')
  const [job,setJob]=useState('')
  const [position,setPosition]=useState('')
  const [site,setSite]=useState('')
  const [company,setCompany]=useState('')
  const [detailsAdded,setDetailsAdded]=useState(!onPhone)
  const [quick,setQuick]=useState(false)
  const [scenario,setScenario]=useState<typeof saasRoles[number]>()
  const [role,setRole]=useState(roles[0])
  const [error,fail]=useState('')
  const [busy,wait]=useState(false)
  const [agree,consent]=useState(false)
  async function upload(file:File){
    wait(true);fail('')
    try{
      const text=await resumeText(file)
      if(!text.trim())throw Error('No readable text found.')
      setProfile(text);setManual(false);setQuick(false);setDetailsAdded(!onPhone);go(5)
    }catch(e){fail(e instanceof Error?e.message:'Choose a different file.')}
    finally{wait(false)}
  }
  function next(){
    if(step===4)setProfile(questions.map((q,i)=>q+'\n'+answers[i]).join('\n\n'))
    consent(false)
    if(onPhone&&step===6)setDetailsAdded(true)
    go(step===5&&(onPhone||jobOK)?7:step+1)
  }
  const siteUrl=site.trim().replace(/^(?!https?:\/\/)/i,'https://')
  const siteOK=(()=>{
    if(!site.trim())return true
    try{
      const url=new URL(siteUrl)
      return url.hostname.includes('.')&&!url.username&&!url.password&&!/\s/.test(site.trim())&&!site.trim().match(/^(?!https?:)[a-z]+:/i)
    }catch{return false}
  })()
  const [research,setResearch]=useState<CompanyResearch>()
  const [searching,searchingNow]=useState(false)
  const [problem,report]=useState('')
  const [skip,skipFacts]=useState(false)
  const [attempt,retry]=useState(0)
  const researchCompany=detailsAdded&&!!company.trim()&&!!position.trim()
  useEffect(()=>{
    if(step!==7||scenario||!researchCompany||!geminiConfigured||!connected)return
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),55000)
    let current=true
    searchingNow(true);report('');skipFacts(false);setResearch(undefined)
    cloud.research(company.trim(),position.trim(),site.trim()?siteUrl:'',controller.signal)
      .then(data=>{
        if(!data?.facts?.length)throw Error('No sources found.')
        if(current)setResearch(data)
      }).catch(e=>{
        if(current)report(controller.signal.aborted?'Research timed out.':e instanceof Error?e.message:'Research unavailable.')
      }).finally(()=>{clearTimeout(timer);if(current)searchingNow(false)})
    return ()=>{current=false;clearTimeout(timer);controller.abort()}
  },[step,company,position,site,siteUrl,attempt,geminiConfigured,connected,scenario,researchCompany])
  const jobOK=!!position.trim()&&!!company.trim()&&job.trim().length>=20&&siteOK
  const valid=step===5?profile.trim().length>=10&&profile.length<=12000:step===6?(onPhone?siteOK&&!!(position.trim()||company.trim()||job.trim()):jobOK):!!answers[step-1]?.trim()
  return <section className={panel+" interview-card"} data-step={step} aria-label="Interview Preparation">
    <div className="mb-5 flex items-center justify-between gap-2">
      <h2 className={h2}>Interview Preparation</h2>
      {(!onPhone||step===0)&&<Link className="p-2 text-sm text-primary" to="/studio/flow">{onPhone?"Back":"Close"}</Link>}
    </div>
    {((step===0&&!onPhone)||step===6)&&<div className="mb-5 grid gap-3 text-sm">
      {onPhone&&<h3 className="text-base font-semibold">Job details <span className="text-muted font-normal">· optional</span></h3>}
      <label>Role you’re interviewing for<input className={field+' mt-1'} placeholder="Job title" maxLength={120} value={position} onChange={e=>setPosition(e.target.value)}/></label>
      <label>Company<input className={field+' mt-1'} placeholder="Company name" maxLength={100} value={company} onChange={e=>setCompany(e.target.value)}/></label>
      <label>Job description<textarea className={field+' mt-1'} placeholder="Paste the job description" rows={4} maxLength={12000} value={job} onChange={e=>setJob(e.target.value)}/></label>
      <details open={siteOK?undefined:true}>
        <summary className="cursor-pointer text-primary">Company link · optional</summary>
        <input type="url" inputMode="url" aria-label="Company website or LinkedIn" className={field+' mt-2'} placeholder="Website or LinkedIn URL" maxLength={1000} value={site} onChange={e=>setSite(e.target.value)} aria-invalid={!siteOK}/>
        {!siteOK&&<p role="alert">Enter a valid company link.</p>}
      </details>
      {!onPhone&&step===6&&!jobOK&&<p className="text-xs text-muted">Add the role, company and at least 20 characters of job description.</p>}
    </div>}
    {!step&&<div className="grid gap-3">
      {onPhone&&<p className="text-sm text-muted">Practise for any role or company.</p>}
      <label className={button+' relative'}>{busy?'Reading…':'Upload résumé'}<input className="absolute inset-0 w-full cursor-pointer opacity-0" aria-label="Upload résumé" type="file" accept=".pdf,.txt,.docx" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void upload(f)}}/></label>
      <p className="text-center text-xs text-muted">PDF · DOCX · TXT</p>
      <button className={secondary} disabled={busy} onClick={()=>{setManual(true);setQuick(false);setDetailsAdded(!onPhone);fail('');go(1)}}>Enter manually</button>
      {onPhone&&<button className={secondary} disabled={busy} onClick={()=>{
        setQuick(true);setDetailsAdded(false);consent(false);go(7)
      }}>Choose an interviewer</button>}
      {error&&<p role="alert">{error}</p>}
    </div>}
    {onPhone&&step===0&&<details className="mt-5 rounded-xl border border-border p-3">
      <summary className="cursor-pointer font-medium">SaaS sales presets</summary>
      <div className="mt-2 grid gap-2">{saasRoles.map(item=><button key={item.id} className={secondary} onClick={()=>{
        setScenario(item);setCompany(item.company);setPosition(item.position);setRole("Hiring manager");
        setJob("Fictional SaaS interview. The hiring manager is the "+item.interviewer+". Product and customers: "+item.product+" Hiring responsibilities and evaluation: "+item.duties);
        setProfile("No résumé supplied. Ask for examples and use hypothetical scenarios when needed.");
        setSite("");skipFacts(true);consent(false);go(7)
      }}>{item.interviewer} · {item.position}</button>)}</div>
    </details>}
    {step>0&&step<5&&<label key={step} className="block"><span className="kicker">{step} of 4</span><progress className="wizard-progress" max={4} value={step}/><span className="wizard-question">{questions[step-1]}</span>
      <textarea className={field} rows={5} maxLength={2500} value={answers[step-1]} onChange={e=>setAnswers(answers.map((a,i)=>i===step-1?e.target.value:a))}/></label>}
    {step===5&&<label>Review your background<textarea className={field} rows={9} value={profile} onChange={e=>setProfile(e.target.value)}/><span className="text-xs text-muted">Remove personal contact details. {profile.length} / 12000 characters</span></label>}

    {step===7&&<>
      {(scenario||detailsAdded)&&<><h3 className="company-heading">{company}</h3><p className="text-muted">{position}</p></>}
      {onPhone&&!scenario&&<button className={secondary} onClick={()=>go(6)}>{detailsAdded?"Edit job details":"Add job details (optional)"}</button>}
      {scenario&&<div className="my-3 rounded-xl bg-accent p-3 text-sm">
        <p className="font-medium">Fictional scenario · {scenario.interviewer}</p>
        <p className="mt-1">{scenario.product}</p>
        <p className="mt-1">{scenario.duties}</p>
      </div>}
      {!scenario&&researchCompany&&<div data-research="" aria-live="polite" className="mt-4 space-y-2 break-words text-sm">
        {searching&&!skip&&<p role="status">Researching {company}…</p>}
        {problem&&!skip&&<p>{problem} <button className="min-h-11 font-medium text-primary underline" onClick={()=>retry(n=>n+1)}>Retry</button></p>}
        {research&&!skip&&<>
          <p className="font-medium">{research.method==='page'?'From the company link':'From public search'}</p>
          {research.facts.map((fact,i)=><div key={i}><p>{fact.text}</p>
            <div className="flex flex-wrap gap-x-3">{fact.sources.map((source,j)=><a key={j} className="max-w-full py-2 text-xs text-primary underline" target="_blank" rel="noopener noreferrer" href={source.url}>{source.title} ↗</a>)}</div>
          </div>)}
          {research.suggestions&&<iframe title="Search suggestions" className="h-24 w-full border-0" sandbox="allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" srcDoc={research.suggestions}/>}
        </>}
        {geminiConfigured&&<label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={skip} onChange={e=>skipFacts(e.target.checked)}/>Use job details only</label>}
      </div>}
      {!scenario&&<><fieldset className="mt-5"><legend>Interviewer</legend>
        <div className="role-list">{roles.map(r=><button key={r} aria-pressed={role===r} className={role===r?button:secondary} onClick={()=>setRole(r)}>{r}</button>)}</div>
      </fieldset></>}
      <label className="my-5 flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1 size-4 shrink-0" checked={agree} onChange={e=>consent(e.target.checked)}/>Use my background and job details for this AI interview. The transcript and feedback are saved in the shared workspace.</label>
      {!geminiConfigured&&<Link className="text-primary underline" to="/studio/settings">Set up voice in Settings</Link>}
    </>}
    {step>0&&<div className="mt-5 flex justify-between gap-2">
      <button className={secondary} onClick={()=>{if(scenario){setScenario(undefined);setJob("");setProfile("");setCompany("");setPosition("");go(0)}else if(onPhone&&step===6)go(7)
        else if(onPhone&&step===7)go(quick?0:5)
        else go(step===5&&!manual?0:step-1)}}>Back</button>
      {step===7&&<Goals id="interview" level={level}/>}
      {step<7?<button className={button} disabled={!valid} onClick={next}>Continue</button>:
      <button className={button} disabled={(researchCompany&&!scenario&&!skip&&(!research||searching))||!connected||disabled||!agree||!geminiConfigured} onClick={()=>start({
        track:'flow',mode:'call',itemId:'interview',level,title:'Interview Preparation',subtitle:'Mock interview · '+(scenario?.interviewer??role),other:role,
        scenarioId:'interview-'+(scenario?.id??roles.indexOf(role)),context:'Mock job interview with '+role,prompts:['Begin the mock interview.']
      },JSON.stringify({
        position:scenario||detailsAdded?position.trim()||"General interview":"General interview",
        company:scenario||detailsAdded?company.trim()||"Practice interview":"Practice interview",
        companyFacts:skip||!researchCompany||scenario?undefined:research?.facts.map(f=>f.text),
        job:(scenario||detailsAdded)&&job.trim()?job:"General interview. Ask about past work, strengths and decisions. Use the candidate's background if available and ask what type of role they are targeting.",
        profile:quick?"No résumé provided. Ask for examples directly.":profile
      }))}>Start interview</button>}
    </div>}
  </section>
}
