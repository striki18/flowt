export const categories = [
  { id: 'articulation', name: 'Articulation', blurb: 'Pronunciation, speech sounds and delivery.' },
  { id: 'flow', name: 'Fluency', blurb: 'Smooth, steady, fewer fillers.' },
  { id: 'vocabulary', name: 'Vocabulary', blurb: 'Sharper words, on the spot.' },
  { id: 'publicspeaking', name: 'Public speaking', blurb: 'Structure, hook and close.' },
  { id: 'control', name: 'Clarity & structure', blurb: 'Stories, steering and steady thinking.' },
  { id: 'expression', name: 'Clear expression', blurb: 'Express your thoughts clearly, precisely and naturally.' },
  { id: 'vocality', name: 'Vocality', blurb: 'Pitch, emphasis, pace and pauses.' },
  { id: 'workwords', name: 'Business vocabulary', blurb: 'Choose the right words at work.' },
  { id: 'negotiation', name: 'Negotiation', blurb: 'Find interests, protect value and reach workable agreements.' },
  { id: 'business', name: 'Business communication', blurb: 'Meetings, updates, feedback and client conversations.' },
] as const

export const categoryIcons={
 articulation:'mic',flow:'audio',vocabulary:'book',publicspeaking:'chat',control:'trend',
 expression:'note',vocality:'audio',workwords:'note',negotiation:'chat',business:'case'
} as const

type Category = typeof categories[number]['id']
export function practiceSectionId(category:Category,mergeStructure:boolean):Category{
  if(mergeStructure&&(category==='publicspeaking'||category==='expression'))return 'control'
  if(mergeStructure&&category==='workwords')return 'business'
  return category
}

export function practiceSections(mergeStructure:boolean){
  return categories
    .filter(section=>section.id!=='expression'&&(!mergeStructure||!['publicspeaking','workwords'].includes(section.id)))
    .map(section=>mergeStructure&&section.id==='control'
      ? {...section,name:'Structure & story',blurb:'Organise ideas, tell stories and speak to an audience.'}
      : mergeStructure&&section.id==='business'
        ? {...section,blurb:'Workplace conversations and precise wording.'}
        : section)
}

const drill = (category: Category, id: string, name: string, tagline: string, prompt: string) => ({ category, id, name, tagline, prompt })

