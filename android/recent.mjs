export function recentDays(sessions,now,key,trusted,comparable){
  const dates=[0,1].map(offset=>key(new Date(now.getFullYear(),now.getMonth(),now.getDate()-offset)))
  const days=dates.map(date=>{
    const list=sessions.filter(r=>key(new Date(r.finishedAt))===date).sort((a,b)=>b.finishedAt-a.finishedAt)
    const verified=list.filter(trusted)
    return {date,count:list.length,verified,seconds:Math.round(list.reduce((n,r)=>n+r.duration,0))}
  })
  for(const current of days[0].verified){
    const previous=days[1].verified.find(r=>comparable(current,r))
    if(previous)return {days,change:{title:current.config.title,delta:Math.round((current.score.overall-previous.score.overall)*10)/10}}
  }
  return {days}
}

// Adapted from VoxCoach IdentifyTrends. See assets/PROGRESS-LICENSES.txt.
// Use equal windows of comparable, verified attempts, newest first.
export function trends(rows){
  const size=Math.floor(rows.length/2)
  if(!size)return []
  function averages(group){
    const values=new Map()
    for(const row of group)for(const {name,value} of row.score.skills){
      if(!Number.isFinite(value))continue
      const list=values.get(name)||[]
      list.push(value)
      values.set(name,list)
    }
    return new Map([...values].filter(([,v])=>v.length===group.length)
      .map(([name,v])=>[name,v.reduce((n,x)=>n+x,0)/v.length]))
  }
  const recent=averages(rows.slice(0,size)),previous=averages(rows.slice(size,size*2))
  return [...recent].flatMap(([name,current])=>{
    if(!previous.has(name))return []
    const delta=Math.round(10*(current-previous.get(name)))/10
    return [{name,delta,direction:delta>.3?'Up':delta<-.3?'Down':'Steady'}]
  })
}
