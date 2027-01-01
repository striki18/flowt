type PracticeConfig = {
  track: string
  itemId: string
  mode?: string
  salesTier?: number
  callKind?: string
  other?: string
  scenarioId?: string
  level?: string
  context: string
  prompts: string[]
}

const callSeconds: Record<string, number> = {
  opener: 45, permission: 60, 'ai-screener': 75, gatekeeper: 90, objection: 120,
  'follow-up': 120, pitching: 150, closing: 150, probing: 210, call: 300,
}

const situationTime: Record<string, number> = {
  'busy-morning': -30, 'third-call': -15, 'bad-quarter': -15,
  'handoff-delay': 30, 'renewal-pressure': 60, 'no-show': -15,
}

export function scenarioSeconds(c: PracticeConfig) {
  if (c.track !== 'flow') return
  if (c.itemId === 'interview') {
    const round = c.context.match(/ · (Recruiter screen|Hiring manager|Final round)$/)?.[1]
    if (round === 'Final round') return 600
    if (round === 'Recruiter screen') return 300
    if (round === 'Hiring manager') return 480
    if (c.other === 'HR') return 300
    if (c.other === 'CEO' || c.other === 'Owner') return 600
    return 480
  }
  if (!c.mode || !callSeconds[c.mode]) return
  const setup = c.callKind === 'cold'
  const base = c.mode === 'call' && setup ? 180 : callSeconds[c.mode]
  const adjustment = ['call','probing','follow-up'].includes(c.mode) ? situationTime[c.scenarioId ?? ''] ?? 0 : 0
  return base + adjustment + Math.max(0, (c.salesTier ?? 1) - 1) * (c.mode === 'call' ? 30 : 15)
}

export function sameCoachingScenario(a: PracticeConfig, b: PracticeConfig) {
  return a.track === b.track && a.itemId === b.itemId && a.mode === b.mode &&
    a.scenarioId === b.scenarioId && a.level === b.level && a.salesTier === b.salesTier && a.callKind === b.callKind &&
    a.other === b.other && a.context === b.context &&
    JSON.stringify(a.prompts) === JSON.stringify(b.prompts)
}

type Turn = { speaker: string; text: string }

export function exhaustedRetries(turns: Turn[]) {
  let attempts = 0
  let waitingForRetry = false
  for (const turn of turns) {
    if (turn.speaker === 'coach') {
      if (/^next prompt\b/i.test(turn.text.trim())) { attempts = 0; waitingForRetry = false }
      else if (attempts === 5 && /(?:^|[.!?]\s+)(?:retry limit reached|try again)[.!?]?\s*$/i.test(turn.text.trim())) return true
      else if (attempts > 0 && /(?:^|[.!?]\s+)try again[.!?]?\s*$/i.test(turn.text.trim())) waitingForRetry = true
    } else if (turn.speaker === 'user' && /[\p{L}\p{N}]/u.test(turn.text)) {
      if (attempts === 0 || waitingForRetry) attempts++
      waitingForRetry = false
    }
  }
  return false
}

type CoachingTake = { first:number; last:number; cue?:number; prompt:number }

export function coachingTakes(turns:Turn[], timed=false, retries:number[]=[]){
  const takes:CoachingTake[]=[]
  let prompt=0
  let cue:number|undefined
  let split=true
  let nextRetry=0
  for(const [index,turn] of turns.entries()){
    const text=turn.text.trim()
    if(turn.speaker==='coach'){
      if(timed||!takes.length)continue
      if(/^next prompt\b/i.test(text)){
        prompt++;split=true;cue=undefined
      }else if(/\b(?:try(?: it| that)? again|give it another (?:go|try)|retry(?: the (?:answer|section|prompt))?)[.!?]?\s*$/i.test(text)){
        cue=index;split=true
      }
    }else if(turn.speaker==='user'&&/[\p{L}\p{N}]/u.test(text)){
      if(!timed&&nextRetry<retries.length&&retries[nextRetry]<=index){
        while(nextRetry<retries.length&&retries[nextRetry]<=index)nextRetry++
        split=true
        if(turns[index-1]?.speaker==='coach')cue=index-1
      }
      if(split){
        takes.push({first:index,last:index,prompt,cue})
        split=false;cue=undefined
      }else takes[takes.length-1].last=index
    }
  }
  return takes
}