// Standalone Train scenario. Public speaking drills remain in Flow.
export const presentationDrill=drill('publicspeaking','presentation','Presentation','Present an idea and take questions.','Pitch a change that would improve everyday life for your audience.')
export const drills = [
  drill('control', 'benchmark-speaking', 'Speaking benchmark', 'Repeat the same two-minute task weekly.', 'Speak for up to two minutes about a habit worth keeping. State your point, give two reasons, include one real example, and finish with a concise conclusion.'),
  drill('articulation', 'tongue-twisters', 'Tongue twisters', 'Tricky sounds, said cleanly.', 'Say “Red lorry, yellow lorry” clearly three times, then try it faster.'),
  drill('articulation', 'crisp-consonants', 'Crisp consonants', 'T, P, K, B — sharp and clear.', 'Say “Pat packed the big blue bag.” Land each consonant without overemphasising it.'),
  drill('vocality', 'pace-control', 'Pace control', 'Slow, steady, every word lands.', 'Describe your morning at a calm, even pace. Leave a short pause after each thought.'),
  drill('articulation', 'word-endings', 'Word endings', 'Stop swallowing the ends of words.', 'Say “She packed the bags and started walking.” Keep the -s, -ed and -ing audible.'),
  drill('articulation', 'tricky-words', 'Tricky words', 'Everyday words people mumble.', 'Say “particularly”, “regularly” and “February” slowly, then use each in a sentence.'),
  drill('vocality', 'projection', 'Room projection', 'Speak to the back of the room.', 'Welcome an audience of twenty. Aim your voice at the back of the room without shouting.'),
  drill('control', 'thirty-second-story', '30-second story', 'Keep the story moving.', 'Tell a short story about something unexpected on your way to work. Speak for thirty seconds.'),
  drill('flow', 'no-fillers', 'No-filler challenge', 'Cut the ums and likes.', 'Describe your ideal weekend. Replace filler words with quiet pauses.'),
  drill('vocality', 'pause-practice', 'Pause practice', "Silence instead of 'um'.", 'Explain what makes a great teacher. Pause for a beat before each new idea.'),
  drill('vocality', 'one-breath-lines', 'One-breath sentences', 'Steady, unhurried sentences.', 'Say three short sentences about your favourite place, one calm breath per sentence.'),
  drill('control', 'story-start-to-finish', 'Start-to-finish story', 'Beginning, middle and end.', 'Tell a complete story about getting lost. Give it a beginning, a middle and an ending in under a minute.'),
  drill('control', 'thinking-out-loud', 'Thinking out loud', 'Explain it step by step.', 'Teach someone how to make a good cup of tea. Keep each step in order.'),
  drill('vocabulary', 'upgrade-plain-words', 'Upgrade plain words', 'Choose the precise word.', 'Describe a good meal without using “good”, “nice” or “great”. Choose more specific words.'),
  drill('vocabulary', 'word-of-the-day', 'Word of the day', 'Learn it, then use it.', '“Understated” means subtle or restrained. Use it naturally in two different sentences.'),
  drill('vocabulary', 'better-verbs', 'Better verbs', 'Walked → strolled, trudged, marched.', 'Tell us about someone who walked into a room. Try three verbs that change the mood.'),
  drill('vocabulary', 'describe-without-repeating', 'Describe without repeating', 'No word twice.', 'Describe a familiar object without repeating its name or any describing word.'),
  drill('vocabulary', 'colourful-adjectives', 'Colourful adjectives', 'Nice → warm, cosy, inviting.', 'Describe a café with three precise adjectives that would help someone picture it.'),
  drill('publicspeaking', 'one-minute-talk', 'One-minute talk', 'Hook, two points, close.', 'Give a one-minute talk on a habit worth keeping. Use a hook, two points and a clear close.'),
  drill('publicspeaking', 'hook-practice', 'Hook practice', 'Make them want to listen.', 'Try three openings for a talk about attention: a question, a surprising fact and a short story.'),
  drill('publicspeaking', 'toast-and-thanks', 'Toast & thank-you', 'Warm words that land.', 'Thank someone for a specific thing they did. Keep the toast short and warm.'),
  drill('publicspeaking', 'impromptu-talk', 'Impromptu talk', 'Surprise topic, quick thinking.', 'You have ten seconds to prepare. Topic: why everyone should make something by hand.'),
  drill('publicspeaking', 'persuade-me', 'Persuade me', 'Make the case, ask for action.', 'Persuade a colleague to try a meeting-free morning. End with one specific request.'),
  drill('control', 'story-arc', 'Story for an audience', 'Setup, turn, takeaway.', 'Tell a personal story with a setup, a turning point and a takeaway for the room.'),
  drill('control', 'story-in-a-minute', 'Story in a minute', 'One true moment, told well.', 'Tell a true story from this week in one minute. Include a moment when something changed.'),
  drill('control', 'story-with-a-point', 'Story with a point', 'A story that lands one message.', 'Start with one point you want us to remember. Tell a story that makes that point clear.'),
  drill('flow', 'steer-the-conversation', 'Steer the conversation', 'Take the lead without pushing.', 'Redirect a chat about schedules toward deciding who will own the next step.'),
  drill('flow', 'handle-the-derail', 'Handle the derail', 'Bring a drifting chat back on track.', 'You’re discussing a deadline and someone asks about the budget. Acknowledge it, then return to the deadline.'),
  drill('flow', 'think-one-line-ahead', 'Think one line ahead', 'Plan the next sentence while you talk.', 'Explain a favourite hobby and think one sentence ahead. Pause between complete thoughts.'),
  drill('flow', 'reset-mid-sentence', 'Reset mid-sentence', 'Recover cleanly when words tangle.', 'Start a sentence, intentionally lose the thread, then pause and restate the thought in plain words.'),
  drill('control', 'show-your-thinking', 'Show your thinking', "Say what's in your head, step by step.", 'Choose between two routes home and talk through how you weigh the trade-offs.'),
  drill('control', 'explain-what-you-thought', 'Explain what you thought', 'Walk someone through your reasoning.', 'Describe a recent decision: what you knew, what you considered and why you chose what you did.'),
  drill('control', 'state-point-first', 'Make your point first', 'Lead with your main idea, not a long preamble.', 'A colleague asks why you prefer working in the morning. Give your answer in one clear sentence, then explain two reasons in under 45 seconds.'),
  drill('control', 'explain-simply', 'Explain a complex idea simply', 'Make a difficult idea easy for a beginner.', 'Explain how a subscription business makes money to someone who has never worked in business. Use plain language and one concrete example.'),
  drill('control', 'organize-thoughts', 'Organize scattered thoughts', 'Turn disconnected ideas into a logical explanation.', 'Your team misses deadlines, has unclear ownership, and holds too many meetings. Explain the main problem, the likely causes, and one practical improvement in a logical order.'),
  drill('control', 'answer-directly', 'Answer a question directly', 'Give a relevant, confident answer before elaborating.', 'An interviewer asks: “How do you handle competing priorities?” Give a direct answer, briefly explain your method, and illustrate it with a real or hypothetical example. Label hypothetical examples.'),
  drill('control', 'support-opinion', 'Explain and support an opinion', 'State a position and back it with reasoning.', 'Should teams have one meeting-free day each week? State your position, give two reasons, address one reasonable counterargument and finish with your conclusion.'),
  drill('control', 'natural-phrasing', 'Natural grammar and phrasing', 'Choose clear complete sentences that sound natural.', 'Express these ideas in your own words: we need a person who communicates clearly; the team has finished its work; each person has a different approach. Then explain why clear communication matters at work.'),
  drill('control', 'be-precise', 'Say exactly what you mean', 'Replace vague language with specific meaning.', 'A teammate says “The project is going well, but there are some issues.” Explain the update more precisely using these facts: four of five tasks are completed, a missing approval delays the final task, and the owner can follow up tomorrow.'),
  drill('control', 'adapt-to-listener', 'Adapt to your listener', 'Explain the same idea to different audiences.', 'Explain why a team needs a shared task tracker, first to a new colleague and then to a time-pressed manager. Keep the meaning the same, but change the level of detail and emphasis.'),
  drill('negotiation', 'negotiation-preparation', 'Prepare your negotiation', 'Know your target, limit and fallback before speaking.', 'You are buying software. The quote is $12,000 annually, your target is $9,000 and your maximum is $10,500. A workable alternative costs $10,000. Explain your opening offer, priorities, walk-away point and fallback.'),
  drill('negotiation', 'negotiation-interests', 'Uncover hidden interests', 'Ask what matters before offering concessions.', 'You are arranging a service contract. The other party asks for a lower price. Find out what is driving the request using open questions, confirm their priorities, then suggest a relevant option.'),
  drill('negotiation', 'negotiation-anchor', 'Anchor an opening offer', 'Make a credible first proposal with a reason.', 'You are negotiating a project fee. Your intended price is $8,000, minimum $6,500; the work includes four milestones. Open with a price and defensible rationale, then respond to the other party’s counteroffer.'),
  drill('negotiation', 'negotiation-protect-value', 'Protect value under price pressure', 'Respond to a price objection without reflexively discounting.', 'You offer a $5,000 training package consisting of four workshops and written feedback. The buyer wants $3,500. Explore the request, connect the scope to value, and offer a smaller package if a lower price is essential.'),
  drill('negotiation', 'negotiation-concessions', 'Trade concessions', 'Use conditional give-and-get, not free concessions.', 'Your annual service fee is $12,000. You may reduce it to $11,000 only for annual prepayment. A buyer asks for $1,000 off and monthly payment. Negotiate a conditional exchange.'),
  drill('negotiation', 'negotiation-package', 'Negotiate multiple issues', 'Find a workable trade-off across price, timing and scope.', 'You can deliver eight sessions at $8,000 in six weeks, or six sessions at $6,500 in four weeks. The client wants eight sessions for $6,500 in four weeks. Explore priorities and negotiate a feasible package.'),
  drill('negotiation', 'negotiation-boundaries', 'Hold a boundary calmly', 'Decline an unreasonable condition while preserving the relationship.', 'You agreed on a reasonable project scope, but the client now wants unlimited revisions at no extra charge. Your policy includes two revision rounds; additional rounds require an agreed fee. Respond respectfully and offer a workable alternative.'),
  drill('negotiation', 'negotiation-alternatives', 'Know when to walk away', 'Protect your minimum and use your fallback honestly.', 'A contract offers $4,000 for work you cannot sustainably do below $5,000. You have a credible $5,200 alternative. Ask whether scope or terms can change; if not, decline without threats or bluffing.'),
  drill('negotiation', 'negotiation-pressure', 'Handle a difficult counterpart', 'Stay composed under interruptions and take-it-or-leave-it pressure.', 'A counterpart insists you accept their offer today and says another vendor is cheaper. Your minimum is $7,000 for the stated scope. Clarify the comparison, respond to pressure, and insist on workable terms without becoming combative.'),
  drill('negotiation', 'negotiation-close', 'Close and confirm an agreement', 'Turn tentative consensus into specific next steps.', 'You and a buyer have tentatively agreed on a $6,000 project, two milestones and a start next month. Summarize what is agreed, clarify any open terms, obtain confirmation and propose the next step. Do not claim agreement before the other party confirms.'),

  drill('business', "business-update", "Project update", "Lead with the status.", "Your team finished 8 of 10 checks. Two need test data from IT by noon for a Friday release. Brief your director."),
  drill('business', "business-brief", "Executive briefing", "Ask for a decision.", "A support pilot cut wait time from 12 minutes to 8. Extending it costs $2,000 next month. Ask the CFO for approval."),
  drill('business', "business-meeting", "Open a meeting", "Give the room a purpose.", "Open a 15-minute meeting to choose between a Monday launch with fewer features and a full launch on Thursday."),
  drill('business', "business-delegate", "Delegate a task", "Define what done means.", "Ask a colleague to review 20 invoices for duplicate charges and send exceptions by 3 pm tomorrow. Offer help."),
  drill('business', "business-feedback", "Give constructive feedback", "Discuss behaviour and impact.", "A teammate sent two reports late this month. Finance had to delay its close. Give feedback privately and ask for a change."),
  drill('business', "business-disagree", "Disagree professionally", "Challenge an idea respectfully.", "Your lead wants to skip testing to launch today. Suggest a two-hour critical-path check instead."),
  drill('business', "business-escalate", "Escalate a blocker", "Make the next decision clear.", "A supplier missed two deliveries. Stock will last three days. An alternative costs 8% more. Ask your manager what to do."),
  drill('business', "business-apology", "Handle a client complaint", "Take responsibility.", "A client was billed twice. Finance is investigating. Promise an update by 4 pm without guaranteeing a refund date."),
  drill('business', "business-handover", "Hand over a project", "Prevent dropped work.", "You are away next week. Priya owns Monday’s demo. Access approval is pending with IT. The backup is a recorded demo. Brief the team."),
  drill('business', "business-scope", "Clarify a vague request", "Ask before committing.", "A client asks for a better dashboard next week. Find out who will use it, what decision it supports and what matters most."),
  drill('business', "business-results", "Present performance data", "Explain what the numbers mean.", "Orders rose from 100 to 120 while returns rose from 5 to 12. Explain both trends to a store owner and suggest a next step."),
  drill('workwords', "workwords-sentences", "Upgrade your sentences", "Turn a vague statement into a useful update.", "Replace “I have no idea” after a client asks when an order will arrive. You can check by noon."),
  drill('workwords', "workwords-terms", "Professional vocabulary", "Choose a term that fits the facts.", "An invoice says 120 units but the receipt shows 100. Explain the discrepancy, meaning a mismatch, and request a check."),
  drill('workwords', "workwords-phrases", "Workplace phrases", "Know when a phrase fits.", "A meeting has drifted off topic. Use “come back to this” or similar wording to defer the issue until Friday."),
  drill('workwords', "workwords-diplomacy", "Diplomatic language", "Disagree without creating friction.", "A colleague wants to skip a final check. Acknowledge the urgency and suggest a safer option."),
  drill('workwords', "workwords-executive", "Executive communication", "Lead with the decision.", "Ask a manager for one more tester because ten checks remain. Lead with the request."),
  drill('workwords', "workwords-respond", "Think on your feet", "Answer unexpected questions.", "Your manager asks whether the report is ready. The draft is done but two figures need checking. Answer directly."),
  drill('workwords', "workwords-precision", "Explain with precision", "Make vague claims measurable.", "Replace “sales went up a lot.” Sales rose from 40 to 50 units in June. State the change plainly."),
  drill('workwords', "workwords-jargon", "Cut corporate jargon", "Speak plainly without losing meaning.", "Translate “leverage existing resources” for a new colleague. The team can use its current tools."),
  drill('business', "business-recap", "Close a meeting", "Turn discussion into action.", "Marketing agreed to draft copy by Tuesday. Legal will review by Thursday. The launch date is undecided. Recap the meeting."),
]

