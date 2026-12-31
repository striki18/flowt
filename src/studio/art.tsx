const inks=[
 ['#dae7e5','#dd8050','#275873','#132d50'],
 ['#f6ddae','#c75534','#a75236','#303654'],
 ['#b6d6ee','#faf3d6','#438497','#1e4454'],
 ['#f2d6cc','#fff8dd','#967198','#353259'],
 ['#ffedc6','#f6ac5f','#3b786f','#163d3e']
]
import {useState} from 'react'
export function Artwork({title,cover,author,banner=false}:{title:string;author?:string;cover?:string;banner?:boolean}){
 const [broken,fail]=useState('')
 const seed=Array.from(title).reduce((sum,c)=>(31*sum+c.charCodeAt(0))>>>0,0)
 const [sky,sun,rock,ink]=inks[seed%inks.length]
 const x=42+seed%113
 return <span aria-hidden="true" className={'print-art'+(banner?' banner':'')} style={{background:sky}}>
   {broken!==cover&&cover?.startsWith('data:image/jpeg;base64,')?<img src={cover} alt="" onError={()=>fail(cover)}/>:<>
   <svg viewBox="0 0 200 180" preserveAspectRatio="xMidYMid slice">
     <circle cx={x} cy="77" r="28" fill={sun}/>
     {seed%3===0?<g>
       <path fill={rock} d="M0 137V86h24V70h17v-9h6v9h13v21h12V76h16v62Z M121 136V64h22v31h8V81h13V56h14v13h22v68Z"/>
       <path fill={ink} d="M0 104h24V93h13v18h33v19h72V89h19v25h39v66H0Z"/>
       <path fill={sky} d="M0 134H200L130 146 150 152 0 160Z"/>
       <path stroke={sun} strokeWidth="2" d="M44 88h7m-7-7h7m80-4h7m-7 7h7M9 97h8"/>
     </g>:seed%3===1?<g>
       <path fill={rock} d="M0 100Q65 67 96 101T200 91V180H0Z"/>
       <path fill={ink} d="M0 114Q80 150 200 106V180H0Z"/>
       <path fill={sun} d="M132 113Q45 126 112 139T72 180H20Q158 157 100 144T132 113Z"/>
       {[14,35,46,153,178,192].map((v,i)=><path key={v} fill={ink} transform={'translate('+v+' '+(124-i%3*7)+') scale('+(1-i%3*.18)+')'} d="M0-56l-13 35h6l-10 24h34L7-21h6Z"/>)}
     </g>:<>
     <path fill={rock} d={'M0 108L44 '+(51+seed%48)+' 88 100 135 74 200 100V180H0Z'}/>
     <path fill={ink} d="M0 92L20 104 30 102 66 122 104 126 152 103 174 101 200 86V180H0Z"/>
     <path fill={sky} d="M0 126H200V159L131 143 117 142 166 134 75 131 27 141 0 139Z"/>
     <path stroke={ink} strokeWidth="1.4" d="M105 58q5-3 9 2 4-6 9-5m4-9q4-2 7 2 3-4 6-4" fill="none"/>
     <path fill={sun} d="M90 133l10-14v14zm12 0v-10l7 10z"/>
   </>}
   </svg>
   {!banner&&<b>{title.replace(/\.(pdf|txt|epub|md)$/i,'').slice(0,68)}</b>}
   {!banner&&author&&<small className="absolute inset-x-1 bottom-1 truncate text-center text-white">{author}</small>}
   </>}
 </span>
}
