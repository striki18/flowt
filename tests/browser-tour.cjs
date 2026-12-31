const {chromium}=require("playwright")
const {spawn}=require("node:child_process")
const assert=require("node:assert/strict")
const origin=process.env.FLOWT_ORIGIN||"http://127.0.0.1:5421"
const server=process.env.FLOWT_ORIGIN?null:spawn(process.execPath,["node_modules/vite/bin/vite.js","preview","--host","127.0.0.1","--port","5421","--strictPort"])
;(async()=>{
 let browser
 try{
 if(server)for(let i=0;i<100;i++){if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;await new Promise(r=>setTimeout(r,150))}
 browser=await chromium.launch(process.env.CHROME?{channel:"chrome"}:{})
 const p=await browser.newPage({viewport:{width:360,height:748},serviceWorkers:"block",reducedMotion:"reduce"})
 p.setDefaultTimeout(6000)
 const errors=[]
 p.on("pageerror",e=>errors.push(e.message))
 await p.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
 const button=name=>p.getByRole("button",{name,exact:true})
 await p.goto(origin)
 await button("Open Studio").waitFor()
 for(const [width,height] of [[320,568],[360,748],[430,900],[1024,768],[1440,900]]){
 await p.setViewportSize({width,height})
 for(let i=0;i<8;i++){
 const step=p.locator('.flow-tour nav button').nth(i+1)
 await step.click()
 await p.locator('[aria-current=step]').waitFor()
 const box=await p.evaluate(()=>{const el=document.querySelector('.tour-scene');return [document.documentElement.scrollWidth,document.querySelector('.tour-open').getBoundingClientRect().bottom,el.scrollHeight-el.clientHeight]})
 assert(box[0]<=width&&box[1]<=height+1&&box[2]<3,JSON.stringify([width,i,box]))
 if(i===5){await button('Cancel').click();await p.getByText('Saved as a note. No alert.').waitFor();await button('Try again').click();await button('Confirm').click();await p.getByText(/Call John · Confirmed/).waitFor()}
 }
 }
 await p.keyboard.press('ArrowLeft')
 await p.getByText('Call John now').waitFor()
 await button('Open Studio').click()
 await p.waitForURL('**/studio/notes')
 await p.goto(origin)
 await p.waitForURL('**/studio/notes')
 await p.getByRole('link',{name:'Flowt home'}).click()
 await button('Skip').click()
 await p.getByRole('navigation',{name:'Studio',exact:true}).getByText('Flow',{exact:true}).click()
 await p.getByText('What would you like to improve?').waitFor()
 await button('Skip').click()
 await p.getByText('Speaking drills',{exact:true}).waitFor()
 assert.deepEqual(errors,[])
 console.log("All tour screens, reminder choices, returning visit, replay and Flow goals passed")
 }finally{await browser?.close();server?.kill()}
})()
