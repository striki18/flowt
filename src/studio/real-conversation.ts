import {scope} from './account-session'

export const situations=[
 ['Give an update','state-point-first','business-update'],
 ['Ask for something','be-precise','business-brief'],
 ['Disagree','support-opinion','business-disagree'],
 ['Handle an objection','handle-the-derail','negotiation-protect-value'],
 ['Clarify confusion','explain-simply','business-scope'],
 ['Agree a next step','business-recap','negotiation-close']
] as const
const key='flowt.real-conversations.v1'+scope
export type RealConversation={id:string;situation:string;outcome:string;kind:number;createdAt:number;
 report?:{result:'Yes'|'Partly'|'Not yet'|'Didn’t happen';note:string;at:number}}
export function recentConversations():RealConversation[]{
 try{return JSON.parse(localStorage.getItem(key)||'[]')}catch{return []}
}
export function saveConversation(item:RealConversation){
 const rows=recentConversations()
 const index=rows.findIndex(row=>row.id===item.id)
 if(index===-1)rows.unshift(item)
 else rows[index]=item
 localStorage.setItem(key,JSON.stringify(rows.slice(0,100)))
}
