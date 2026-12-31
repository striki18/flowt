import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkWords} from './word-check.mjs'

const tokens=text=>text.split(' ').map((word,i)=>({word,start:i*.4,end:i*.4+.3,conf:.96}))
function session(text,events=[]){
  return {duration:10,transcript:[{speaker:'user',text,startMs:0,endMs:5000}],
    score:{coverage:{events},analytics:{fillers:events.length}}}
}
test('matching spoken words do not turn meaningful like and so into fillers',()=>{
  const text='i like coffee so i make it daily'
  const m=checkWords(session(text),tokens(text))
  assert.equal(m.consistent,true)
  assert.equal(m.verified,0)
  assert.equal(m.matched,8)
  assert.ok(!JSON.stringify(m).includes('coffee'))
})
test('unconfirmed vocalisations are review points, never auto-scored',()=>{
  const text='i um like it'
  const r=session(text)
  assert.deepEqual(checkWords(r,tokens(text)).review,[400])
  assert.equal(checkWords(r,tokens(text)).consistent,false)
  const event={second:.42,word:'um'}
  assert.equal(checkWords(session(text,[event]),tokens(text)).consistent,true)
  for(const events of [[event,event],[{...event,second:3}],[{...event,word:'like',second:4}]]){
    assert.equal(checkWords(session(text,events),tokens(text)).consistent,false)
  }
})
test('dialogue rejects coach speech, absent replies and low confidence',()=>{
  const r=session('it is ready')
  r.transcript[0].startMs=1200
  r.transcript.unshift({speaker:'coach',text:'well um now',startMs:0,endMs:1200})
  const clip=tokens('well um now it is ready')
  const m=checkWords(r,clip)
  assert.equal(m.heard,3)
  assert.equal(m.consistent,true)
  assert.equal(checkWords(r,clip.slice(0,3)).consistent,false)
  assert.equal(checkWords(r,clip.map(t=>({...t,conf:.2}))).consistent,false)
  assert.equal(checkWords(r,[]),null)
})
test('wrong order, uncertainty and unverifiable times cannot earn agreement',()=>{
  const r=session('please call me later')
  assert.equal(checkWords(r,tokens('later me call please')).consistent,false)
  r.score.coverage.uncertain=true
  assert.equal(checkWords(r,tokens('please call me later')).consistent,false)
  assert.equal(checkWords(r,tokens('please call me later').map(t=>({...t,start:NaN}))).heard,0)
})
