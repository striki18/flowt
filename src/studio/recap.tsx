import {useEffect,useState} from 'react'
import {languageReviews,goalReviews} from './retention'
import type {Result} from './services'
import {button,secondary} from './layout'

type Card={ask:string,hint:string,example:string}
const bank:Card[]=[
 {ask:'The date isn’t confirmed. Describe it.',hint:'One adjective',example:'Tentative or provisional.'},
 {ask:'Replace “very good” in “a very good pitch”.',hint:'What did it do well?',example:'A compelling pitch.'},
 {ask:'Apologise for an accidental mistake.',hint:'Use a precise verb or adverb',example:'I inadvertently sent the wrong draft.'},
 {ask:'Fix “I didn’t knew about it.”',hint:'Check the second verb',example:'I didn’t know about it.'},
 {ask:'Disagree with a deadline politely.',hint:'Offer another time',example:'Friday looks tight. Could we try Monday?'},
 {ask:'Explain why a meeting moved.',hint:'Connect cause and effect with “so”',example:'Our client was away, so we rescheduled.'},
 {ask:'Ask for a clearer deadline.',hint:'One specific question',example:'Do you need it by noon today?'},
 {ask:'Shorten “At this point in time we need help.”',hint:'Remove empty words',example:'We need help now.'},
 {ask:'Ask for a pause in a negotiation.',hint:'Give a reason',example:'Can we take a minute to check the terms?'},
 {ask:'Describe your morning in one sentence.',hint:'Pause quietly before the benefit',example:'I walk before work to clear my head.'}
]
function deck(rows:Result[]){
 const now=new Date()
 const offset=Math.floor(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000)*3
 const cards:Card[]=[]
 const due=languageReviews(rows,+now).filter(p=>p.due!==null&&p.due<=+now)
 for(const kind of ['word','phrase','sentence']){
   const pool=due.filter(p=>p.entry.kind===kind)
   if(!pool.length)continue
   const {entry}=pool[Math.floor(offset/3)%pool.length]
   if(cards.some(c=>c.ask===entry.hint))continue
   cards.push({ask:entry.hint,hint:'Recall a '+kind+' · Say it aloud',example:entry.target})
 }
 const initial=cards.length
 for(const p of goalReviews(rows,+now)){
   if(p.dueAt===null||p.dueAt>+now)continue
   const c=p.baseline.config
   const pair=c.itemId==='word-of-the-day'&&c.context.match(/“([A-Za-z]+)” means ([^.]+)/)
   const ask=pair?'Which word means '+pair[2]+'?':c.itemId==='natural-phrasing'?c.context.split(' Exercise: ')[1]?.split(' · ')[0]:null
   if(!ask||cards.some(x=>x.ask===ask))continue
   cards.push({ask,hint:pair?'Say a word with this meaning':'Give a natural example',example:pair?pair[1]:p.note})
   if(cards.length===initial+2)break
 }
 for(let i=0;cards.length<5;i++)cards.push(bank[(offset+i)%bank.length])
 return cards
}
export function Recap({sessions}:{sessions:Result[]}){
 const [cards,set]=useState<Card[]>([])
 const [tick,advance]=useState(0)
 const [started,start]=useState(0)
 useEffect(()=>{
   if(!started||tick>=50)return
   const timer=setTimeout(()=>advance(Math.min(50,Math.floor((Date.now()-started)/1000))),Math.max(50,started+(tick+1)*1000-Date.now()))
   return ()=>clearTimeout(timer)
 },[started,tick])
 const c=cards[Math.floor(tick/10)]
 if(!started)return <button className="flex w-full items-center justify-between py-3 text-sm font-semibold" onClick={()=>{set(deck(sessions));advance(0);start(Date.now())}}>Daily Recap <span className="font-normal text-muted">5 cards · 1 min ›</span></button>
 return <section className="rounded-2xl border border-border bg-card p-4 my-3">
 <div className="flex items-center justify-between text-sm">Daily Recap · {Math.min(5,Math.floor(tick/10)+1)}/5<button className={secondary} onClick={()=>start(0)}>Close</button></div>
 {c?<><p className="text-xs text-muted mt-2">Speak aloud · Self-check · {10-tick%10}s</p><h2 aria-live="polite" className="text-lg font-semibold my-2">{c.ask}</h2>
 <p className="text-sm">{c.hint}</p><progress className="w-full" value={tick%10+1} max={10}/>
 <p className="min-h-12 text-sm">{tick%10>=7?'Example · '+c.example:'Equivalent answers count.'}</p></>:<>
 <h2 className="my-3 font-semibold">Recap complete</h2>
 {cards.map(x=><p className="mb-2 text-sm" key={x.ask}>{x.ask}<br/><span className="text-muted">{x.example}</span></p>)}
 <button className={button} onClick={()=>start(0)}>Finish</button></>}
 </section>
}
