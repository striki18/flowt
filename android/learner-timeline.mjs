const hasTime=turn=>Number.isFinite(turn.startMs)&&Number.isFinite(turn.endMs)&&turn.endMs>turn.startMs

// All times are elapsed milliseconds from the recorded session start.
export function learnerTimeline(turns,durationMs=Infinity){
  const learner=turns.filter(turn=>turn.speaker==='user')
  const coaches=turns.filter(turn=>turn.speaker==='coach')
  if(!coaches.length)return {
    learner, dialogue:false, reliable:learner.length>0,
    windows:learner.length?[{start:0,end:durationMs,turn:0}]:[]
  }
  // Reject ambiguous timestamps. Bounding coach speech by a guessed
  // neighbouring caption can assign the coach's voice to the learner.
  if(!learner.length||coaches.some(t=>!hasTime(t))||learner.some(t=>!hasTime(t)))return {
    learner,dialogue:true,reliable:false,windows:[]
  }
  const protectedCoach=coaches.map(t=>[t.startMs,t.endMs])
  const windows=learner.flatMap((t,turn)=>{
    let ranges=[[Math.max(0,t.startMs),Math.min(durationMs,t.endMs)]]
    for(const [begin,finish] of protectedCoach){
      ranges=ranges.flatMap(([start,end])=>{
        if(finish<=start||begin>=end)return [[start,end]]
        return [[start,begin],[finish,end]].filter(([a,b])=>b>a)
      })
    }
    return ranges.filter(([start,end])=>end>start).map(([start,end])=>({start,end,turn}))
  }).sort((a,b)=>a.start-b.start)
  const reliable=learner.every((_,i)=>windows.some(w=>w.turn===i))&&
    windows.every((w,i)=>!i||w.start>=windows[i-1].end)
  return {learner,dialogue:true,reliable,windows:reliable?windows:[]}
}

export function windowFor(windows,start,end){
  return windows.find(w=>w.start<=start&&w.end>=end)
}
