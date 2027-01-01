import type {Result} from './services'
import {drills} from './catalog'
import {fillerClaim} from './comparison'
const nextDrillBySkill: Record<string, string> = {
  Clarity: 'state-point-first', Flow: 'no-fillers', Vocabulary: 'upgrade-plain-words', Presence: 'one-minute-talk',
  Articulation:'crisp-consonants', Pace:'pause-practice', Fluency:'no-fillers', Storytelling:'story-with-a-point', Structure:'story-start-to-finish', Control:'steer-the-conversation',
  Opener:'hook-practice', Discovery:'show-your-thinking', Objections:'handle-the-derail', Close:'persuade-me', Persuasion:'persuade-me',
  Grammar:'natural-phrasing', Precision:'be-precise', 'Audience adaptation':'adapt-to-listener',
  'Negotiation preparation':'negotiation-preparation', 'Interest discovery':'negotiation-interests', Anchoring:'negotiation-anchor',
  'Value protection':'negotiation-protect-value', 'Concession management':'negotiation-concessions', 'Trade-offs':'negotiation-package',
  'Boundary setting':'negotiation-boundaries', Alternatives:'negotiation-alternatives', 'Pressure handling':'negotiation-pressure', 'Agreement clarity':'negotiation-close',
}
export function recommend(result?: Result) {
  const relevant = result?.score.skills.filter(skill => skill.value<7 && !!skill.evidence?.length &&
    skill.name in nextDrillBySkill && !fillerClaim.test([skill.issue,skill.correction,skill.impact].join(' '))) ?? []
  const weakest = [...relevant].sort((a, b) => a.value - b.value)[0]
  const drill = drills.find(drill => drill.id === (weakest ? nextDrillBySkill[weakest.name] : 'tongue-twisters')) ?? drills[0]
  return { drill, weakest }
}
