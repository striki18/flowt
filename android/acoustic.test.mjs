import test from 'node:test'
import assert from 'node:assert/strict'
import {detect,decodeFrames,attributedFillers,changes,corroborates} from './acoustic.mjs'
const user={speaker:'user',startMs:0,endMs:9000}
const uh=[.8,.1],um=[.1,.85],zero=[0,0]
test('mic counts are independent of caption timing and coach attribution',()=>{
  const pairs=[uh,uh,uh,zero,zero,zero,zero,um,um,um,um].flat()
  const mic=decodeFrames(pairs)
  assert.deepEqual(mic,[{label:'um',at:140,until:220}])
  assert.deepEqual(attributedFillers(mic,[user]),mic)
  assert.deepEqual(attributedFillers(mic,[user,{speaker:'coach',startMs:180,endMs:300}]),[])
  assert.deepEqual(attributedFillers(mic,[]),null)
  assert.equal(mic.length,1)
  assert.equal(attributedFillers(mic,[user,{speaker:'coach',startMs:100}]),null)
})
test('joins across a four-second seam without duplication or padding artefacts',async()=>{
  let calls=0
  const events=await detect(new Float32Array(80000),async()=>{
    const frame=Array(calls?99:249).fill(zero)
    const start=calls++?50:198
    frame.fill(uh,start,start+2)
    return {pairs:frame.flat()}
  })
  assert.deepEqual(events,[{at:3960,until:4040,label:'uh'}])
  await assert.rejects(detect(new Float32Array(16000),async()=>({pairs:[]})))
})
test('extra, missing and distant acoustic events veto agreement',()=>{
  const events=[{at:500,until:700}]
  const claims=[{second:.55,word:'uh'}]
  assert.equal(corroborates(events,claims),true)
  assert.equal(corroborates(null,claims),false)
  assert.equal(corroborates(events,[]),false)
  assert.equal(corroborates(events,[...claims,...claims]),false)
  assert.equal(corroborates(events,[{second:3,word:'uh'}]),false)
  assert.equal(corroborates([], [{second:3,word:'like'}]),true)
})
test('compares shared skills by name and keeps direction',()=>{
 const skill=(name,value)=>({name,value})
 assert.deepEqual(changes([skill('Pace',7),skill('Clarity',6.2),skill('Other',4)],
   [skill('Clarity',6.4),skill('Pace',6)]).map(s=>s.delta),[1,-.2])
})
