// Private coaching directions. These never add dimensions to the scoring schema.
const behaviours = {
  confidence: 'State a point directly, support it and acknowledge uncertainty honestly.',
  composure: 'Recover after a slip or challenge and finish the thought without escalating.',
  assertiveness: 'Make a clear request or limit while respecting the other person’s choice.',
  empathy: 'Acknowledge an expressed concern or impact before offering a solution. Check assumptions.',
  awareness: 'Notice what the listener explicitly asks for and adjust language or detail to fit.',
  influence: 'Connect a truthful reason to the listener’s priorities, disclose trade-offs and leave room to decline.',
}
type Behaviour = keyof typeof behaviours
type Situation = {itemId?:string;mode?:string;level?:string;benchmark?:boolean}
type Rule = {ids:string[]; focus:Behaviour[]; cue:string}
const rules:Rule[]=[
  {ids:['tongue-twisters','crisp-consonants','word-endings','tricky-words'],focus:['composure','confidence'],cue:'On a retry, let the learner correct a missed sound once and continue the line. Keep the target words unchanged.'},
  {ids:['projection','pace-control','one-breath-lines','pause-practice'],focus:['confidence','composure'],cue:'On the repeat, ask for a clear first phrase and a deliberate break before the key words. Allow comfortable breaths.'},
  {ids:['no-fillers','think-one-line-ahead','reset-mid-sentence','thirty-second-story','impromptu-talk'],focus:['composure','confidence'],cue:'Give space to find the next word. On a retry ask them to recover with a short restatement and complete the point.'},
  {ids:['upgrade-plain-words','word-of-the-day','better-verbs','describe-without-repeating','colourful-adjectives','natural-phrasing'],focus:['awareness','empathy'],cue:'On a retry, name a listener and ask for a version that fits that relationship. Preserve the vocabulary target and intended meaning.'},
  {ids:['thinking-out-loud','explain-simply','adapt-to-listener','organize-thoughts','be-precise'],focus:['awareness','confidence'],cue:'Indicate one specific detail a novice could misunderstand. Let the learner clarify it in plain words without abandoning the claim.'},
  {ids:['story-start-to-finish','story-arc','story-in-a-minute','story-with-a-point','toast-and-thanks'],focus:['empathy','awareness'],cue:'Ask for one concrete detail that shows how someone was affected. Avoid guessing what the person felt.'},
  {ids:['presentation','one-minute-talk','hook-practice','persuade-me','support-opinion'],focus:['influence','confidence'],cue:'Give the audience one credible reservation. Invite a reason that matters to them and an honest limitation.'},
  {ids:['steer-the-conversation','handle-the-derail'],focus:['assertiveness','awareness'],cue:'Raise a relevant side issue. Allow the learner to acknowledge it and return to the original decision.'},
  {ids:['show-your-thinking','explain-what-you-thought','answer-directly','state-point-first'],focus:['confidence','composure'],cue:'Question one assumption after the answer. Let them distinguish what they know from what they would verify.'},
  {ids:['negotiation-preparation','negotiation-anchor','negotiation-boundaries','negotiation-alternatives','negotiation-pressure'],focus:['assertiveness','composure'],cue:'Use the existing price or scope constraint to test a boundary. For preparation only, ask how the learner would respond. Respect a clear refusal.'},
  {ids:['workwords-sentences','workwords-terms','workwords-precision','workwords-jargon'],focus:['awareness','confidence'],cue:'Ask what the wording means in practical terms. Check that the speaker preserves known facts.'},
  {ids:['workwords-phrases','workwords-diplomacy','workwords-executive','workwords-respond'],focus:['assertiveness','empathy'],cue:'Ask a realistic follow-up. Check whether the speaker remains direct while addressing the listener’s concern.'},
  {ids:['negotiation-interests','negotiation-package','negotiation-concessions','negotiation-close','negotiation-protect-value'],focus:['awareness','influence'],cue:'Reveal the permitted priority when asked. Test whether their proposal reflects it. Never treat agreement alone as success.'},
  {ids:['business-update','business-brief','business-escalate','business-results'],focus:['confidence','influence'],cue:'Ask what decision the evidence supports and what remains uncertain. Do not reward unsupported certainty.'},
  {ids:['business-feedback','business-apology','business-disagree'],focus:['empathy','assertiveness'],cue:'Express a concrete frustration about the stated issue. Give space for acknowledgement and a specific request or next step.'},
  {ids:['business-meeting','business-delegate','business-handover','business-scope','business-recap'],focus:['awareness','assertiveness'],cue:'Use the existing update or request to signal a capacity limit or an unresolved detail. Invite clarification before commitment.'},
  {ids:['interview'],focus:['confidence','composure','awareness'],cue:'Probe the candidate’s own contribution to a role-relevant outcome. Accept a truthful knowledge gap and a specific way to check it.'},
  {ids:['custom-conversation'],focus:['assertiveness','empathy','composure'],cue:'Give the other person a legitimate concern consistent with the rehearsal. Let the learner acknowledge it while stating their own need.'},
  {ids:['opener'],focus:['confidence','awareness'],cue:'Signal how much time is available and give the caller room to ask permission before continuing.'},
  {ids:['objection'],focus:['empathy','composure','influence'],cue:'State one concrete buyer concern. Check whether the caller acknowledges it before responding. Respect a refusal.'},
  {ids:['probing'],focus:['awareness','empathy'],cue:'Give the caller a detail after a relevant question and listen for a follow-up that uses it.'},
  {ids:['pitching'],focus:['awareness','influence'],cue:'Give the caller a buyer priority and check whether the pitch connects to it without overpromising.'},
  {ids:['closing'],focus:['empathy','influence'],cue:'Check whether the caller asks for a next step the buyer can realistically accept.'},
  {ids:['permission'],focus:['awareness','empathy'],cue:'Check how the caller responds when the buyer has limited time or declines.'},
  {ids:['follow-up'],focus:['awareness','influence'],cue:'Check whether the caller’s reason to reconnect fits the buyer’s current priorities.'},
  {ids:['gatekeeper','ai-screener'],focus:['awareness','composure'],cue:'Give the caller a clear decision or approved routing option; check whether they respond to it directly.'},
  {ids:['call'],focus:['awareness','influence','assertiveness'],cue:'Use the buyer’s stated priorities to test fit. Accept a useful next step or a respectful decision to stop when there is no fit.'},
  {ids:['remix'],focus:['awareness','influence','empathy'],cue:'Use only the specified round, message and audience. Check for preserved meaning and an appropriate shift in wording.'},
  {ids:['solo'],focus:['confidence','composure'],cue:'Look for a clear position and the ability to finish or recover the thought.'},
]
const byTask=new Map(rules.flatMap(rule=>rule.ids.map(id=>[id,rule] as const)))
export function coachingFor(c:Situation,phase:'live'|'assessment'){
  if(c.benchmark||c.itemId==='benchmark-speaking')return ''
  const id=c.itemId==='interview'?'interview':c.mode||c.itemId||''
  const rule=byTask.get(id)
  if(!rule)return ''
  const focus=rule.focus.map(key=>behaviours[key]).join(' ')
  const boundary=' Use only observable behaviour. Never infer feelings, personality, confidence level or motives from accent, hesitation, silence or speaking style. Do not reward dominance or pressure.'
  if(phase==='assessment')return boundary+' Apply only inside the existing goals and skill criteria when relevant: '+focus+
    ' Do not add a score or speculate about an interaction that did not occur. Anchor feedback to the learner’s exact words. For listening or adaptation, check the actual prior cue or assigned audience. Use audio for timing and tone. If a correction is warranted give one concrete alternative response.'
  const difficulty=c.level==='advanced'
    ?'Use one realistic constraint already in the scenario. Wait for the learner to adapt before continuing.'
    :c.level==='intermediate'
      ?'Use one relevant follow-up after the first answer and wait for a response.'
      :'Keep the first attempt supportive. Use the cue only on a retry or a required counterpart turn.'
  return boundary+' Private practice direction. Keep the original task, role, timing, facts and feedback rules. Never read these directions aloud. '+difficulty+' '+rule.cue+
    ' Encourage one applicable action: '+focus+' Do not add a question to a timed or fixed-text performance. Stay in character where coaching is prohibited.'
}

