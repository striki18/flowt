import {useId,useRef,useState,type ReactNode} from 'react'
import type {retryComparison} from './track-progress'
import './report-charts.css'

export function ReportSlides({label,slides}:{label:string;slides:{label:string;content:ReactNode}[]}){
 const [active,setActive]=useState(0)
 const track=useRef<HTMLDivElement>(null)
 const id=useId()
 return <div className="report-slides">
   <div className="report-tabs" role="group" aria-label={label}>
     {slides.map((slide,index)=><button key={slide.label} type="button" aria-pressed={index===active}
       aria-controls={id+index} onClick={()=>{setActive(index);track.current?.scrollTo({left:index*track.current.clientWidth})}}>{slide.label}</button>)}
   </div>
   <div className="report-strip" ref={track} onScroll={event=>{
      const {scrollLeft,clientWidth}=event.currentTarget
      if(clientWidth)setActive(Math.min(slides.length-1,Math.max(0,Math.round(scrollLeft/clientWidth))))
   }}>
     {slides.map((slide,index)=><section className="report-slide" id={id+index} key={slide.label}
       aria-label={slide.label} inert={index!==active}>{slide.content}</section>)}
   </div>
   <div className="report-dots" aria-hidden="true">{slides.map((slide,index)=>
     <span key={slide.label} data-current={index===active}/>)}</div>
 </div>
}

export function ReportLine({points,maximum,label}:{points:{label:string;value:number}[];maximum?:number;label:string}){
 if(points.length<2)return null
 const max=Math.max(1,maximum??0,...points.map(point=>point.value))
 const coords=points.map((point,index)=>[18+284*index/(points.length-1),94-76*point.value/max])
 return <figure className="report-line">
   <svg viewBox="0 0 320 105" role="img" aria-label={label+': '+points.map(point=>point.label+' '+point.value).join(', ')}>
     {[18,43,68,94].map(y=><line key={y} x1="0" x2="320" y1={y} y2={y} className="report-gridline"/>)}
     <polyline points={coords.map(point=>point.join(',')).join(' ')} fill="none" className="report-line-stroke" strokeWidth="2.5"/>
     {coords.map(([x,y],index)=><circle key={index} cx={x} cy={y} r="3.7" className="report-line-dot"/>)}
   </svg>
   <figcaption>{points.map(point=><span key={point.label}>{point.label}</span>)}</figcaption>
 </figure>
}

export function DrillComparison({data}:{data:NonNullable<ReturnType<typeof retryComparison>['drill']>}){
 const label=data.unit==='goals'?'Goals met':data.label==='Sentence flow'?'Flow':data.label
 return <>
   <p className="report-chart-subtitle">{label} · {data.unit==='goals'?'matched goals':'coaching rating'}</p>
   <p className="report-chart-value">{data.first} → {data.final} <small>of {data.scale}</small></p>
   <ReportLine label={data.unit==='goals'?'Matched goals met':label} maximum={data.scale}
     points={[{label:'First take',value:data.first},{label:'Final take',value:data.final}]}/>
 </>
}

export function CommunicationComparison({data}:{data:ReturnType<typeof retryComparison>['communication']}){
 return <>
   <p className="report-chart-subtitle">First vs final · matched coaching evidence</p>
   <div className="report-legend"><span>First</span><span>Final</span></div>
   <ul className="report-pair">{data.map(row=><li key={row.skill}>
     <span>{row.skill==='Sentence flow'?'Flow':row.skill}</span>
     <div className="report-bar-pair">
       {(['first','final'] as const).map(take=><span key={take} className={'report-bar '+take} role="img"
         aria-label={(take==='first'?'First':'Final')+' take: '+(row.scale===1?(row[take]?'Met':'Not yet'):row[take]+' out of 10')}>
         <i style={{width:100*row[take]/row.scale+'%'}}/>
       </span>)}
     </div>
   </li>)}</ul>
   <p className="report-chart-foot">Only skills reviewed on both takes are shown.</p>
 </>
}