// Deterministic challenges within a drill. Changes are tied to difficulty, so
// an exact-level review still repeats the same task and visible constraints.
export type TrainDifficulty = 'beginner' | 'intermediate' | 'advanced'
const trainLevelChallenges: Record<string, [string, string, string]> = {
  presentation:[
    'Speak to a friendly group for about a minute. Open with a hook, give one example, close with a request and take one question.',
    'Give your team a 90-second proposal. Support it with evidence, acknowledge a trade-off and answer a sceptical question.',
    'Pitch a decision to a panel in two minutes. Tell a brief story, justify your recommendation and answer two objections before restating the ask.'
  ],
  'tongue-twisters': ["Start slowly and separate R from L.","Accelerate each repetition without blending sounds.","Return to a conversational pace and keep the contrast in a new sentence."],
  'crisp-consonants': ["Release the final consonant of each word.","Keep each stop distinct at conversational speed.","Use the phrase in a natural anecdote without exaggeration."],
  'pace-control': ["Leave a beat between complete thoughts.","Speed through routine details and slow down on the key moment.","Use changes of tempo to signal a surprise without sacrificing clarity."],
  'word-endings': ["Keep every ending audible.","Contrast past and present forms in connected speech.","Keep endings clear while softening the final phrase."],
  'tricky-words': ["Break each word into syllables.","Link each word smoothly to its neighbours.","Use all three in one spontaneous account without a restart."],
  'projection': ["Welcome a friend warmly, then address the room.","Say the same line twice, shifting stress to change its meaning.","Contrast reassurance and urgency using pitch and energy without shouting."],
  'thirty-second-story': ["Keep the story moving with one clear event.","Use one unexpected detail and recover without restarting.","End on a punchline after a deliberate beat."],
  'no-fillers': ["Pause briefly to plan each idea.","Replace habitual fillers with a quiet breath.","Answer an unexpected follow-up without stalling or rushing."],
  'pause-practice': ["Pause between two complete thoughts.","Pause before revealing the most important detail.","Repeat the key line, shifting the silence to change what stands out."],
  'one-breath-lines': ["Use comfortable short phrases. Breathe whenever needed.","Break a longer thought at natural phrase boundaries.","Keep a steady rhythm across three phrases of different lengths."],
  'story-start-to-finish': ["Put three events in order.","Connect actions through cause and effect.","Start at the ending, then reconstruct the sequence clearly."],
  'thinking-out-loud': ["Explain one action at a time.","Anticipate a beginner’s likely mistake.","Explain how you would adapt if one essential item was missing."],
  'upgrade-plain-words': ["Replace a vague judgement with a specific quality.","Contrast two near synonyms and choose the more accurate one.","Convey your judgement through an observable detail alone."],
  'word-of-the-day': ["Use one everyday example and one workplace example.","Use the word with two different nouns, then paraphrase it.","Work it naturally into two answers without defining it."],
  'better-verbs': ["Show three distinct moods through verbs.","Keep everything except the verb unchanged.","Let the verbs imply intention without naming the emotion."],
  'describe-without-repeating': ["Describe shape and purpose.","Explain how it works using an analogy.","Change your explanation for a child without reusing key descriptors."],
  'colourful-adjectives': ["Use details from two senses.","Choose details that suggest a mood.","Change the mood with three new adjectives while keeping the setting."],
  'one-minute-talk': ["Emphasise the key phrase in your opening.","Vary pace between the evidence and the close.","Return to the opening image in a deliberate, slower final line."],
  'hook-practice': ["Make each opening a single sentence.","Use contrasting emotional tones for the three hooks.","Aim each hook at a sceptical audience without inventing statistics."],
  'toast-and-thanks': ["Name the action and who benefited.","Repeat your thanks formally and then warmly.","Use a concrete memory and a quiet pause to convey sincerity."],
  'impromptu-talk': ["State one opinion and a reason.","Illustrate the reason without a prepared script.","Address a counterargument and revise one assumption."],
  'persuade-me': ["Give one reason and ask for action.","Combine a fact with a personal consequence.","Acknowledge a real cost and make a specific, confident request."],
  'story-arc': ["Mark the turning point with a pause.","Use a short line of dialogue and vary the tempo.","Distinguish two speakers through emphasis and bring the audience back to the lesson."],
  'story-in-a-minute': ["Keep one scene and one change.","Retell it in thirty seconds without losing the turning point.","Compress it to fifteen seconds while preserving the stakes."],
  'story-with-a-point': ["Choose a single takeaway.","Show the cost of the choice through one concrete detail.","Let a final image carry the message without explaining the moral twice."],
  'steer-the-conversation': ["Acknowledge the other person before redirecting.","Use their own priority as the bridge.","Ask permission to refocus and confirm agreement."],
  'handle-the-derail': ["Recognise the budget concern directly.","Offer a clear time to revisit the budget.","Handle a second interruption without sounding dismissive."],
  'think-one-line-ahead': ["Finish each idea before starting another.","Connect two thoughts with a cause or contrast.","Use a deliberate pause instead of a repeated transition."],
  'reset-mid-sentence': ["Pause and restate the main point.","Recover in one short sentence without apologising.","Correct a mistaken detail while maintaining the conversation."],
  'show-your-thinking': ["Identify the two criteria that matter most.","Explain the trade-off with a specific example.","Reverse one assumption and reconsider your choice."],
  'explain-what-you-thought': ["Distinguish facts from opinions.","Explain what you knew and what remained uncertain.","Describe the evidence that would have changed your decision."],
  'business-update': ["State progress, dependency and a specific request.","Keep the director updated when IT says the data may arrive tomorrow.","Give the director a fallback after IT cancels delivery. Explain how this changes the Friday decision."],
  'business-brief': ["Lead with a recommendation, quantify the change and make the cost clear.","The CFO asks whether the pilot justifies the cost. Separate evidence from expectation.","Respond when the CFO offers half the budget. Offer a smaller test and name what you would measure."],
  'business-meeting': ["State the decision, timebox and how the group will choose.","The two leads favour opposite dates. Propose a decision rule and invite one objection.","Redirect a branding tangent and get agreement on how to choose within the remaining two minutes."],
  'business-delegate': ["Specify output and deadline, invite questions and check capacity.","The colleague has another deadline. Check availability and agree on a checkpoint.","The colleague can review only ten. Divide the remaining work and confirm both handoffs."],
  'business-feedback': ["Use observations, impact and a specific request without assuming motives.","Your teammate is surprised by the impact. Explain it without assigning blame.","They say Finance caused the delay. Acknowledge their account and agree on a prevention step."],
  'business-disagree': ["Acknowledge urgency, explain risk and propose an actionable alternative.","Your lead says testing will cost a customer. Compare the risks and defend the two-hour check.","The lead demands immediate release. State the risk, propose a limited rollout and clarify who decides."],
  'business-escalate': ["Separate facts from risk, give options and request a timely decision.","Your manager wants to wait. Compare the cost and risk of both options.","The supplier cannot confirm a date. Set a decision deadline and recommend what to do if it passes."],
  'business-apology': ["Acknowledge harm, give an owner and update time and avoid unsupported promises.","The client asks when the money returns. Separate the confirmed update from a refund date.","The client insists on an instant refund. Hold the limit, offer escalation and confirm the update."],
  'business-handover': ["Distinguish ownership, deadline, dependency and fallback.","IT has not replied. Explain how Priya can prepare both versions.","Access fails an hour before the demo. Switch to the backup and name who informs attendees."],
  'business-scope': ["Ask focused discovery questions and avoid premature commitments.","Two users want different views. Identify the decision each needs to make.","Two teams each demand priority. Agree on one first version without promising an unverified deadline."],
  'business-results': ["Compare order volume and return rates accurately. Avoid making up causes.","The owner asks whether returns doubled. Compare counts and rates separately.","The owner blames the sales team. Explain what the figures cannot show and propose a check."],
  'business-recap': ["Confirm owners, deadlines and the open decision. Invite corrections.","Listen for a corrected deadline and recap the latest version only.","Resolve conflicting dates by asking a question before confirming owners, deadlines and open decisions."],
  'state-point-first': ['Take a moment to plan your main point and two reasons.', 'Answer without an outline, then clarify one reason in a follow-up.', 'Deliver the main point in one sentence under pressure, then defend it concisely when challenged.'],
  'explain-simply':['Explain the recurring charge through a familiar example.','A customer asks why they must keep paying. Explain access versus ownership, then check their understanding.','A sceptical listener confuses revenue with profit. Use simple numbers to show what costs change.'],
  'organize-thoughts': ['Plan the problem, causes and action before speaking.', 'Group the given facts independently and answer a follow-up on your proposed action.', 'Present an executive-ready summary, then reorganize your response when challenged on the main cause.'],
  'answer-directly': ['Use a direct answer, method and example.', 'Answer without a prepared outline, then handle a clarifying interview question.', 'Handle a skeptical follow-up without rambling or claiming experience you do not have.'],
  'support-opinion': ['Plan your position, two reasons and counterargument.', 'Give the argument independently and respond to one relevant objection.', 'Respond to a strong counterargument, acknowledge its merit and refine your position without losing clarity.'],
  'natural-phrasing':['Give two complete sentences. Use the phrase in your own response.','Give a colleague and a friend different versions of the same message. Keep tense and meaning consistent.','Choose a phrase without hints, then repair a misunderstanding in a different situation.'],
  'be-precise': ['Use all the provided facts and a specific next step.', 'Give the update without hints, then answer a follow-up using only the supplied facts.', 'Give the same update succinctly under a challenging follow-up; clearly acknowledge information you do not know.'],
  'adapt-to-listener': ['Plan one explanation for each of the two listeners.', 'Switch audience without preparation; answer one audience-specific follow-up.', 'Adapt in real time as the listener changes from novice to busy manager; preserve the facts and key message.'],
  'workwords-sentences': ["Replace “I have no idea” after a client asks when an order will arrive. You can check by noon.", "Your team said “we are behind.” Testing needs another day. Explain the impact and ask for a decision.", "Sales promised Friday. Testing finishes Friday but approval is pending. Correct the promise and respond when a client demands certainty."],
  'workwords-terms': ["An invoice says 120 units but the receipt shows 100. Explain the discrepancy, meaning a mismatch, and request a check.", "A supplier might deliver late. Explain how a backup would mitigate the risk and whether it is feasible within budget. The cost is unknown.", "A director calls a prototype commercially viable because it works. Distinguish technical feasibility from commercial viability and defend your wording."],
  'workwords-phrases': ["A meeting has drifted off topic. Use “come back to this” or similar wording to defer the issue until Friday.", "Ask a peer for an update after a missed deadline. Then make the same request to a client without blaming them.", "A partner hears “take this offline” as dismissal. Repair the misunderstanding, say who will follow up and agree when."],
  'workwords-diplomacy': ["A colleague wants to skip a final check. Acknowledge the urgency and suggest a safer option.", "A client requests extra work by tomorrow. Decline the deadline and offer a narrower alternative.", "A senior leader blames your colleague without evidence. Challenge the claim respectfully and respond to pressure to name someone."],
  'workwords-executive': ["Ask a manager for one more tester because ten checks remain. Lead with the request.", "Brief a director in two sentences. Renewals fell from 80 to 70 out of 100. Recommend an action without claiming a cause.", "A board wants to expand after a successful pilot with ten customers. Give a short recommendation, explain the uncertainty and answer a cost objection."],
  'workwords-respond': ["Your manager asks whether the report is ready. The draft is done but two figures need checking. Answer directly.", "A client asks for a price before scope is clear. Ask one clarifying question and respond to the answer.", "Face two unexpected questions about a delayed launch. The cause is under review. Resist pressure to speculate and commit to an update."],
  'workwords-precision': ["Replace “sales went up a lot.” Sales rose from 40 to 50 units in June. State the change plainly.", "Explain a rise in complaints from 2 to 4 per 100 orders. Give the baseline and correct a misleading percentage claim.", "A manager claims a new policy caused response times to fall from five days to three. Explain the change and challenge the causal claim."],
  'workwords-jargon': ["Translate “leverage existing resources” for a new colleague. The team can use its current tools.", "Replace “drive cross-functional alignment” with a clear request. Sales and Legal need to agree contract terms by Friday.", "Explain a service-level agreement to a customer. It promises a response within four hours. Correct the assumption that this guarantees a fix."],
  'negotiation-preparation': ['Explain your plan using the supplied target, limit and fallback.', 'Explain and justify the plan independently, including why your alternative matters.', 'Defend your plan when challenged to raise your limit; identify what new information would justify a legitimate change.'],
  'negotiation-interests': ['Ask at least one open question before proposing an option.', 'Explore the counterpart’s needs independently; confirm what you discovered before proposing terms.', 'Handle an evasive initial answer and uncover the underlying constraint without reflexively offering a discount.'],
  'negotiation-anchor':['Quote the project fee, link it to the milestones and pause for a reply.','Ask which deliverables matter most. Trade a smaller scope for a lower price without revealing your minimum.','Check whether a cheaper offer covers the same work. Defend your limit under a deadline, then agree on terms or decline politely.'],
  'negotiation-protect-value': ['Acknowledge the price objection and explain the given scope.', 'Discover what can be removed and offer a narrower package.', 'Respond to pressure for all deliverables at a lower price; propose a realistic alternative or decline.'],
  'negotiation-concessions': ['State the prepayment condition clearly before offering the reduction.', 'Handle a request for both concessions and explain the two feasible options.', 'Resist repeated requests for an extra concession, make a conditional offer and confirm the payment terms.'],
  'negotiation-package': ['Ask which of price, scope and deadline matters most.', 'Independently negotiate a feasible package using the provided options.', 'Handle a late request to add scope while keeping the deadline and budget; protect the feasible trade-off.'],
  'negotiation-boundaries': ['State the two-round policy and offer one reasonable option.', 'Answer pushback calmly and frame the alternative in terms of predictability.', 'Handle a second pressure attempt; maintain the boundary and preserve the relationship.'],
  'negotiation-alternatives': ['State your limit and explore one legitimate scope change.', 'Use your fallback to decide whether terms are workable; decline when necessary.', 'Respond to a last-minute appeal to accept below your minimum without bluffing or surrendering sustainability.'],
  'negotiation-pressure': ['Acknowledge urgency and ask what the competing offer covers.', 'Handle a sharp counteroffer and clarify the scope comparison.', 'Handle an interruption and a final deadline claim; maintain workable terms without becoming combative.'],
  'negotiation-close': ['Recap the stated terms, ask about an open term and request confirmation.', 'Identify the remaining payment term independently and propose a clear owner and next step.', 'Handle a late ambiguity in the agreement, clarify it and obtain explicit confirmation of the complete terms.'],
}
export function trainLevelChallenge(id: string, level: TrainDifficulty) {
  const index = level === 'advanced' ? 2 : level === 'intermediate' ? 1 : 0
  return trainLevelChallenges[id]?.[index]
}

