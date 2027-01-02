const { chromium, devices } = require('playwright')
const { createServer } = require('node:http')
const { existsSync, createReadStream, statSync } = require('node:fs')
const { resolve, extname, sep } = require('node:path')
const assert = require('node:assert/strict')

const quote = 'Can you tell me your daily ticket volume?'
const config = {
  track:'flow', itemId:'fixture-buyer', title:'Fixture sales call', other:'Buyer',
  context:'Discovery practice', prompts:['Ask about the workload'], scenarioId:'fixture', mode:'full', level:'beginner',
}
const now = Date.now()
function attempt(id, offset, achieved) {
  return {
    id, config, finishedAt:now-offset, duration:80, recording:false, turns:1,
    transcript:[{speaker:'user',text:quote,startMs:0,endMs:4000}],
    score:{
      source:'gemini', status:'scored', overall:7, model:'fixture', rubricVersion:'flowt-v4',
      feedback:'You asked about workload.', exercise:'Connect the offer to daily volume.',
      audioAnalyzed:false, coverage:{eligible:true,needsRecording:[]}, coachedFrom:achieved?'fixture-first':undefined,
      goals:[{label:'Discover the buyer’s priority',status:achieved?'achieved':'developing',quote,turn:0,note:'You asked about daily ticket volume.'}],
      skills:[{name:'Clarity',value:achieved?8:6,evidence:[quote],issue:'Clarify the scope of the question.',correction:'Use the workload to explain the pilot.'}],
      coaching:{suggestion:'Use the buyer’s answer before offering a pilot.',why:'It helps you fit the next step to their workload.',example:'What does a typical day look like?',quote},
      coachingTakes:[{first:0,last:0,prompt:1,ratings:[{skill:'Sentence flow',value:achieved?8:6,quote}]}],
    },
  }
}
const first=attempt('fixture-first',100000,false)
const final=attempt('fixture-final',3000,true)
const partial={
  ...first,id:'fixture-missing',config:{...config,title:'Fixture partial call'},
  score:{...first.score,status:'insufficient_evidence',overall:null,coverage:{eligible:false,needsRecording:['Pace']},
    goals:[],skills:[],coachingTakes:[],coaching:undefined},
}
const changedPrompt={...final,id:'fixture-changed-prompt',finishedAt:now-4000,
  config:{...config,title:'Fixture changed prompt',context:'A different buyer objection'}}
const internal={...final,id:'fixture-internal',finishedAt:now-4500,
  config:{...config,track:'train',itemId:'state-point-first',mode:undefined,title:'Fixture in-session retries'},
  transcript:[{speaker:'user',text:quote},{speaker:'coach',text:'Try again.'},{speaker:'user',text:quote}],
  score:{...final.score,coachedFrom:undefined,breakdown:{task:['Clarity','Structure']},
    coachingTakes:[
      {first:0,last:0,prompt:0,ratings:[{skill:'Sentence flow',value:5,quote}]},
      {first:2,last:2,prompt:0,ratings:[{skill:'Sentence flow',value:8,quote}]},
    ]},
}

async function serve(directory){
  const root=resolve(directory)
  const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json'}
  const server=createServer((request,response)=>{
    const path=resolve(root,'.'+new URL(request.url,'http://localhost').pathname)
    const file=path.startsWith(root+sep)&&existsSync(path)&&statSync(path).isFile()?path:resolve(root,'index.html')
    response.setHeader('content-type',types[extname(file)]||'application/octet-stream')
    createReadStream(file).pipe(response)
  })
  await new Promise(done=>server.listen(0,'127.0.0.1',done))
  return server
}