export const behaviourNames=Object.keys(behaviours)
export const behaviourDirections=Object.entries(behaviours).map(([id,action])=>id+' = '+action).join(' ')
export function checkBehaviours(raw:unknown,turns:{speaker:string;text:string}[]){
  const clean=(s:string)=>s.toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim()
  return behaviourNames.map(id=>{
    const missing={id,status:'unobserved' as const}
    if(!Array.isArray(raw))return missing
    const matches=raw.filter(x=>x?.id===id)
    const x=matches[0]
    if(matches.length!==1|| !['achieved','developing'].includes(x.status)||
       typeof x.quote!=='string'||clean(x.quote).length<3||x.quote.length>240||
       typeof x.note!=='string'||!x.note.trim()||x.note.length>200)return missing
    const index=x.turn
    if(!Number.isInteger(index)||turns[index]?.speaker!=='user'||!clean(turns[index].text).includes(clean(x.quote)))return missing
    if(['empathy','awareness','composure'].includes(id)){
      const cue=turns.slice(0,index).reverse().find(t=>t.speaker==='coach')
      if(!cue||typeof x.cue!=='string'||clean(x.cue).length<3||!clean(cue.text).includes(clean(x.cue)))return missing
    }
    return {id,status:x.status as 'achieved'|'developing',quote:x.quote as string,note:x.note as string,turn:index as number}
  })
}
