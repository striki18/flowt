import {Link} from "react-router"
import {scope} from "./account-session"

const key="flowt.speaking-tab"+scope
export function flowPath(){
  try {if(localStorage.getItem(key)==="apply")return "/studio/flow"} catch {}
  return "/studio/train"
}
export function rememberFlow(apply:boolean){
  try {localStorage.setItem(key,apply?"apply":"practice")} catch {}
}
export function FlowTabs({apply=false}:{apply?:boolean}){
 return <><h1 className="studio-heading mb-3 font-display text-4xl">Flow</h1>
 <nav aria-label="Flow sections" className="studio-segments mb-4">
 {[false,true].map(v=><Link key={String(v)} to={v?"/studio/flow":"/studio/train"} aria-current={v===apply?"page":undefined}>{v?"Scenarios":"Drills"}</Link>)}
 </nav></>
}