async function check(browser,name,directory){
  const server=await serve(directory)
  const page=await browser.newPage({...devices['Pixel 7'],serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.setDefaultTimeout(9000)
  try{
    if(name==='android')await page.addInitScript(()=>{
      window.androidBridge={postMessage(){}}
      const methods=names=>names.map(name=>({name,rtype:'promise'}))
      window.Capacitor={
        PluginHeaders:[
          {name:'App',methods:[...methods(['getLaunchUrl','removeListener']),{name:'addListener',rtype:'callback'}]},
          {name:'LocalNotifications',methods:[...methods(['checkPermissions','createChannel','getPending','checkExactNotificationSetting']),{name:'addListener',rtype:'callback'}]},
        ],
        nativePromise:async(_plugin,method)=>{
          if(method==='checkPermissions')return {display:'denied'}
          if(method==='getPending')return {notifications:[]}
          if(method==='checkExactNotificationSetting')return {exact_alarm:'denied'}
          return {}
        },
        nativeCallback:()=>Promise.resolve('fixture-callback'),
      }
    })
    await page.route('**/functions/v1/flowt-api',route=>route.fulfill({
      json:{workspace:{sessions:[final,first,partial,changedPrompt,internal],used:{},settings:{accent:'uk',record:true,readAloud:true}},geminiConfigured:true},
    }))
    const origin='http://127.0.0.1:'+server.address().port
    await page.goto(origin+'/studio/track')
    await page.getByLabel('Track date range').selectOption('7d')
    await page.getByRole('button',{name:'By drill',exact:true}).click()
    await page.getByRole('heading',{name:'Recent drills',exact:true}).waitFor()
    await page.getByRole('region',{name:'First vs final',exact:true}).getByRole('button',{name:'Communication',exact:true}).click()
    await page.getByRole('button',{name:'Activity',exact:true}).click()
    await page.getByRole('link',{name:'Session history',exact:true}).click()
    await page.getByRole('button',{name:/Fixture sales call/}).first().click()
    const card=page.getByRole('region',{name:'Session scorecard'})
    const layout=await card.evaluate(node=>{
      const tabs=node.querySelector('.report-tabs')
      const label=[...tabs.querySelectorAll('button')].at(-1)
      const canvas=node.querySelector('.report-strip')
      const theme=getComputedStyle(node)
      return {padding:theme.paddingInlineStart,wrap:getComputedStyle(label).whiteSpace,
        width:canvas.clientWidth,slideWidth:canvas.querySelector('.report-slide').clientWidth,
        labelFits:label.scrollWidth<=label.clientWidth}
    })
    assert.equal(layout.padding,'0px')
    assert.equal(layout.wrap,'nowrap')
    assert.ok(layout.labelFits)
    assert.ok(Math.abs(layout.width-layout.slideWidth)<=2)
    await card.getByRole('heading',{name:'What worked',exact:true}).waitFor()
    await card.getByRole('heading',{name:'What needs improvement',exact:true}).waitFor()
    await card.getByRole('button',{name:'Sales call',exact:true}).click()
    await card.getByRole('img',{name:/Matched goals met/}).waitFor()
    await card.getByRole('button',{name:'Communication',exact:true}).click()
    await card.getByRole('img',{name:'Final take: 8 out of 10'}).first().waitFor()
    assert.equal(await card.locator(':scope > :last-child h3').textContent(),'Delivery check')
    assert.equal(await card.getByText(/possible filler|filler clip/i).count(),0)
    await page.goto(origin+'/studio/track?section=history&session=fixture-missing')
    await card.getByText('Couldn’t verify',{exact:true}).waitFor()
    await card.getByRole('button',{name:'Sales call',exact:true}).click()
    await card.getByText('Repeat this exercise to compare the same drill goals.').waitFor()
    assert.equal(await card.locator('svg[aria-label^="Matched goals"]').count(),0)
    await page.goto(origin+'/studio/track?section=history&session=fixture-changed-prompt')
    await card.getByRole('button',{name:'Sales call',exact:true}).click()
    await card.getByText('Repeat this exercise to compare the same drill goals.').waitFor()
    await card.getByRole('button',{name:'Communication',exact:true}).click()
    await card.getByText('No shared communication assessments yet.').waitFor()
    await page.goto(origin+'/studio/track?section=history&session=fixture-internal')
    await card.getByRole('button',{name:'Drill',exact:true}).click()
    await card.getByRole('img',{name:/Flow: First take 5, Final take 8/}).waitFor()
    await card.getByRole('button',{name:'Communication',exact:true}).click()
    await card.getByRole('img',{name:'Final take: 8 out of 10'}).waitFor()
    assert.deepEqual(errors,[])
    console.log(name+': Track, paired scorecard, missing evidence and delivery order passed')
  }finally{
    await page.close()
    server.closeAllConnections()
    await new Promise(done=>server.close(done))
  }
}

;(async()=>{
  const browser=await chromium.launch()
  try{
    await check(browser,'web','dist')
    await check(browser,'android','android/build/phone/dist')
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
