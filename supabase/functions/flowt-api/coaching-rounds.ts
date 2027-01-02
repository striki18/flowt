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

export function applicationDebrief(c:Pick<PracticeConfig,'track'|'itemId'>){
  return c.track==='flow'||['custom-conversation','presentation','remix','solo'].includes(c.itemId)
}

export function uninterruptedApplication(c:Pick<PracticeConfig,'track'|'itemId'|'context'>){
  if(c.track==='flow'||c.itemId==='custom-conversation')return true
  if(c.itemId==='presentation'){
    try{return JSON.parse(c.context)?.style!=='Guided'}catch{return true}
  }
  return false
}

type DebriefScore={
  status?:string
  goals?:{label:string;status:string;quote?:string}[]
  coaching?:{suggestion:string;why?:string;example:string;quote:string}
}
type DebriefTurn=Turn

const prompts={
  close:['Offer one concrete next step and ask the other person to confirm it.',
    'A specific next step gives both of you something clear to agree to.',
    'Would a 15-minute follow-up on Tuesday work, or is there a better time?'],
  probe:['Ask one follow-up about the priority the buyer just mentioned.',
    'A follow-up checks what the buyer actually needs before you pitch.',
    'Where does that cause the most trouble in your current process?'],
  open:['Put the reason for calling in your first sentence, then give the buyer room to respond.',
    'The buyer can decide quickly whether the conversation is relevant.',
    'I’m calling to see whether missed appointments are an issue for your team. Is that something you’re working on?'],
  objection:['Acknowledge the concern, then ask one question that clarifies it.',
    'That gives you a chance to address the real objection without guessing.',
    'That makes sense. Is your main concern the time it would take to switch?'],
  pitch:['Connect one benefit to the priority the buyer mentioned and check whether it matters.',
    'A benefit tied to their priority is easier to evaluate than a list of features.',
    'You mentioned losing time on manual follow-ups. Would reducing that work make a difference for your team?'],
  route:['State who you are and why you’re calling, then ask for the appropriate next step.',
    'A clear reason makes it easier for the person screening the call to route it.',
    'I’m calling about how your team handles reminders. Who would be the right person to speak with?'],
  interview:['Give your answer first, then name one action you personally took and its result.',
    'The interviewer can follow your contribution and assess it against the role.',
    'My role was to coordinate the handover. I wrote the checklist and confirmed who owned each step.'],
  presentation:['State the main point early and close with what you want the audience to take away.',
    'A clear beginning and ending make the presentation easier to follow and remember.',
    'My recommendation is to run a short pilot. The next step is to agree on one success measure.'],
  general:['Lead with the point you want the other person to understand, then give one reason.',
    'The listener can follow the ask immediately and understand why it matters.',
    'I’d like us to agree on one next step today, so we both know what happens after this.'],
} as const

export function debriefFor(c:Pick<PracticeConfig,'track'|'itemId'|'mode'>,score:DebriefScore,turns:DebriefTurn[]){
  if(!applicationDebrief(c))return
  const coaching=score.coaching
  if(coaching?.suggestion?.trim()&&coaching.why?.trim()&&coaching.example?.trim()){
    return {...coaching,why:coaching.why}
  }
  const learner=turns.filter(turn=>turn.speaker==='user'&&/[\p{L}\p{N}]/u.test(turn.text))
  if(!learner.length)return
  const goals=score.goals?.filter(goal=>goal.status==='developing')??[]
  const patterns=[['close',/next step|follow.up|close|callback/i],['objection',/objection|pushback/i],
    ['probe',/priorit|discover|question|listen/i],['open',/opener|reason for calling|opening/i]] as const
  const matched=c.track==='flow'&&c.itemId!=='interview'?patterns.find(([,pattern])=>goals.some(goal=>pattern.test(goal.label))):undefined
  const byMode:Partial<Record<string,keyof typeof prompts>>={opener:'open',permission:'open',objection:'objection',
    probing:'probe',pitching:'pitch',closing:'close','follow-up':'close',gatekeeper:'route','ai-screener':'route',call:'close'}
  const key=c.itemId==='interview'?'interview':c.itemId==='presentation'?'presentation':
    matched?.[0]??(c.track==='flow'?byMode[c.mode??'']:'general')??'general'
  const [suggestion,why,example]=prompts[key]
  const goal=matched&&goals.find(g=>matched[1].test(g.label)&&g.quote&&learner.some(t=>t.text.includes(g.quote!)))
  const quote=(goal&&goal.quote)||learner.at(-1)!.text.trim().split(/\s+/).slice(0,10).join(' ')
  return {suggestion,why,example,quote}
}
