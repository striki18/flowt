import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
const source=readFileSync(new URL('../src/studio/active-clock.ts',import.meta.url),'utf8')
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
const {ActiveClock}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))
test('active clock excludes setup, pause and disconnected wall time',()=>{
  let time=0;const clock=new ActiveClock(()=>time)
  time=4000;assert.equal(clock.milliseconds,0)
  clock.start();time=6500;assert.equal(clock.milliseconds,2500)
  clock.pause();time=25000;assert.equal(clock.milliseconds,2500)
  clock.start();time=27000;assert.equal(clock.milliseconds,4500)
  clock.pause();clock.pause();assert.equal(clock.seconds,4)
  clock.reset();assert.equal(clock.milliseconds,0);assert.equal(clock.running,false)
})
test('active clock caps session at the supported 20-minute boundary',()=>{
  let time=0;const clock=new ActiveClock(()=>time);clock.start();clock.start();time=1800000
  assert.equal(clock.seconds,1200);clock.pause();assert.equal(clock.milliseconds,1200000)
})
