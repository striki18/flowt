export function communication(audio:boolean, words:number) {
  if(words<12)return []
  return ['Clarity','Vocabulary',...(words>=20?['Control']:[]),
    ...(audio?['Articulation','Fluency','Pace','Pauses','Vocal variety']:[])]
}

// Each observation contributes once. A missing secondary score carries no penalty.
export function combineScores(skills:{name:string,value:number}[],task:string[],weight:number){
  const mean=(group:boolean)=>{
    const items=skills.filter(x=>task.includes(x.name)===group)
    return items.length?items.reduce((total,x)=>total+x.value,0)/items.length:null
  }
  const round=(v:number)=>Math.round(v*10)/10
  const exercise=mean(true),delivery=mean(false)
  if(exercise===null)throw Error('Missing exercise evidence')
  return {overall:round(delivery===null?exercise:exercise*weight+delivery*(1-weight)),
    breakdown:{task,exercise:round(exercise),communication:delivery===null?null:round(delivery),weight:delivery===null?1:weight}}
}

type TalkData = Record<string,any>
export function presentationPlan(c:TalkData){
 if(c.itemId!=='presentation')return
 try{
   const p=JSON.parse(c.context)
   if(p?.v===1&&['Guided','Rehearsal','Realistic'].includes(p.style)&&
      Number.isInteger(p.minutes)&&p.minutes>=1&&p.minutes<=20&&
      Array.isArray(p.sections)&&p.sections.length&&p.sections.length<=8&&
      p.sections.every((s:unknown)=>typeof s==='string'&&s.trim())&&
      [p.topic,p.audience,p.objective].every(t=>typeof t==='string'&&!!t.trim()))return p as TalkData
 }catch{/* Legacy sessions use a plain-text prompt. */}
}
export function presentationChecks(p:TalkData,raw:unknown,turns:TalkData[],duration:number,marks:number[]){
 const rows:TalkData[]=[]
 if(!Array.isArray(raw))return rows
 const clean=(s:string)=>s.toLowerCase().replace(/\s+/g,' ').trim()
 let previous=-1
 for(let i=0;i<p.sections.length;i++){
   const s=raw.find(x=>x?.index===i)
   if(!s||![s.first,s.last].every(n=>Number.isInteger(n)&&turns[n]?.speaker==='user')||
     s.first<=previous||s.last<s.first||typeof s.value!=='number'||!(s.value>=1&&s.value<=10)||
     ![s.note,s.correction,s.quote].every(t=>typeof t==='string'&&t.trim().length>=3&&t.length<=500))continue
   const used=turns.slice(s.first,s.last+1).filter(t=>t.speaker==='user')
   if(!used.some(t=>clean(t.text).includes(clean(s.quote))))continue
   const at=Math.max(0,Math.min(duration,(turns[s.first].startMs??0)/1000))
   const end=Math.min(duration,(turns[s.last].endMs??duration*1000)/1000)
   if(marks.length&&(i>marks.length||at+1<(marks[i-1]||0)/1000||at>(marks[i]??duration*1000)/1000+1))continue
   rows.push({index:i,first:s.first,last:s.last,at,seconds:Math.max(0,Math.round(end-at)),value:Math.round(s.value*10)/10,note:s.note,correction:s.correction})
   previous=s.last
 }
 return rows
}