type Scenario = { id: string; title: string; brief: string }
const scene = (id: string, title: string, brief: string): Scenario => ({ id, title, brief })
const buyer = (id: string, name: string, role: string, company: string, tagline: string, pushback: string, scenarios: Scenario[]) =>
  ({ id, name, role, company, tagline, pushback, scenarios })

export const buyers = [
  buyer('skeptic', 'Dana Whitfield', 'VP of Operations', 'Halden Logistics (200 staff)', 'Busy, skeptical, interrupts rambling pitches.', 'Can you be more specific about what this would save us?', [
    scene('bad-quarter', 'Cold call in a bad quarter', 'She answered an unknown number between meetings, stressed about a delayed shipment.'),
    scene('no-show', 'Follow-up after a no-show', 'She missed a call she had agreed to earlier and is annoyed at herself.'),
    scene('handoff-delay', 'Delayed handoff', 'A customer handoff slipped and she needs a concrete recovery plan.'),
    scene('renewal-pressure', 'Renewal under pressure', 'Her current vendor is up for renewal but she distrusts vague savings claims.'),
  ]),
  buyer('founder', 'Rohan Mehta', 'Founder', 'Loopwise (12-person SaaS)', 'Friendly and talkative — asks the price early.', 'Before we get too far, what does this cost?', [
    scene('busy-morning', 'Busy morning between tickets', 'Scattered, friendly, and asks the price early.'),
    scene('third-call', 'Third cold call of the day', 'Thin patience — price first, script-reading gets shut down.'),
    scene('trial-expiring', 'Trial ending this week', 'A product trial is ending and he needs to justify another spend.'),
    scene('founder-handoff', 'Founder delegating sales', 'He is handing sales to a first hire and wants a practical next step.'),
  ]),
  buyer('gatekeeper', 'Angela Price', 'Front desk', 'Bright Smile Dental', "Protects the team's time — you must earn the transfer.", 'The manager is with a patient. What should I tell her this is about?', [
    scene('busy-morning', 'Busy morning at the clinic', 'Patients checking in, manager with a patient.'),
    scene('closing-time', 'Five minutes before closing', 'Tired and tidying up — make it quick or call back tomorrow.'),
    scene('manager-away', 'Manager unavailable', 'The decision maker is away; earn a useful callback without pushing.'),
    scene('returning-vendor', 'Returning vendor', 'A previous vendor call went badly and she wants the reason for this one.'),
  ]),
  buyer('owner', 'Marcus Hill', 'Owner', 'Hill & Co. Restaurants (3 locations)', 'Price-sensitive, already has a competitor.', 'We already pay for something like that. Why switch?', [
    scene('existing-provider', 'Slow afternoon, existing provider', 'He already pays for a competitor and pushes hard on price.'),
    scene('before-rush', 'Just before the dinner rush', 'Ten minutes before service — blunt and impatient.'),
    scene('staff-turnover', 'Staff turnover problem', 'New staff need training but he has little time or budget.'),
    scene('three-locations', 'Three locations, three needs', 'Each restaurant operates differently; he rejects a one-size-fits-all pitch.'),
  ]),
  buyer('it-manager', 'Priya Nair', 'IT Manager', 'Northwind Manufacturing (500 staff)', 'Security-first — wants specifics, not features.', 'Where is the data stored, and who gets access?', [
    scene('security-review', 'Security-first evaluation', 'Asks about data storage, SSO and security documentation.'),
    scene('shadow-it', 'Shadow IT request', 'Someone else mentioned the tool — she has to check it.'),
    scene('integration-risk', 'Integration risk', 'A past rollout failed; she wants a test plan and clear responsibilities.'),
    scene('vendor-review', 'Vendor review', 'She is comparing vendors and expects precise data handling answers.'),
  ]),
  buyer('finance', 'Daniel Okafor', 'Finance Controller', 'Kestrel Group', 'Numbers first — no payback, no meeting.', 'What is the payback period? Give me a number.', [
    scene('no-budget', 'No budget this quarter', 'Budget is locked — he wants numbers and a payback period.'),
    scene('renewal', 'Renewal coming up', 'Comparing options three months before his contract renews.'),
  ]),
  buyer('marketing', 'Elena Vasquez', 'Head of Marketing', 'Solstice Travel (60 staff)', 'Creative and busy — wants ideas, not a feature list.', 'How would this help us get more bookings?', [
    scene('campaign-week', 'Campaign launch week', "Three campaigns live — two minutes, and only if it's about bookings."),
    scene('agency-pitch', 'Agency pitch season', 'Heard it all this month — wants proof, not promises.'),
  ]),
  buyer('hr', 'Grace Adeyemi', 'HR Manager', 'Lakeside Health (400 staff)', 'Caring but careful — protects staff time and privacy.', 'What would our staff have to do differently?', [
    scene('staffing-week', 'Short-staffed week', 'Covering two wards — no patience for anything that adds admin.'),
    scene('privacy-check', 'Staff data check', 'Has to be sure staff data would be safe — asks hard questions.'),
  ]),
  buyer('hardware', 'Tom Becker', 'Owner', "Becker's Hardware (one store)", 'Hands-on owner — friendly, skeptical of software.', 'Is this actually useful for one small shop?', [
    scene('saturday-rush', 'Saturday morning rush', 'Customers at the counter — quick or not at all.'),
    scene('too-small', 'Too small for that', 'Thinks tools like this are only for big chains.'),
  ]),
  buyer('procurement', 'Sophie Laurent', 'Procurement Manager', 'Arden Manufacturing (300 staff)', 'Process-first — wants quotes, terms and references.', 'Can you put your terms and a reference in writing?', [
    scene('supplier-review', 'Annual supplier review', 'Collecting options for next year — needs a written quote.'),
    scene('contract-terms', 'Contract terms review', 'Burned before by unclear agreements — everything in writing.'),
  ]),
  buyer('salesmanager', 'James Carter', 'Sales Manager', 'Vertex Software (mid-size SaaS)', 'Runs a busy team — hates extra tools.', 'Which tool would this replace for my team?', [
    scene('quota-crunch', 'Quarter-end quota crunch', 'Team behind on quota — only cares about closing faster.'),
    scene('tool-fatigue', 'Tool fatigue', 'Just cut two tools — must replace something to get in.'),
  ]),
  buyer('principal', 'Nadia Rahman', 'School Principal', 'Oakridge Academy (700 students)', 'Warm and careful — needs proof it helps teachers.', 'What evidence do you have that teachers will save time?', [
    scene('parents-evening', "Parents' evening week", 'Teachers are stretched — anything new must clearly be worth it.'),
    scene('board-budget', 'Board budget meeting', 'Needs evidence before taking anything to the board.'),
  ]),
  buyer('clinic', 'Dr. Samuel Lee', 'Clinic Owner', 'Riverside Physio (5 therapists)', 'Clinician first — patients come before paperwork.', 'Does it reduce our no-shows without adding any paperwork?', [
    scene('between-patients', 'Between patients', 'Ten-minute gap — anything that adds paperwork is out.'),
    scene('no-shows', 'No-show problem', 'Missed appointments are eating into his week.'),
  ]),
  buyer('ecommerce', 'Aisha Bello', 'E-commerce Manager', 'Nova Living (online home goods)', 'Data-hungry — wants numbers and a quick test.', 'What would we measure in a quick trial?', [
    scene('peak-season', 'Peak season prep', 'Traffic is climbing — fast setup and real numbers only.'),
    scene('cart-recovery', 'Already uses a cart-recovery tool', "Happy with the current tool — wants to know what's different."),
  ]),
  buyer('plant', 'Viktor Petrov', 'Plant Manager', 'Baltic Foods (3 shifts)', 'Blunt and time-poor — downtime is his whole world.', 'Can this run without interrupting production?', [
    scene('shift-change', 'Shift change', 'Noisy floor, next team waiting — nothing that touches production.'),
    scene('downtime-cost', 'After a costly breakdown', 'A machine failure cost him a day — the director wants answers.'),
  ]),
]

