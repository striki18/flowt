import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
const source=readFileSync(new URL('../src/studio/drop-speech.ts',import.meta.url),'utf8')
const code=ts.transpileModule(source.replace(/^import .*$/gm,'').replaceAll('export async','async'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText
function recognize(samples,decode,structured=false) {
 const mock=class {
   constructor(channels,frames,rate){assert.equal(channels,1);assert.equal(rate,16000)}
   async decodeAudioData(){return {getChannelData:()=>samples}}
 }
 const run=new Function('OfflineAudioContext','registerPlugin','Capacitor',code+(structured?';return recognizeDrop':';return transcribeDrop'))(mock,name=>{
   assert.equal(name,'DropSpeech')
   return {decode}
 },{getPlatform:()=> 'android'})
 return run(new Blob(['synthetic']))
}
test('offline packets preserve sample order, PCM bounds and the last partial chunk',async()=>{
 const calls=[]
 const samples=new Float32Array(32001)
 samples.set([-2,1,.5])
 assert.equal(await recognize(samples,async packet=>{
  calls.push(packet)
  return {text:packet.last?'five pm':'remind me tomorrow at'}
 }),'Remind me tomorrow at five pm')
 assert.equal(calls.length,2)
 assert.equal(calls[0].id,calls[1].id)
 assert.deepEqual(calls.map(c=>[c.index,c.last]),[[0,false],[1,true]])
 const first=Buffer.from(calls[0].pcm,'base64')
 assert.deepEqual([first.readInt16LE(0),first.readInt16LE(2)],[-32767,32767])
 assert.equal(Buffer.from(calls[1].pcm,'base64').length,2)
})
test('silence and native failure cannot fabricate notes or switch providers',async()=>{
 await assert.rejects(recognize(new Float32Array(100),async()=>({text:''})),/No English speech/)
 await assert.rejects(recognize(new Float32Array(100),async()=>{throw Error('offline failure')}),/offline failure/)
 assert.doesNotMatch(source,/fetch\(|getGeminiKey|transcribeNote\(/)
})

test('second pass only replaces a confident time suffix on explicit reminders',async()=>{
 const original='remind me to buy milk the noise was unclear'
 const clock='tomorrow at five p m'
 function words(text,start,conf){return text.split(' ').map((word,i)=>({word,start:i+start,end:i+start+.9,conf}))}
 const replay=conf=>recognize(new Float32Array(1200),async packet=>packet.timeOnly?
   {text:clock,words:words(clock,5,conf)}:{text:original,words:words(original,0,.8)})
 assert.equal(await replay(.99),'Remind me to buy milk tomorrow at five pm')
 assert.equal((await replay(.2)).toLowerCase(),original)
})

test('a timed request with a garbled opening needs a second command match',async()=>{
 const text='we really to buy bread tomorrow at three pm'
 const reply=(text,conf)=>({text,words:text.split(' ').map((word,i)=>({word,start:i*.25,end:i*.25+.22,conf}))})
 const run=confidence=>recognize(new Float32Array(31000),async p=>p.commandOnly?
   reply('remind me to',confidence):reply(text,.72))
 assert.equal(await run(.96),'Remind me to buy bread tomorrow at three pm')
 assert.equal((await run(.4)).toLowerCase(),text)
 const ordinary='i wanted to buy bread tomorrow at three pm'
 assert.equal((await recognize(new Float32Array(31000),async p=>{
   assert.equal(p.commandOnly,false)
   return reply(ordinary,.5)
 })).toLowerCase(),ordinary)
})

test('recovers a time inside a recognised reminder but ignores ordinary timed speech',async()=>{
 const reply=(text,confidence)=>({text,words:text.split(' ').map((word,i)=>({word,start:i*.3,end:i*.3+.2,conf:confidence}))})
 const spoken='also remind me to call at five pm it is urgent'
 const decode=clock=>p=>p.commandOnly?reply('[unk]',1):
   p.timeOnly?reply(clock,.9):reply(spoken,.61)
 const samples=new Float32Array(31000)
 const hint=await recognize(samples,decode('[unk] tomorrow at five pm [unk]'),true)
 assert.deepEqual(hint,{text:'Also remind me to call at five pm it is urgent',timeHint:'tomorrow at five pm',uncertain:true})
 const conflict=await recognize(samples,decode('tomorrow at five pm [unk] friday at five pm'),true)
 assert.equal(conflict.timeHint,undefined)
 const note=await recognize(samples,p=>p.timeOnly?
   reply('tomorrow at five pm',.94):reply('i am going to work at five pm',.59),true)
 assert.equal(note.timeHint,undefined)
})
