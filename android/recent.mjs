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