export const buyerContext: Record<string,{priority:string;approach:string}> = {
  skeptic:{priority:'A concrete operational result with minimal disruption.',approach:'Lead with one specific problem and a credible next step.'},
  founder:{priority:'Time and cash runway.',approach:'Be direct about cost and the fastest useful test.'},
  gatekeeper:{priority:'Protecting the manager and patients from interruptions.',approach:'Give a clear reason for the call and earn a callback or transfer.'},
  owner:{priority:'Keeping all three restaurants running profitably.',approach:'Respect the rush and explain a practical difference from the current provider.'},
  'it-manager':{priority:'Security, integration and rollout risk.',approach:'Avoid unsupported claims; ask what evidence a review needs.'},
  finance:{priority:'Payback, risk and budget timing.',approach:'Use defensible numbers or ask for the inputs needed to estimate them.'},
  marketing:{priority:'Bookings and measurable campaign lift.',approach:'Offer a small experiment tied to a real metric.'},
  hr:{priority:'Staff time and privacy.',approach:'Show how the work fits existing routines.'},
  hardware:{priority:'Simple value for one store.',approach:'Use a concrete shop-floor example without jargon.'},
  procurement:{priority:'Written terms, references and process.',approach:'Agree on the documents and decision timeline.'},
  salesmanager:{priority:'Quota and fewer tools.',approach:'Show what could be replaced and how a trial helps close deals.'},
  principal:{priority:'Teacher time and evidence for the board.',approach:'Connect the idea to classroom workload and a realistic pilot.'},
  clinic:{priority:'Patient care and fewer no-shows.',approach:'Keep the explanation short and avoid extra admin.'},
  ecommerce:{priority:'A measurable trial before peak season.',approach:'Define one test and the metric that decides success.'},
  plant:{priority:'Production uptime across shifts.',approach:'Start with downtime risk and a non-disruptive next step.'},
}

