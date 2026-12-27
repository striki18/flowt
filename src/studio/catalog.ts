export const categories = [
  { id: 'articulation', name: 'Articulation', blurb: 'Clear, crisp, easy to follow.' },
  { id: 'flow', name: 'Flow', blurb: 'Smooth, steady, fewer fillers.' },
  { id: 'vocabulary', name: 'Vocabulary', blurb: 'Sharper words, on the spot.' },
  { id: 'publicspeaking', name: 'Public speaking', blurb: 'Structure, hook and close.' },
  { id: 'control', name: 'Story & control', blurb: 'Stories, steering and steady thinking.' },
] as const

type Category = typeof categories[number]['id']
const drill = (category: Category, id: string, name: string, tagline: string, prompt: string) => ({ category, id, name, tagline, prompt })

export const drills = [
  drill('control', 'benchmark-speaking', 'Speaking benchmark', 'Repeat the same two-minute task weekly.', 'Speak for up to two minutes about a habit worth keeping. State your point, give two reasons, include one real example, and finish with a concise conclusion.'),
  drill('articulation', 'tongue-twisters', 'Tongue twisters', 'Tricky sounds, said cleanly.', 'Say “Red lorry, yellow lorry” clearly three times, then try it faster.'),
  drill('articulation', 'crisp-consonants', 'Crisp consonants', 'T, P, K, B — sharp and clear.', 'Say “Pat packed the big blue bag.” Land each consonant without overemphasising it.'),
  drill('articulation', 'pace-control', 'Pace control', 'Slow, steady, every word lands.', 'Describe your morning at a calm, even pace. Leave a short pause after each thought.'),
  drill('articulation', 'word-endings', 'Word endings', 'Stop swallowing the ends of words.', 'Say “She packed the bags and started walking.” Keep the -s, -ed and -ing audible.'),
  drill('articulation', 'tricky-words', 'Tricky words', 'Everyday words people mumble.', 'Say “particularly”, “regularly” and “February” slowly, then use each in a sentence.'),
  drill('articulation', 'projection', 'Room projection', 'Speak to the back of the room.', 'Welcome an audience of twenty. Aim your voice at the back of the room without shouting.'),
  drill('flow', 'thirty-second-story', '30-second story', 'Speak without stopping.', 'Tell a short story about something unexpected on your way to work. Speak for thirty seconds.'),
  drill('flow', 'no-fillers', 'No-filler challenge', 'Cut the ums and likes.', 'Describe your ideal weekend. Replace filler words with quiet pauses.'),
  drill('flow', 'pause-practice', 'Pause practice', "Silence instead of 'um'.", 'Explain what makes a great teacher. Pause for a beat before each new idea.'),
  drill('flow', 'one-breath-lines', 'One-breath sentences', 'Steady, unhurried sentences.', 'Say three short sentences about your favourite place, one calm breath per sentence.'),
  drill('flow', 'story-start-to-finish', 'Start-to-finish story', 'Beginning, middle and end.', 'Tell a complete story about getting lost. Give it a beginning, a middle and an ending in under a minute.'),
  drill('flow', 'thinking-out-loud', 'Thinking out loud', 'Explain it step by step.', 'Teach someone how to make a good cup of tea. Keep each step in order.'),
  drill('vocabulary', 'upgrade-plain-words', 'Upgrade plain words', 'Good → superb.', 'Describe a good meal without using “good”, “nice” or “great”. Choose more specific words.'),
  drill('vocabulary', 'word-of-the-day', 'Word of the day', 'Learn it, then use it.', '“Understated” means subtle or restrained. Use it naturally in two different sentences.'),
  drill('vocabulary', 'better-verbs', 'Better verbs', 'Walked → strolled, trudged, marched.', 'Tell us about someone who walked into a room. Try three verbs that change the mood.'),
  drill('vocabulary', 'describe-without-repeating', 'Describe without repeating', 'No word twice.', 'Describe a familiar object without repeating its name or any describing word.'),
  drill('vocabulary', 'colourful-adjectives', 'Colourful adjectives', 'Nice → warm, cosy, inviting.', 'Describe a café with three precise adjectives that would help someone picture it.'),
  drill('publicspeaking', 'one-minute-talk', 'One-minute talk', 'Hook, two points, close.', 'Give a one-minute talk on a habit worth keeping. Use a hook, two points and a clear close.'),
  drill('publicspeaking', 'hook-practice', 'Hook practice', 'Make them want to listen.', 'Try three openings for a talk about attention: a question, a surprising fact and a short story.'),
  drill('publicspeaking', 'toast-and-thanks', 'Toast & thank-you', 'Warm words that land.', 'Thank someone for a specific thing they did. Keep the toast short and warm.'),
  drill('publicspeaking', 'impromptu-talk', 'Impromptu talk', 'Surprise topic, quick thinking.', 'You have ten seconds to prepare. Topic: why everyone should make something by hand.'),
  drill('publicspeaking', 'persuade-me', 'Persuade me', 'Make the case, ask for action.', 'Persuade a colleague to try a meeting-free morning. End with one specific request.'),
  drill('publicspeaking', 'story-arc', 'Story for an audience', 'Setup, turn, takeaway.', 'Tell a personal story with a setup, a turning point and a takeaway for the room.'),
  drill('control', 'story-in-a-minute', 'Story in a minute', 'One true moment, told well.', 'Tell a true story from this week in one minute. Include a moment when something changed.'),
  drill('control', 'story-with-a-point', 'Story with a point', 'A story that lands one message.', 'Start with one point you want us to remember. Tell a story that makes that point clear.'),
  drill('control', 'steer-the-conversation', 'Steer the conversation', 'Take the lead without pushing.', 'Redirect a chat about schedules toward deciding who will own the next step.'),
  drill('control', 'handle-the-derail', 'Handle the derail', 'Bring a drifting chat back on track.', 'You’re discussing a deadline and someone asks about the budget. Acknowledge it, then return to the deadline.'),
  drill('control', 'think-one-line-ahead', 'Think one line ahead', 'Plan the next sentence while you talk.', 'Explain a favourite hobby and think one sentence ahead. Pause between complete thoughts.'),
  drill('control', 'reset-mid-sentence', 'Reset mid-sentence', 'Recover cleanly when words tangle.', 'Start a sentence, intentionally lose the thread, then pause and restate the thought in plain words.'),
  drill('control', 'show-your-thinking', 'Show your thinking', "Say what's in your head, step by step.", 'Choose between two routes home and talk through how you weigh the trade-offs.'),
  drill('control', 'explain-what-you-thought', 'Explain what you thought', 'Walk someone through your reasoning.', 'Describe a recent decision: what you knew, what you considered and why you chose what you did.'),
]

type Scenario = { id: string; title: string; brief: string }
const scene = (id: string, title: string, brief: string): Scenario => ({ id, title, brief })
const buyer = (id: string, name: string, role: string, company: string, tagline: string, pushback: string, scenarios: [Scenario, Scenario]) =>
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
  { id: 'objection', name: 'Objection drill', blurb: 'Rapid-fire objections, one after another.' },
] as const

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
