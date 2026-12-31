// Keep only aggregate agreement and candidate times. Never persist a second transcript.
const words=text=>text.toLowerCase().replaceAll('’',"'").match(/[a-z0-9]+(?:'[a-z]+)*/g)||[]
const hesitation=/^(?:u+h*m+|u+h+|a+h+|e+rm*|h*m{2,}|eh+)$/
function overlap(a,b){
  const row=new Uint32Array(b.length+1)
  for(const word of a){
    let diagonal=0
    for(let j=1;j<=b.length;j++){
      const prev=row[j]
      row[j]=word===b[j-1]?diagonal+1:Math.max(prev,row[j-1])
      diagonal=prev
    }
  }
  return row[b.length]
}
export function checkWords(row,tokens){
  const turns=row.transcript, users=turns.filter(t=>t.speaker==='user')
  const dialogue=turns.some(t=>t.speaker==='coach')
  if(!users.length||!tokens?.length)return null
  const inside=(t,ms)=>ms>=t.startMs&&ms<t.endMs
  const groups=users.map(()=>[])
  for(const w of tokens){
    if(!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<0||w.end<=w.start||
      w.end>row.duration+1||!Number.isFinite(w.conf)||w.conf<.65||!w.word)continue
    const ms=(w.start+w.end)*500
    if(dialogue&&turns.some(t=>t.speaker!=='user'&&inside(t,ms)))continue
    const i=dialogue?users.findIndex(t=>inside(t,ms)):0
    if(i>=0)groups[i].push(w)
  }
  let matched=0,total=0,heard=0,repeats=0,missing=false
  const candidates=[]
  for(let i=0;i<(dialogue?users.length:1);i++){
    const a=words(dialogue?users[i].text:users.map(t=>t.text).join(' '))
    const g=groups[i],b=g.map(w=>w.word.toLowerCase())
    if(a.length*b.length>16000000)return null
    const n=overlap(a,b)
    if(a.length>=3&&n<a.length*.5)missing=true
    matched+=n;total+=a.length;heard+=b.length
    for(let j=0;j<b.length;j++){
      const word=b[j],next=b[j+1]
      if(j&&word===b[j-1]&&g[j].start-g[j-1].end<.6)repeats++
      const label=word==='i'&&next==='mean'?'i mean':word==='you'&&next==='know'&&g[j+1].start-g[j].end<.5?'you know':word
      if(hesitation.test(label)||['so','like','you know','basically','actually','well','right','literally','i mean'].includes(label))
        candidates.push({label,at:g[j].start,conf:g[j].conf})
    }
  }
  const events=row.score.coverage?.events||[]
  const used=new Set()
  let verified=0
  for(const e of events){
    const label=words(e.word||'').join(' ')
    const hit=candidates.find(c=>!used.has(c)&&c.conf>=.8&&Math.abs(e.second-c.at)<=.65&&
      (label===c.label||hesitation.test(label)&&hesitation.test(c.label)))
    if(hit){used.add(hit);verified++}
  }
  const unmatched=candidates.filter(c=>!used.has(c)&&hesitation.test(c.label))
  const aligned=!missing&&matched>=3&&matched>=.75*Math.max(total,heard)
  const consistent=aligned&&verified===events.length&&verified===row.score.analytics?.fillers&&
    !unmatched.length&&!row.score.coverage?.uncertain
  return {heard,matched,total,aligned,repeats,verified,consistent,
    review:unmatched.slice(0,12).map(c=>Math.round(c.at*1000))}
}
