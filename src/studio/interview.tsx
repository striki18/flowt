import {Goals,taskLevel} from './learning'
import {useEffect,useState} from 'react'
import {Link} from 'react-router'
import {button,secondary,panel,h2,useStudio,FlowOptionContent} from './layout'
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
  {id:'gtm-engineer', interviewer:'Head of Revenue Operations', position:'GTM Engineer', company:'RelayDesk',
   product:'RelayDesk makes a shared inbox for IT support teams. Its trial demand is rising, but account enrichment and routing often assign the wrong owner.',
   duties:'Design a reliable lead routing workflow. Probe data sources, conflicting ownership, failure handling, manual overrides and how to validate accuracy before rollout.'},
  {id:'gtm-launch', interviewer:'VP of Go-to-Market', position:'GTM Strategy Manager', company:'FieldLedger',
   product:'FieldLedger helps field-service crews capture job evidence on mobile. The company wants to launch a higher-priced offering to regional operators.',
   duties:'Choose an initial segment and explain the buying triggers. Probe positioning, pricing assumptions, channel choices and how to define a convincing pilot.'},
  {id:'gtm-growth', interviewer:'Head of Growth', position:'GTM Growth Lead', company:'SignalDock',
   product:'SignalDock helps operations teams reconcile logistics exceptions. Trials are growing and few customers activate the first workflow.',
   duties:'Diagnose the activation gap, propose and prioritize a test, explain how to isolate results, and coordinate the follow-up with sales and product.'},
] as const
const roles=['HR','Hiring manager','CEO','Owner']
const roleName:Record<string,string>={HR:"Recruiter","Hiring manager":"Hiring manager",CEO:"Executive",Owner:"Business owner"}
const roleFocus:Record<string,string>={HR:"Experience and motivation","Hiring manager":"Skills and decisions",CEO:"Strategy and impact",Owner:"Customers and priorities"}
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