export const modes = [
  { id: 'call', name: 'Full call', blurb: 'Run the whole cold call, opener to next step.' },
  { id: 'opener', name: 'Opener drill', blurb: 'Your first 30 seconds — three tries, quick feedback.' },
  { id: 'permission', name: 'Ask for time', blurb: 'Earn a brief moment or arrange a callback.' },
  { id: 'objection', name: 'Objection drill', blurb: 'Rapid-fire objections, one after another.' },
  { id: 'probing', name: 'Probing', blurb: 'Uncover what matters to the buyer.' },
  { id: 'pitching', name: 'Pitching', blurb: 'Connect your product to a buyer need.' },
  { id: 'closing', name: 'Closing', blurb: 'Agree on a specific next step.' },
  { id: 'follow-up', name: 'Follow-up', blurb: 'Reconnect with a reason and a clear ask.' },
  { id: 'gatekeeper', name: 'Gatekeeper', blurb: 'State your purpose and ask for the right route.' },
  { id: 'ai-screener', name: 'AI screener', blurb: 'Give a clear reason for calling or leave a message.' },
] as const
export type SalesMode = typeof modes[number]['id']

export const salesLevels = [
  { id: 1, name: 'Supportive', buyers: ['founder','hardware','principal'] },
  { id: 2, name: 'Busy', buyers: ['gatekeeper','owner','clinic'] },
  { id: 3, name: 'Sceptical', buyers: ['skeptic','marketing','salesmanager'] },
  { id: 4, name: 'Demanding', buyers: ['it-manager','hr','ecommerce'] },
  { id: 5, name: 'High pressure', buyers: ['finance','procurement','plant'] },
] as const
export type SalesTier = typeof salesLevels[number]['id']

