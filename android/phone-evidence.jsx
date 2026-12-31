import React,{useState} from 'react'
import {inspect,agrees} from './measure.mjs'
import {scope} from '../src/studio/account-session'

const key=r=>'flowt.phone-measure.v1'+scope+'.'+r.id
function read(r){
  try{
    const v=JSON.parse(localStorage.getItem(key(r)))
    if(v?.version===1&&v.finished===r.finishedAt&&v.duration===r.duration)return v
  }catch{}
}
export async function capture(r,blob,lost=0){
  const m=await inspect(blob,r,lost)
  m.finished=r.finishedAt;m.duration=r.duration
  try{localStorage.setItem(key(r),JSON.stringify(m))}catch{}
  return m
}
export function trusted(r){
  const m=read(r)
  return agrees(r,m)
}
export function PhoneEvidence({row,recording}){
  const [m,set]=useState(()=>read(row))
  const [state,status]=useState('')
  async function scan(){
    status('Checking…')
    try{
      const file=await fetch((await recording(row.id)).url,{signal:AbortSignal.timeout(30000)})
      if(!file.ok)throw Error()
      set(await capture(row,await file.blob()));status('')
    }catch{status('Recording unavailable')}
  }
  const seek=ms=>window.dispatchEvent(new CustomEvent('flowt:seek',{detail:{id:row.id,time:Math.max(0,ms/1000-.75)}}))
  const stamp=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')
  if(!m)return row.recording?<button className="min-h-11 text-sm underline" disabled={state==='Checking…'} onClick={scan}>{state||'Check recording on phone'}</button>:null
  if(!m.ok)return <p className="text-sm mt-3">Phone check inconclusive. Excluded from adaptive practice.</p>
  return <details className="mt-3 text-sm"><summary className="cursor-pointer py-3">Phone check · {m.pauseCount} pauses · ≈ {m.pace} words/min</summary>
    <p>Estimated from the recording and transcript, including pauses. {m.reconstructed?'Reconstructed timing. Excluded from adaptive practice.':''}</p>
    <p className="my-2">{(m.active/1000).toFixed(1)}s active · {m.repeats} adjacent repeats{m.span!=null?' · Pitch range '+m.span+' semitones':''}</p>
    {m.gaps.length>0&&<><strong>Longest pauses</strong><div className="flex flex-wrap gap-2">{m.gaps.slice(0,3).map(g=><button key={g.at} className="min-h-11 underline" disabled={!row.recording} onClick={()=>seek(g.at)}>{stamp(g.at)} · {(g.length/1000).toFixed(1)}s</button>)}</div></>}
    {row.recording&&m.sounds.length>0&&<><p>Isolated sounds · unclassified</p><div className="flex gap-3 flex-wrap">{m.sounds.slice(0,8).map(t=><button key={t} className="min-h-11 underline" onClick={()=>seek(t)}>{stamp(t)}</button>)}</div></>}
  </details>
}
