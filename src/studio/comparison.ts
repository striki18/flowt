import type { Result } from './services'

const difficulty = ['beginner', 'intermediate', 'advanced'] as const
type Difficulty = typeof difficulty[number]

export const fillerClaim = /\b(?:fillers?|hesitat\w*|filled pauses?|disfluenc\w*|um+|uh+|erm+|stall(?:ing|ed)?)\b/i

export function validScoredAttempt(result: Result) {
  return result.duration >= 2 && result.score.status === 'scored' &&
    result.score.overall !== null && Number.isFinite(result.score.overall) &&
    !!result.score.rubricVersion && result.score.skills.length > 0
}

// History remains visible. Only the new evidence contract may influence learning.
export function excluded(id:string){
  try{return localStorage.getItem('flowt.exclude.'+(localStorage.getItem('flowt.profile')||'guest')+'.'+id)==='1'}
  catch{return false}
}
export function toggleExcluded(id:string){
  const k='flowt.exclude.'+(localStorage.getItem('flowt.profile')||'guest')+'.'+id
  if(excluded(id))localStorage.removeItem(k)
  else localStorage.setItem(k,'1')
  return excluded(id)
}
export function learnable(r:Result){
  return validScoredAttempt(r)&&r.score.rubricVersion==='flowt-v4'&&r.score.coverage?.eligible===true&&
    !r.score.coverage.uncertain&&!r.score.coverage.reviewTimes?.length&&!excluded(r.id)&&!!r.score.audioAnalyzed&&!!r.score.model&&
    r.config.itemId!=='no-fillers'&&!r.config.title?.startsWith('Replay · ')&&
    r.score.skills.every(s=>s.evidence?.some(q=>
      q.trim().length>=3&&r.transcript.some(t=>t.speaker==='user'&&t.text.toLowerCase().includes(q.toLowerCase()))))
}
export function targetOf(c:Result['config']){
  if(c.itemId==='natural-phrasing')return c.context.split(' Exercise: ')[1]?.split(' · ')[0]?.trim().toLowerCase()||''
  return c.itemId==='word-of-the-day'?c.context.match(/“([A-Za-z]+)” means/)?.[1]?.toLowerCase()||'': ''
}

// A skill result can be compared only when the task and evidence conditions
// match. Different difficulty, scenarios, rubric versions or audio coverage
// must not be interpreted as improvement or regression.
export function sameReviewConditions(a: Result, b: Result) {
  return a.config.itemId!=='interview' &&
    targetOf(a.config)===targetOf(b.config)&&a.config.track === b.config.track && a.config.itemId === b.config.itemId &&
    (!['presentation','custom-conversation','remix','solo'].includes(a.config.itemId)||a.config.context===b.config.context) &&
    (!/Book takeaway ·|Practice source \((?:reference|product facts) only\):|SELLER-SELECTED BUYER:/.test(a.config.context+b.config.context)||a.config.context===b.config.context) &&
    a.config.mode === b.config.mode && a.config.scenarioId === b.config.scenarioId &&
    a.config.salesTier === b.config.salesTier && a.config.callKind === b.config.callKind &&
    a.config.scenarioVersion === b.config.scenarioVersion &&
    !!a.config.benchmark === !!b.config.benchmark &&
    a.config.level === b.config.level &&
    a.score.rubricVersion === b.score.rubricVersion &&
    a.score.model === b.score.model &&
    a.score.transcriptEvidence?.source === b.score.transcriptEvidence?.source &&
    !!a.score.audioAnalyzed === !!b.score.audioAnalyzed
}

export function samePracticeConditions(a: Result, b: Result) {
  return validScoredAttempt(a) && validScoredAttempt(b) && sameReviewConditions(a,b)
}

export function comparableScores(a: Result, b: Result) {
  return !excluded(a.id)&&!excluded(b.id)&&samePracticeConditions(a,b) &&
    a.score.skills.map(s=>s.name).sort().join('|') === b.score.skills.map(s=>s.name).sort().join('|')
}

export function previousComparable(sessions: Result[], result: Result) {
  return sessions.filter(s=>s.id!==result.id&&s.finishedAt<result.finishedAt&&comparableScores(s,result))
    .sort((a,b)=>b.finishedAt-a.finishedAt)[0]
}

// Advance one level only after two comparable attempts at the current level.
// Older results at a different scenario or model cannot unlock a harder task.
export function nextDifficulty(sessions: Result[], task: Pick<Result['config'],'track'|'itemId'|'mode'|'scenarioId'|'scenarioVersion'|'benchmark'>): Difficulty {
  if(task.benchmark)return 'beginner'
  const attempts=sessions.filter(s=>learnable(s)&&
    s.config.track===task.track&&s.config.itemId===task.itemId&&s.config.mode===task.mode&&
    s.config.scenarioId===task.scenarioId&&s.config.scenarioVersion===task.scenarioVersion&&!s.config.benchmark&&!!s.config.level)
    .sort((a,b)=>b.finishedAt-a.finishedAt)
  if(!attempts.length)return 'beginner'
  // An intentional lower-level review must not erase progression at higher levels.
  const level=difficulty[Math.max(...attempts.map(s=>difficulty.indexOf(s.config.level??'beginner')))]??'beginner'
  const atLevel=attempts.filter(s=>s.config.level===level)
  const latest=atLevel[0]
  const previous=atLevel[1]
  if(!previous||previous.id===latest.id||latest.finishedAt<=previous.finishedAt)return level
  if(!samePracticeConditions(latest,previous))return level
  for(const attempt of [latest,previous]){
    const goals=attempt.score.goals||[]
    if(goals.length<3||goals.some(goal=>goal.status!=='achieved'||!goal.quote||fillerClaim.test([goal.label,goal.note].join(' '))))return level
  }
  return difficulty[Math.min(difficulty.indexOf(level)+1,difficulty.length-1)]
}