const tool = (id: string, name: string, allowance: string, url: string, note: string, monthly = false) =>
  ({ id, name, allowance, url, note, monthly })

export const tools = [
  tool('vozah', 'Vozah', '10 minutes / month', 'https://vozah.com/tools/cold-call-simulator', 'Cold call simulator with scored feedback. Free minutes reset every calendar month.', true),
  tool('hyperbound', 'Hyperbound', '45 prebuilt roleplays', 'https://www.hyperbound.ai/', 'AI buyers for cold calls, discovery and demos. Free plan, no card.'),
  tool('simmie', 'Simmie AI', '30 credits', 'https://www.simmie.ai/', 'AI roleplay simulations. Start free with 30 credits, no card.'),
  tool('outdoo', 'Outdoo', '60 minutes', 'https://www.outdoo.ai/', 'AI roleplay with scorecards and coaching feedback. No card needed.'),
  tool('tough-tongue', 'Tough Tongue AI', '25 minutes', 'https://app.toughtongueai.com/', 'Write your own buyer and practice in the browser, on a phone, or inside Meet or Zoom.'),
  tool('callcombat', 'CallCombat', '15 minutes', 'https://callcombat.com/cold-call-simulator', 'Cold call simulator with a scorecard. No card needed.'),
  tool('duodial', 'duodial', '10 minutes', 'https://www.duodial.in/free-ai-cold-call-practice', 'Live voice cold call practice with coaching after the call. Email signup, no card.'),
  tool('cold-call-gym', 'Cold Call Gym', '3 free calls', 'https://coldcallgym.com/', 'Practice with an AI prospect. First 3 calls free, no signup.'),
  tool('oliver', 'Oliver AI', 'Free practice', 'https://sayoliver.ai/', 'Practice a cold call against an AI prospect, free with no account.'),
  tool('chambr', 'Chambr', 'Free calls (up to 10 min)', 'https://chambr.ai/cold-call-simulator', 'Mock call roleplay, no credit card required.'),
  tool('yoodli', 'Yoodli', '5 roleplays', 'https://yoodli.ai/', 'AI roleplays with rubrics. The Starter tier gives 5 roleplays.'),
]


