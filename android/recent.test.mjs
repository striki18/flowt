import test from 'node:test'
import assert from 'node:assert/strict'
import {recentDays} from './recent.mjs'
const key=d=>[d.getFullYear(),d.getMonth()+1,d.getDate()].join('-')
const now=new Date(2027,0,1,0,10)
const session=(day,overall,valid=true,title='Talk')=>({duration:45,finishedAt:+new Date(2027,0,day),config:{title},valid,score:{overall}})
const check=rows=>recentDays(rows,now,key,r=>r.valid,(a,b)=>a.config.title===b.config.title)
test('counts practice across midnight without giving credit to unverified scores',()=>{
 const {days,change}=check([session(1,8,false),session(0,7),session(-1,6)])
 assert.deepEqual(days.map(d=>[d.date,d.count,d.seconds,d.verified.length]),[['2027-1-1',1,45,0],['2026-12-31',1,45,1]])
 assert.equal(change,undefined)
})
test('only reports change for equivalent verified tasks',()=>{
 assert.equal(check([session(1,8),session(0,7,true,'Story')]).change,undefined)
 assert.equal(check([session(1,8),session(0,7.4)]).change.delta,.6)
 assert.equal(check([]).days[0].seconds,0)
})
