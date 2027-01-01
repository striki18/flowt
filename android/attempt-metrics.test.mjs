import test from 'node:test'
import assert from 'node:assert/strict'
import {attemptMetrics,reviewMoment,sameRetryPrompt} from './attempt-metrics.mjs'
import {speechWords} from './speech-words.mjs'
import {measure} from './measure.mjs'

const row={id:'one',finishedAt:1,recording:true,
  config:{itemId:'negotiation',prompts:['Offer a compromise'],context:'Scope',variant:2},
  score:{audioAnalyzed:true,coverage:{events:[{word:'um',second:2}]}}}
const mic={ok:true,first:1000,pace:130,longPauseCount:1,
  words:{aligned:true,consistent:true,matched:20,total:20,heard:19},
  acoustic:[{label:'um',at:1900,until:2200}],gaps:[{at:3000,length:2200}]}

test('a mismatch only blanks the metric it affects',()=>{
  assert.deepEqual(attemptMetrics(row,mic),{pace:130,fills:1,pauses:1})
  const bad={...mic,words:{...mic.words,heard:23},acoustic:[]}
  assert.deepEqual(attemptMetrics(row,bad),{pace:undefined,fills:undefined,pauses:1})
  assert.deepEqual(attemptMetrics(row,{...mic,reconstructed:true}),{})
})

test('replay points to learner evidence and chooses one correction',()=>{
  assert.equal(reviewMoment(row,mic).label,'Filler')
  const partial={...mic,words:null,acoustic:[{...mic.acoustic[0],label:'uh'}]}
  assert.equal(reviewMoment(row,partial).label,'Possible filler')
  assert.equal(reviewMoment(row,partial).correction,undefined)
  assert.equal(reviewMoment(row,{...partial,acoustic:[]}).label,'Pause · 2.2 s')
  assert.equal(reviewMoment(row,{...partial,acoustic:[]}).correction,undefined)
  assert.equal(reviewMoment(row,{...partial,acoustic:[],gaps:[{at:10,length:1790}]}).at,1000)
  assert.equal(reviewMoment({...row,recording:false},mic),null)
})

test('matching positive audio counts survive a Vosk miss, while zero requires usable agreement',()=>{
  for(const words of [null,{...mic.words,consistent:false,review:[3000]}]){
    assert.equal(attemptMetrics(row,{...mic,words}).fills,1)
  }
  const zero={...row,score:{...row.score,coverage:{events:[],uncertain:false}}}
  assert.equal(attemptMetrics(zero,{...mic,acoustic:[]}).fills,0)
  for(const measurement of [
    {...mic,acoustic:null},
    {...mic,acoustic:[],words:null},
    {...mic,acoustic:[],words:{...mic.words,consistent:false,review:[2000]}},
    {...mic,acoustic:[],words:{...mic.words,review:[2000]}},
  ]) assert.equal(attemptMetrics(zero,measurement).fills,undefined)
  assert.equal(attemptMetrics({...zero,score:{...zero.score,coverage:{events:[],uncertain:true}}},{...mic,acoustic:[]}).fills,undefined)
  assert.equal(attemptMetrics(row,{...mic,acoustic:[{...mic.acoustic[0],label:'uh'}]}).fills,undefined)
  assert.equal(attemptMetrics({...row,score:{...row.score,analytics:{fillers:51}}},mic).fills,undefined)
})

test('compare exact retries and reject changed prompts, conditions and private interview briefs',()=>{
  const next={...row,id:'two',finishedAt:2}
  assert.ok(sameRetryPrompt(row,next))
  for(const difference of [{variant:3},{context:'Different source'},{level:'advanced'},{prompts:['Set a deadline']}])
    assert.equal(sameRetryPrompt(row,{...next,config:{...next.config,...difference}}),false)
  const interview={...row,config:{...row.config,itemId:'interview'}}
  assert.equal(sameRetryPrompt(interview,{...next,config:interview.config}),false)
})

test('speech tokenization ignores punctuation and long pauses use a separate threshold',()=>{
  assert.deepEqual(speechWords('— I’ll re-check José, … okay.'),["i'll","re","check","josé","okay"])
  const sound=new Float32Array(8000*8)
  for(const [start,end] of [[1,2],[2.5,3.5],[5.4,7]])
    for(let i=start*8000;i<end*8000;i++)sound[Math.round(i)]=.24*Math.sin(i*Math.PI/32)
  const result=measure(sound,[{speaker:'user',text:'I’ll send the final draft to José.'}],8)
  assert.equal(result.pauseCount,2)
  assert.equal(result.longPauseCount,1)
  assert.equal(result.count,7)
})
