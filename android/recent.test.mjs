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

import {trends} from './recent.mjs'
test('per-skill trends use equal windows and avoid missing or tiny changes',()=>{
 const rows=[8,7,7,6,2].map(value=>({score:{skills:[{name:'Pace',value}]}}))
 assert.deepEqual(trends(rows),[{name:'Pace',delta:1,direction:'Up'}])
 assert.deepEqual(trends(rows.slice(0,1)),[])
 rows[0].score.skills[0].value=7.3
 assert.equal(trends(rows.slice(0,2))[0].direction,'Steady')
 rows[0].score.skills=[]
 assert.deepEqual(trends(rows),[])
})

import {progress,recurring} from './recent.mjs'
test('one change per matching attempt, skips newer unverified or unrelated results',()=>{
 const rows=[1,2,3,4].map(id=>({id,finishedAt:id,score:{overall:id,skills:[{name:'Clarity',value:id}]}}))
 const m=progress(rows,r=>r.id!==3,(a,b)=>b.id!==2)
 assert.equal(m.current.id,4)
 assert.equal(m.prior.id,1)
 assert.equal(progress(rows,()=>false,()=>true).current,undefined)
 assert.deepEqual(recurring(m.valid),[{name:'Clarity',low:3,total:3}])
 assert.deepEqual(recurring(m.valid.slice(0,1)),[])
})
