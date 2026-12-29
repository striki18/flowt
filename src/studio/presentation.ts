import type {SessionConfig} from './services'
export type Plan={v:1;topic:string;audience:string;objective:string;minutes:number;style:'Guided'|'Rehearsal'|'Realistic';sections:string[];material:boolean;part?:number;before?:string[];after?:string[]}
export function planOf(config:SessionConfig):Plan|undefined{
 if(config.itemId!=='presentation')return
 try{const p=JSON.parse(config.context);if(p.v===1&&Array.isArray(p.sections)&&p.sections.length)return p}catch{}
}
// Keep every paragraph. Balance long sources into at most eight review ranges
// without repeatedly merging thousands of tiny paragraphs.
export function sectionsFor(text:string){
 const parts=text.trim().split(/\n\s*\n/u).map(s=>s.trim()).filter(Boolean)
 const sections:string[]=[]
 const size=Math.max(800,Math.ceil(text.length/8))
 for(const paragraph of parts){
   let pos=0
   while(paragraph.length-pos>size){
     const end=pos+size
     const space=Math.max(paragraph.lastIndexOf(' ',end),paragraph.lastIndexOf('\n',end))
     const cut=space>pos+size/2?space:end+(/[\uD800-\uDBFF]/.test(paragraph[end-1])?1:0)
     sections.push(paragraph.slice(pos,cut))
     pos=cut
   }
   if(pos<paragraph.length)sections.push(paragraph.slice(pos))
 }
 if(sections.length<=8)return sections
 const groups:string[][]=[]
 let used=0
 for(const section of sections){
   if(!groups.length||(groups.length<8&&used>=groups.length*text.length/8))groups.push([])
   groups[groups.length-1].push(section)
   used+=section.length+2
 }
 return groups.map(group=>group.join('\n\n'))
}
export function sourceSections(p:Plan){
 return [...p.before||[],...p.sections,...p.after||[]]
}
export function fromSection(p:Plan,index:number,only=false):Plan{
 const end=only?index+1:p.sections.length
 return {...p,part:(p.part??0)+index,sections:p.sections.slice(index,end),
   before:[...p.before||[],...p.sections.slice(0,index)],
   after:[...p.sections.slice(end),...p.after||[]]}
}
export function setupPlan(p:Plan,level:SessionConfig['level']):SessionConfig{
 const context=JSON.stringify(p)
 // Match the API request envelope. Never silently shorten the source.
 const config:SessionConfig={track:'train',itemId:'presentation',title:p.topic,subtitle:[p.style,p.audience,p.objective,p.minutes+' min'].join(' · '),other:'Audience',context,level,
 prompts:p.sections.map((s,i)=>('Section '+(i+1)+' · '+s).slice(0,990))}
 if(JSON.stringify({action:'start',config,accent:'uk'}).length>500000)throw Error('This document exceeds the session request size. No text was shortened.')
 return config
}
export function onePart(p:Plan,index:number):Plan{
 return {...fromSection(p,index,true),style:'Guided',minutes:Math.max(1,Math.round(p.minutes/p.sections.length))}
}

// Word 97–2003 main story, using the document's piece table. Ignore macros and embedded objects.
export function wordStory(word:Uint8Array,table:Uint8Array){
 const data=new DataView(word.buffer,word.byteOffset,word.byteLength)
 const pieces=new DataView(table.buffer,table.byteOffset,table.byteLength)
 if(data.getUint16(0,true)!==0xa5ec||data.getUint16(10,true)&0x100)throw Error('Use an unlocked DOCX or TXT file.')
 const length=data.getUint32(76,true)
 let offset=data.getUint32(418,true)
 while(table[offset]===1)offset+=3+pieces.getUint16(offset+1,true)
 if(table[offset]!==2||!length||length>3000000)throw Error('Save this document as DOCX and try again.')
 const n=(pieces.getUint32(offset+1,true)-4)/12
 if(!Number.isInteger(n)||n<1||n>100000)throw Error('Invalid Word text table.')
 offset+=5
 let out=''
 const multi=new TextDecoder('utf-16le'),single=new TextDecoder('windows-1252')
 for(let i=0;i<n;i++){
   const start=pieces.getUint32(offset+i*4,true)
   if(start>=length)break
   const count=Math.min(length,pieces.getUint32(offset+i*4+4,true))-start
   const fc=pieces.getUint32(offset+4*(n+1)+8*i+2,true),compressed=!!(fc&0x40000000)
   const pos=(fc&0x3fffffff)/(compressed?2:1)
   if(count<0||out.length+count>3000000||pos+count*(compressed?1:2)>word.length)throw Error('Invalid Word document.')
   out+=(compressed?single:multi).decode(word.subarray(pos,pos+count*(compressed?1:2)))
 }
 return out.replace(/\r/g,'\n').replace(/[\x00-\x09\x0b-\x1f]/g,' ').trim()
}
export async function legacyWord(file:File){
 if(file.size>10000000)throw Error('Choose a document under 10 MB.')
 const cfb=await import('cfb')
 const doc=cfb.read(new Uint8Array(await file.arrayBuffer()),{type:'array'})
 const bytes=(name:string)=>new Uint8Array(cfb.find(doc,name)?.content||[])
 const word=bytes('WordDocument')
 return wordStory(word,bytes(word[11]&2?'1Table':'0Table'))
}
