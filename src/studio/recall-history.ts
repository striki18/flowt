import {useEffect, type RefObject} from "react"
import {get,update} from "./library-store"

export type Source={page:number,start:number,end:number,text:string}
type RecordRow={page:number,start:number,end:number,seen:number,due?:number,interval?:number}
type History=Record<string,RecordRow>
const key=(book:string)=>"recall:"+book
const id=(s:RecordRow|Source)=>[s.page,s.start,s.end].join(":")
const segmenter=typeof Intl.Segmenter==="function"?new Intl.Segmenter("en",{granularity:"sentence"}):null

function ranges(page:number,text:string):Source[]{
  const pieces=segmenter?Array.from(segmenter.segment(text),x=>({start:x.index,text:x.segment})):
    [{start:0,text}]
  return pieces.map(x=>({page,start:x.start,end:x.start+x.text.length,text:x.text.trim()}))
    .filter(x=>x.text.length>=15)
}

function record(book:string,rows:Source[]){
  if(!rows.length)return
  void update<History>(key(book),old=>{
    const next=old||{}
    for(const row of rows){
      const {page,start,end}=row
      next[id(row)]??={page,start,end,seen:Date.now()}
    }
    return next
  }).catch(()=>{}) // Failed writes leave content ineligible.
}

export function heard(book:string,pages:string[],page:number,from:number){
  record(book,ranges(page,pages[page]).filter(s=>s.start>=from))
}

export async function sources(book:string,pages:string[]){
  const history=await get<History>(key(book))||{}
  const now=Date.now()
  const rows=Object.values(history).filter(x=>pages[x.page] && (!x.due||x.due<=now))
    .sort((a,b)=>(a.due??Infinity)-(b.due??Infinity)||b.seen-a.seen||b.page-a.page)
  const seen=new Set<string>()
  const selected:Source[]=[]
  for(const row of rows){
    const text=pages[row.page].slice(row.start,row.end).trim()
    if(!text||seen.has(text))continue
    seen.add(text)
    selected.push({...row,text})
    if(selected.length===10)break
  }
  return {selected,covered:Object.keys(history).length>0}
}

export function revise(book:string,pages:string[],s:Source,remembered:boolean){
  return update<History>(key(book),old=>{
    const row=old?.[id(s)]
    if(row){
      row.interval=remembered?Math.min(30,(row.interval||0)*2||1):0
      row.due=Date.now()+(row.interval?row.interval*86400000:600000)
      for(const other of Object.values(old||{})){
        if(pages[other.page]?.slice(other.start,other.end).trim()===s.text){
          other.due=row.due
          other.interval=row.interval
        }
      }
    }
    return old||{}
  })
}

// Position alone is not evidence. Only count whole sentences that stayed on screen.
export function useReadingCoverage(book:string|undefined,pages:string[],pane:RefObject<HTMLElement|null>,enabled:boolean){
  useEffect(()=>{
    const el=pane.current
    if(!book||!el||!enabled)return
    const completed=new Set<string>()
    let since=performance.now()
    const reset=()=>{since=performance.now()}
    const sample=()=>{
      if(document.hidden||document.querySelector('dialog[open],.reader-options[open]')){reset();return}
      const seconds=(performance.now()-since)/1000
      if(seconds<2)return
      const box=el.getBoundingClientRect()
      const top=Math.max(box.top,0),bottom=Math.min(box.bottom,innerHeight)
      if(bottom<=top)return
      let lo=0,hi=el.children.length
      while(lo<hi){
        const mid=(lo+hi)>>1
        if(el.children[mid].getBoundingClientRect().bottom<top)lo=mid+1
        else hi=mid
      }
      const eligible:Source[]=[]
      let words=0
      for(let i=lo;i<el.children.length;i++){
        const p=el.children[i]
        if(p.getBoundingClientRect().top>=bottom)break
        if(!pages[i]||p.textContent!==pages[i])continue
        const walker=document.createTreeWalker(p,NodeFilter.SHOW_TEXT)
        let pos=0,node=walker.nextNode()
        const point=(target:number):[Node,number]|null=>{
          while(node&&pos+(node.textContent?.length||0)<target){
            pos+=node.textContent?.length||0
            node=walker.nextNode()
          }
          return node?[node,target-pos]:null
        }
        for(const s of ranges(i,pages[i])){
          const a=point(s.start),b=point(s.start+s.text.length)
          if(!a||!b)continue
          const r=document.createRange()
          r.setStart(...a);r.setEnd(...b)
          const rect=r.getBoundingClientRect()
          if(!rect.height||rect.top<top-1||rect.bottom>bottom+1)continue
          if(![rect.top+2,rect.bottom-2].every(y=>p.contains(document.elementFromPoint(rect.left+2,y))))continue
          words+=s.text.split(/\s+/).length
          if(seconds<words/4||completed.has(id(s)))continue
          completed.add(id(s))
          eligible.push(s)
        }
      }
      record(book,eligible)
    }
    const timer=setInterval(sample,750)
    document.addEventListener("scroll",reset,true)
    document.addEventListener("visibilitychange",reset)
    window.addEventListener("resize",reset)
    return ()=>{
      clearInterval(timer)
      document.removeEventListener("scroll",reset,true)
      document.removeEventListener("visibilitychange",reset)
      window.removeEventListener("resize",reset)
    }
  },[book,pages,pane,enabled])
}