const topics:Record<string,[string,string,string]>={
 'impromptu-talk':['why everyone should make something by hand','whether cities need quieter spaces','why a useful mistake is worth sharing'],
 'pause-practice':['what makes a great teacher','why people change their minds','how to earn a stranger’s trust'],
 'no-fillers':['your ideal weekend','a habit you recently changed','your favourite time of day'],
 'thirty-second-story':['on your way to work','during a celebration','at the supermarket'],
 'thinking-out-loud':['make a good cup of tea','pack for an overnight trip','plan a small dinner'],
 'one-minute-talk':['a habit worth keeping','a skill schools should teach','a local problem worth solving'],
 'hook-practice':['about attention','about trust','about working remotely'],
 'pace-control':['your morning','a busy journey','a meal you prepared'],
 'story-start-to-finish':['getting lost','missing an appointment','meeting an old friend'],
 'colourful-adjectives':['a café','a street market','a railway station'],
 'upgrade-plain-words':['a good meal','a good meeting','a good film']
}
export const phraseExamples=[
 ['Confirming a request','Let me make sure I understood. You need the figures today?','A colleague asks for revised prices before lunch. Confirm the request.'],
 ['Asking for time','Let me get back to you by Friday.','A friend asks about weekend plans. You need to check first. Reply with a time.'],
 ['Joining a discussion','Can I add something here?','Your team is discussing travel costs. Offer another option politely.'],
 ['Clarifying meaning','When you say urgent, do you mean this morning?','A customer wants a quick fix. Find out what deadline they have in mind.'],
 ['Declining politely','I can’t do Thursday, but Friday works for me.','You cannot attend a lunch. Offer an alternative.'],
 ['Checking in','How did the appointment go?','A friend had a job interview yesterday. Ask how it went.'],
 ['Disagreeing politely','I see your point. Could we try another approach?','Your colleague proposes skipping a check. Suggest a safer option.'],
 ['Repairing a misunderstanding','What I meant was that we need more time.','Someone thought you cancelled the meeting. Explain that only the time changed.']
]
export function promptFor(drill:typeof drills[number],attempt:number,level='beginner'){
 if(drill.id==='upgrade-plain-words')return [
   'The demo was good. It was short and answered our security question. Give the update in your own words with a specific detail.',
   'Your manager asks if the demo was good. It was short and answered the security question, but did not cover rollout. Explain what matters to this listener.',
   'You said the demo was good. Answer “Good how?” on the spot using the supplied facts: it was short and answered the security question.'
 ][level==='advanced'?2:level==='intermediate'?1:0]
 if(drill.id==='support-opinion')return [
   'Should teams keep one meeting-free morning a week? Give your view and one reason. Then consider an objection.',
   'Should teams keep one meeting-free morning a week? Give a reason, state the strongest fair objection, then say whether it changes your view.',
   'A manager says a meeting-free morning would delay urgent decisions. Explain your view and reasoning, give the objection a fair hearing and revise or defend your view under questioning.'
 ][level==='advanced'?2:level==='intermediate'?1:0]
 if(drill.id==='negotiation-anchor')return ['Quote $8,000 for four milestones. Explain what the fee covers, then wait for the client. Your private minimum is $6,500.','The client offers $6,000 for four milestones priced at $8,000. Explore a scope change. Your private minimum is $6,500.','Your four milestones cost $8,000. The client cites a cheaper offer and wants an answer today. Your private minimum is $6,500.'][level==='advanced'?2:level==='intermediate'?1:0]
 if(drill.id==='state-point-first')return ['“So, after thinking about it, I guess we should move the meeting.” Say it directly. Give two reasons.','Tell your manager the launch needs another day. Lead with one sentence, then explain two risks.','You have 20 seconds to request a delay and give two reasons. A director interrupts. Return to your point.'][level==='advanced'?2:level==='intermediate'?1:0]
 if(drill.id==='no-fillers'&&level==='beginner')return ['Describe one change to your morning routine and its benefit. Pause silently before the benefit.','Explain a weekend plan and why you chose it. Leave a quiet beat before your reason.','Describe a recent purchase and why you chose it. Pause before explaining your choice.'][attempt%3]
 if(drill.id==='no-fillers'&&level==='intermediate')return 'Give an update twice. On the second pass, replace empty phrases such as “basically” or “sort of” with a pause where they add no meaning.'
 if(drill.id==='no-fillers'&&level==='advanced')return 'Explain a recent decision. When challenged, pause and answer directly without a string of fillers or a restart.'
 if(drill.id==='explain-simply')return ['A beginner asks how a subscription works. Explain it using one familiar example.','A customer asks, “I already paid once. Why pay again?” Explain what their payment covers.','A founder says 1,000 subscribers paying $10 a month guarantee $10,000 profit. Explain what is missing.'][level==='advanced'?2:level==='intermediate'?1:0]
 if(drill.id==='natural-phrasing'){
   const [use,example,task]=phraseExamples[attempt%phraseExamples.length]
   return level==='beginner'?use+' · “'+example+'” '+task:level==='intermediate'?use+' · '+task:task
 }
 if(drill.id==='business-recap')return 'Listen to the meeting update, then brief a colleague who missed it. Confirm who owns each action and what is still undecided.'
 if(drill.id==='projection')return ['Welcome a friend. Now welcome a room of twenty without shouting.','Say “We need the final version today” twice. Change the stress so the listener hears a different priority.','Tell a team the building must be cleared. Sound urgent about leaving and reassuring about the safe exit.'][level==='advanced'?2:level==='intermediate'?1:0]
 const choices=topics[drill.id]
 if(drill.id==='word-of-the-day'){
   const [word,meaning]=[['Understated','subtle or restrained'],['Candid','open and honest'],['Feasible','possible in practice'],['Tentative','not yet certain'],['Concise','brief but clear'],['Tactful','sensitive to other people’s feelings'],['Resilient','able to recover after difficulty']][Math.floor(Date.now()/86400000)%7]
   return '“'+word+'” means '+meaning+'. Use it naturally in two different sentences.'
 }
 const base=choices?drill.prompt.replace(choices[0],choices[attempt%choices.length]):drill.prompt
 if(drill.category==='workwords')return trainLevelChallenge(drill.id,level==='advanced'?'advanced':level==='intermediate'?'intermediate':'beginner')
 if(drill.id==='benchmark-speaking'||level==='beginner')return base
 const challenge=trainLevelChallenge(drill.id,level==='advanced'?'advanced':'intermediate')
 return challenge?base+' '+challenge:base
}
