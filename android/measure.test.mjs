import test from 'node:test'
import assert from 'node:assert/strict'
import {measure} from './measure.mjs'
const speech=new Float32Array(48000)
function tone(a,b,hz){for(let n=a*8000;n<b*8000;n++)speech[n]=.22*Math.sin(n*Math.PI*hz/4000)}
tone(.1,.18,100);tone(1,3,125);tone(4,5,200)
const user={speaker:'user',startMs:1000,endMs:5000,text:'Today I I went out walking'}
test('excludes clicks, trailing silence and measures pitch change and gaps',()=>{
 const m=measure(speech,[user],6)
 assert.equal(m.first,1000);assert.equal(m.active,3000);assert.equal(m.pace,90)
 assert.equal(m.repeats,1);assert.equal(m.pauseCount,1);assert.equal(m.gaps[0].length,1000)
 assert.ok(m.span>=7&&m.span<=9);assert.equal(m.ok,true)
})
test('reject silence, clipping, audio loss and impossible word rates',()=>{
 for(const pcm of [new Float32Array(48000),new Float32Array(48000).fill(1)])assert.equal(measure(pcm,[user],6).ok,false)
 assert.equal(measure(speech,[user],6,2000).ok,false)
 assert.equal(measure(speech,[{...user,text:'a '.repeat(160)}],6).ok,false)
})
test('coach turns cannot inflate the learner time or introduce pauses',()=>{
 const m=measure(speech,[{speaker:'coach',startMs:0,endMs:3000},{...user,startMs:4000,text:'I can'}],6)
 assert.equal(m.active,1000);assert.equal(m.pauseCount,0)
})
test('flag inferred timing for exclusion',()=>{
 assert.equal(measure(speech,[{speaker:'coach',endMs:500},{...user,startMs:4800}],6).reconstructed,true)
})
import {agrees} from './measure.mjs'
test('retention requires audio, duration and transcript agreement',()=>{
 const m=measure(speech,[user],6)
 const r={config:{itemId:'solo'},score:{coverage:{},analytics:{words:6,speakingSeconds:3,elapsedPace:90}}}
 assert.equal(agrees(r,m),true)
 for(const invalid of [undefined,{...m,reconstructed:true},{...m,ok:false},{...m,active:9000},{...m,count:50},{...m,pace:140}])
   assert.equal(agrees(r,invalid),false)
 r.score.coverage.assisted=true
 assert.equal(agrees(r,m),false)
 r.score.coverage.assisted=false
 r.config.itemId='no-fillers'
 assert.equal(agrees(r,m),false)
 r.score.analytics.fillers=1
 r.score.coverage.events=[{second:100}]
 assert.equal(agrees(r,m),false)
 r.score.coverage.events=[{second:1.4}]
 assert.equal(agrees(r,m),true)
})

test('short breaks count in elapsed pace without becoming reported pauses',()=>{
 const pcm=new Float32Array(8*8000)
 for(const [from,to] of [[.7,2],[2.2,3.5],[3.7,5]])for(let i=from*8000;i<to*8000;i++)
   pcm[Math.round(i)]=.24*Math.sin(i*Math.PI/32)
 const result=measure(pcm,[{...user,text:'one two three four five six seven eight'}],8)
 assert.equal(result.pauseCount,0)
 assert.ok(result.elapsed>result.active)
 assert.ok(result.pace<Math.round(480000/result.active))
 const row={config:{itemId:'solo'},score:{coverage:{},analytics:{words:8,speakingSeconds:result.active/1000,elapsedPace:result.pace,pauses:{count:8}}}}
 assert.equal(agrees(row,result),false)
})

test('a coach opening and a reply inside a learner caption add zero speech time or pauses',()=>{
 const silent=new Float32Array(8000*10),mixed=silent.slice()
 function play(pcm,start,end){for(let i=start*8000;i<end*8000;i++)pcm[i]=.2*Math.sin(i*Math.PI/32)}
 for(const [a,b] of [[2,3],[5,6],[7,8]]){play(silent,a,b);play(mixed,a,b)}
 play(mixed,.1,1.95);play(mixed,3,5)
 const turns=[{speaker:'coach',startMs:0,endMs:2000,text:'Coach opening'},
  {speaker:'user',startMs:1800,endMs:8100,text:'Here are the details of the trial'},
  {speaker:'coach',startMs:3000,endMs:5000,text:'Coach reply'}]
 const clean=measure(silent,turns,10),actual=measure(mixed,turns,10)
 assert.equal(actual.active,clean.active)
 assert.equal(actual.pace,clean.pace)
 assert.equal(actual.pauseCount,1)
 assert.equal(actual.gaps[0].at,6000)
})