export function Interview({start,disabled,starPack=false}:{starPack?:boolean;start:(c:SessionConfig,brief:string)=>void;disabled:boolean}){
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
  const [industry,setIndustry]=useState('')
  const [situation,setSituation]=useState('')
  const [round,setRound]=useState('General')
  const [detailsAdded,setDetailsAdded]=useState(false)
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
      setProfile(text);setManual(false);setQuick(false);setDetailsAdded(false);go(5)
    }catch(e){fail(e instanceof Error?e.message:'Choose a different file.')}
    finally{wait(false)}
  }
  function next(){
    if(step===4)setProfile(questions.map((q,i)=>q+'\n'+answers[i]).join('\n\n'))
    consent(false)
    if(step===6)setDetailsAdded(true)
    go(step===5?7:step+1)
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
  const valid=step===5?profile.trim().length>=10&&profile.length<=12000:step===6?(siteOK&&!!(position.trim()||company.trim()||job.trim()||site.trim())):!!answers[step-1]?.trim()
  return <section className={panel+" interview-card"} data-step={step} aria-label="Interview Preparation">
    <header className="interview-header">
      {step===0&&<Link className="return-link" to="/studio/flow">Back to Scenarios</Link>}
      <h1 className="font-display">{step===6?"Job details":step===7?"Interview setup":"Interview Preparation"}</h1>
    </header>
    {step===6&&<div className="interview-fields">
      <label>Job title<input className={field+' mt-1'} placeholder="e.g. Customer Success Manager" maxLength={120} value={position} onChange={e=>setPosition(e.target.value)}/></label>
      <label>Company<input className={field+' mt-1'} placeholder="e.g. Northwind" maxLength={100} value={company} onChange={e=>setCompany(e.target.value)}/></label>
      <label>Job description<textarea className={field+' mt-1'} placeholder="Paste the description or key responsibilities" rows={4} maxLength={12000} value={job} onChange={e=>setJob(e.target.value)}/></label>
      <details open={siteOK?undefined:true}>
        <summary className="cursor-pointer text-primary">Company link · optional</summary>
        <input type="url" inputMode="url" aria-label="Company website or LinkedIn" className={field+' mt-2'} placeholder="Website or LinkedIn URL" maxLength={1000} value={site} onChange={e=>setSite(e.target.value)} aria-invalid={!siteOK}/>
        {!siteOK&&<p role="alert">Enter a valid company link.</p>}
      </details>
    </div>}
    {!step&&<div className="grid gap-3">
        <p className="text-sm text-muted">{starPack?'Describe the situation, your task, the action you took and the result.':'Practise for any role or company.'}</p>
        <button className={button} disabled={busy} onClick={()=>{
          setQuick(true);setDetailsAdded(false);consent(false);go(7)
        }}>Set up an interview</button>
      <label className={secondary+' relative'}>{busy?'Reading…':'Upload résumé'}<input className="absolute inset-0 w-full cursor-pointer opacity-0" aria-label="Upload résumé" type="file" accept=".pdf,.txt,.docx" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void upload(f)}}/></label>
      <button className={secondary} disabled={busy} onClick={()=>{setManual(true);setQuick(false);setDetailsAdded(false);fail('');go(1)}}>Add experience manually</button>
      {error&&<p role="alert">{error}</p>}
    </div>}
    {step===0&&<details className="group interview-presets">
      <summary className={secondary+" relative w-full list-none [&::-webkit-details-marker]:hidden"}>
        Sales n GTM hiring
        <span aria-hidden="true" className="absolute right-4 text-lg leading-none group-open:rotate-90">›</span>
      </summary>
      <div className="settings-group mt-3"><div className="flow-option-list">{saasRoles.map(item=><button key={item.id} className="flow-option" onClick={()=>{
        setScenario(item);setCompany(item.company);setPosition(item.position);setRole("Hiring manager");
        setJob("Fictional SaaS interview. The hiring manager is the "+item.interviewer+". Product and customers: "+item.product+" Hiring responsibilities and evaluation: "+item.duties);
        setProfile("No résumé supplied. Ask for examples and use hypothetical scenarios when needed.");
        setSite("");skipFacts(true);consent(false);go(7)
      }}><FlowOptionContent icon="case" title={item.position} detail={item.interviewer}/></button>)}</div></div>
    </details>}
    {step>0&&step<5&&<label key={step} className="block"><span className="kicker">{step} of 4</span><progress className="wizard-progress" max={4} value={step}/><span className="wizard-question">{questions[step-1]}</span>
      <textarea className={field} rows={5} maxLength={2500} value={answers[step-1]} onChange={e=>setAnswers(answers.map((a,i)=>i===step-1?e.target.value:a))}/></label>}
    {step===5&&<label>Review your background<textarea className={field} rows={9} value={profile} onChange={e=>setProfile(e.target.value)}/><span className="text-xs text-muted">Remove personal contact details. {profile.length} / 12000 characters</span></label>}

    {step===7&&<>
      <div className="interview-fields">
        <label className="block text-sm">Interview round<select className={field} value={round} onChange={e=>setRound(e.target.value)}>
          {['General','Recruiter screen','Hiring manager','Final round'].map(value=><option key={value}>{value}</option>)}
        </select></label>
        <details className="settings-group px-3"><summary>Interview context <span className="text-xs text-muted">Optional</span></summary>
          <label className="block text-sm">Industry<input className={field} value={industry} maxLength={100} onChange={e=>setIndustry(e.target.value)} placeholder="e.g. Healthcare or B2B software"/></label>
          <label className="mt-2 block text-sm">Your situation<input className={field} list="interview-situations" value={situation} maxLength={240} onChange={e=>setSituation(e.target.value)} placeholder="e.g. Returning after a career gap"/></label>
          <datalist id="interview-situations">{['Career gap','Changing industry','First job','Returning to work','Moving into management','Promotion interview'].map(value=><option key={value} value={value}/>)}</datalist>
        </details>
      </div>
      {(scenario||detailsAdded)&&(company||position)&&<div className="interview-company">{company&&<h2 className={h2}>{company}</h2>}{position&&<p className="text-sm text-muted">{position}</p>}</div>}
      {!scenario&&<div className="interview-detail-row">
        <span>Job details</span>
        <button className="interview-text-action" onClick={()=>go(6)}>{detailsAdded?"Edit details":"Add details"}</button>
      </div>}
      {scenario&&<div className="my-3 rounded-xl border border-border bg-card p-3 text-sm">
        <p className="font-medium">Fictional scenario · {scenario.interviewer}</p>
        <p className="mt-1">{scenario.product}</p>
        <details className="mt-1"><summary>What you’ll practise</summary><p>{scenario.duties}</p></details>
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
      {!scenario&&<fieldset className="interview-personas"><legend>Who’s interviewing you?</legend>
        <div className="settings-group flow-option-list">{roles.map(r=><button type="button" key={r} aria-pressed={role===r} className="flow-option" onClick={()=>setRole(r)}><FlowOptionContent icon="case" title={roleName[r]} detail={roleFocus[r]}/></button>)}</div>
      </fieldset>}
      <label className="interview-consent"><input type="checkbox" checked={agree} onChange={e=>consent(e.target.checked)}/>
        <span>I agree to use these details for this mock interview and save the transcript and feedback.</span>
      </label>
      {!geminiConfigured&&<Link className="text-primary underline" to="/studio/settings">Set up voice in Settings</Link>}
    </>}
    {step>0&&<div className="interview-actions">
      <button className={secondary} onClick={()=>{if(scenario){setScenario(undefined);setJob("");setProfile("");setCompany("");setPosition("");go(0)}else if(step===6)go(7)
        else if(step===7)go(quick?0:5)
        else go(step===5&&!manual?0:step-1)}}>Back</button>

      {step===7&&<div className="interview-goals"><Goals id="interview" level={level}/></div>}
      {step<7?<button className={button} disabled={!valid} onClick={next}>{step===6?"Save details":"Continue"}</button>:
      <button className={button} disabled={(researchCompany&&!scenario&&!skip&&(!research||searching))||!connected||disabled||!agree||!geminiConfigured} onClick={()=>start({
        track:'flow',mode:'call',itemId:'interview',level,title:'Interview Preparation',subtitle:'Mock interview · '+(scenario?.interviewer??role),other:role,
        scenarioId:'interview-'+(scenario?.id??roles.indexOf(role)),context:'Mock job interview with '+role+' · '+round,prompts:['Begin the mock interview.']
      },JSON.stringify({
        position:scenario||detailsAdded?position.trim()||"General interview":"General interview",
        company:scenario||detailsAdded?company.trim()||"Practice interview":"Practice interview",
        companyFacts:skip||!researchCompany||scenario?undefined:research?.facts.map(f=>f.text),
        round,industry:industry.trim()||undefined,situation:situation.trim()||undefined,
        job:(starPack?"STAR interview. Ask for a specific situation, the candidate's task, their own actions, and the result. Follow up on the weakest part. ":"")+
          ((scenario||detailsAdded)&&job.trim()?job:"General interview. Ask about past work, strengths and decisions. Use the candidate's background if available and ask what type of role they are targeting."),
        profile:quick?"No résumé provided. Ask for examples directly.":profile
      }))}>Start interview</button>}
    </div>}
  </section>
}
