import { useEffect } from 'react'
import { Link, useLocation } from 'react-router'
import { categories, drills } from './studio/catalog'

const studioUrl = '/studio'
const wrap = 'mx-auto w-full max-w-5xl px-4 sm:px-5'
const card = 'rounded-2xl border border-border bg-card shadow-xs'
const heading = 'font-display font-semibold tracking-tight'
const sectionHeading = `${heading} text-3xl sm:text-4xl`
const section = 'py-14 sm:py-20'
const band = 'scroll-mt-20 border-t border-border/70 bg-secondary/30'
const linkStyle = 'inline-flex min-h-11 items-center hover:text-foreground'
const pill = 'inline-flex items-center justify-center gap-4 rounded-full font-medium transition-colors'

const icons = {
  audio: 'M2 10v4 M6 6v12 M10 3v18 M14 8v8 M18 5v14 M22 10v4',
  arrow: 'M5 12h14 M12 5l7 7-7 7',
  mic: 'M12 19v3 M19 10v2a7 7 0 0 1-14 0v-2 M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z',
  phone: 'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.69 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.26a2 2 0 0 1 2.11-.45c.91.33 1.85.56 2.81.69A2 2 0 0 1 22 16.92Z M15 2a9 9 0 0 1 7 7 M15 6a5 5 0 0 1 3 3',
  compass: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z M16.24 7.76l-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12Z',
  chart: 'M3 3v16a2 2 0 0 0 2 2h16 M8 16v-3 M13 16V8 M18 16V5',
}

function Icon({ name, size = 20 }: { name: keyof typeof icons; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'audio' ? 2.4 : 2} strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
      <path d={icons[name]} />
    </svg>
  )
}

const stats = [['15', 'AI buyers to call'], [String(drills.length - 1), 'speaking drills'], ['11', 'free practice tools']]
const steps = [
  ['Pick a track', 'Apply for cold calls, Practice for everyday speaking. Find External Tools in Settings.'],
  ['Just talk', 'Hands-free. The AI buyer or coach talks back, and your side is auto-recorded.'],
  ['Get scored, then told what next', 'A scorecard the moment you stop, and Track recommends the drill that fixes your weakest skill.'],
]

const tracks = [
  {
    icon: 'phone', name: 'Apply', subtitle: 'Professional · cold calls',
    title: 'Apply — cold-call practice', label: 'Professional track',
    description: "Pick a buyer and a scenario, then talk like it's a real cold call. The buyer answers in character, listens, objects and pushes back.",
    summary: ['15 AI buyers with 40 scenarios', 'Full call, opener drill and objection drill', 'The buyer picks up, listens, objects and pushes back'],
    details: ['15 buyer personas, with 2–4 scenarios each — 40 in total', 'Three modes: Full call, Opener drill, Objection drill', 'Hands-free live voice with live captions and auto-recording', 'Scored on opener, discovery, objections and close', 'Your side of the call is recorded so you can play it back'],
  },
  {
    icon: 'mic', name: 'Practice', subtitle: 'Personal · speaking drills',
    title: 'Practice — speaking drills', label: 'Personal track',
    description: 'Short, focused drills with a voice coach who gives feedback between attempts. Includes clear expression and negotiation.',
    summary: [`${drills.length - 1} drills across ${categories.length} skill groups, plus a speaking benchmark`, 'Business communication, clear expression, negotiation, articulation, flow, vocabulary, public speaking and story & control', 'A coach who gives feedback between attempts'],
    details: ['Articulation — tongue twisters, crisp consonants, pace, word endings, tricky words, room projection', 'Fluency — 30-second story, no-filler challenge, pause practice, one-breath sentences, start-to-finish story, thinking out loud', 'Vocabulary — upgrade plain words, word of the day, better verbs, describe without repeating, colourful adjectives', 'Public speaking — one-minute talk, hook practice, toast & thank-you, impromptu talk, persuade me, story for an audience', 'Story & control — story in a minute, story with a point, steer the conversation, handle the derail, think one line ahead, reset mid-sentence, show your thinking, explain what you thought', 'Clear expression — point first, explain simply, organize thoughts, direct answers, support opinions, natural phrasing, precision and audience adaptation', 'Negotiation — prepare, discover interests, anchor, protect value, exchange concessions, trade-offs, boundaries, alternatives, pressure and agreement', 'Business Communication — updates, meetings, feedback and client conversations'],
  },
  {
    icon: 'compass', name: 'External Tools', subtitle: 'Free practice directory',
    title: 'External Tools — free practice directory', label: 'Every allowance in one place',
    description: 'Eleven free cold-call practice tools from around the web, each with its free allowance, in one list.',
    summary: ['11 free cold-call practice tools in one place', 'Allowances tracked so you always know what is left', 'One tap to the next tool when one runs out'],
    details: ['Know what each tool gives you free, and how it resets', 'Mark a tool used up and the hub points you to the next one', 'Restore any tool, or all of them, with one tap'],
  },
  {
    icon: 'chart', name: 'Track', subtitle: 'Progress that recommends',
    title: 'Track — progress that recommends', label: 'Am I getting better?',
    description: 'Apply and Practice progress together, with streaks and graphs — plus what to do next.',
    summary: ['Daily and weekly streaks and a 7-day activity strip', 'Activity compared over time, with each track scored on its own scale', 'What to practise next, picked from your weakest skill'],
    details: ['Daily and weekly streaks, sessions this week, best streak', 'Recommended next practice sits at the top, picked from your weakest skill', 'Skill breakdown per track — each on its own scale, so you compare progress, not unlike abilities', 'Activity compared over time (sessions completed), plus score trends per track by day, week or month', 'One unified session history across Apply and Practice, with scores, improvement, feedback and recording playback', 'Every session adds deeper coaching: repeated words, better alternatives, quotes from your session and an exercise — and whether you improved on your next attempt'],
  },
] as const

const questions = [
  ['Do I need an account?', 'No account or device key is required. Open Studio and start practising. Anyone with the URL can access the same workspace.'],
  ['What does it cost?', 'Studio uses your own API key. Free-tier limits apply.'],
  ['Does it work on my phone?', 'Yes — open Flowt in your phone browser. Microphone access requires permission. Flowt tries to keep the screen awake during practice; manually locked-screen operation depends on Android and the browser.'],
  ['How am I scored?', 'Your coach assesses the observed skills in your actual transcript and, when recording is enabled, microphone recording. Unobserved skills remain unscored.'],
  ['Does Apply feed Practice?', 'Yes. If a cold call shows filler words or weak vocabulary, Studio recommends the exact Practice drill that targets it.'],
]

function StudioLink({ compact = false }: { compact?: boolean }) {
  return (
    <Link className={`${pill} bg-primary text-white shadow-xs hover:bg-primary/90 ${compact ? 'min-h-11 px-4 text-sm' : 'min-h-12 px-6'}`} to={studioUrl}>
      Open Studio{!compact && <Icon name="arrow" size={16} />}
    </Link>
  )
}

function Header({ features }: { features: boolean }) {
  return (
    <header className="sticky top-0 z-20 border-b border-border/70 bg-background">
      <div className={`${wrap} flex items-center justify-between gap-3 py-2.5 sm:py-3`}>
        <Link to="/home" className="group flex min-h-11 items-center gap-2.5" aria-current={features ? undefined : 'page'}>
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-white shadow-xs transition-transform group-hover:-rotate-6"><Icon name="audio" size={16} /></span>
          <span className={`${heading} text-[17px] sm:text-lg`}>Flowt <span className="text-muted">Studio</span></span>
        </Link>
        <nav aria-label="Main navigation" className="hidden items-center gap-5 text-sm text-muted sm:flex">
          <Link className={linkStyle} to="/features" aria-current={features ? 'page' : undefined}>Features</Link>
          <Link className={linkStyle} to="/#how-it-works">How it works</Link>
          <Link className={linkStyle} to="/#faq">FAQ</Link>
        </nav>
        <StudioLink compact />
      </div>
    </header>
  )
}

function Footer({ features }: { features: boolean }) {
  return (
    <footer className="border-t border-border/70">
      <div className={`${wrap} flex flex-wrap items-center justify-between gap-3 py-6 text-[11px] text-muted`}>
        <p>Flowt Studio — speak better, out loud, every day.</p>
        <nav aria-label="Footer navigation" className="flex items-center gap-4">
          <Link className={linkStyle} to="/features" aria-current={features ? 'page' : undefined}>Features</Link>
          <Link className={linkStyle} to={studioUrl}>Open Studio</Link>
        </nav>
      </div>
    </footer>
  )
}

function Bullets({ items }: { items: readonly string[] }) {
  return (
    <ul className="mt-4 space-y-2">
      {items.map(item => <li key={item} className="flex gap-2 text-sm leading-relaxed text-muted"><span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />{item}</li>)}
    </ul>
  )
}

function TrackCard({ track, detailed = false }: { track: typeof tracks[number]; detailed?: boolean }) {
  const Title = detailed ? 'h2' : 'h3'
  return (
    <article className={`${card} p-6 ${detailed ? 'sm:p-8' : ''}`}>
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary"><Icon name={track.icon} /></span>
        <div>
          <Title className={`${heading} ${detailed ? 'text-2xl' : 'text-xl'}`}>{detailed ? track.title : track.name}</Title>
          <p className="text-[11px] uppercase tracking-wider text-muted">{detailed ? track.label : track.subtitle}</p>
        </div>
      </div>
      {detailed && <p className="mt-4 max-w-3xl text-sm leading-relaxed text-muted">{track.description}</p>}
      <Bullets items={detailed ? track.details : track.summary} />
    </article>
  )
}

function Closing({ features = false }: { features?: boolean }) {
  return (
    <div className="rounded-3xl border border-border bg-card p-8 text-center shadow-xs sm:p-12">
      <h2 className={features ? `${heading} text-2xl sm:text-3xl` : sectionHeading}>{features ? 'Try it — no sign-up needed' : 'Ready when you are.'}</h2>
      {!features && <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted sm:text-base">Open Studio and start talking — your first Apply call or Practice drill takes two minutes.</p>}
      <div className={features ? 'mt-5' : 'mt-6'}><StudioLink /></div>
    </div>
  )
}

function HomePage() {
  return (
    <>
      <section className={`${wrap} pb-14 pt-14 sm:pb-20 sm:pt-24`}>
        <div className="max-w-3xl">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Flowt Studio</p>
          <h1 className={`${heading} mt-4 text-4xl leading-[1.05] sm:text-6xl sm:leading-[1.05]`}>Speak better, out loud. Every single day.</h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted sm:text-lg sm:leading-relaxed">Studio is a hands-free speaking gym: practise cold calls with AI buyers, run short speaking drills, and get scored the moment you stop talking. No account sign-up or install — open Studio and talk.</p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <StudioLink />
            <Link to="/features" className={`${pill} min-h-12 border border-input px-6 shadow-xs hover:bg-accent`}>See what's inside</Link>
          </div>
          <p className="mt-4 text-xs text-muted">Free · No login · Works in your phone browser</p>
        </div>
        <div className="mt-12 grid gap-3 sm:grid-cols-3">
          {stats.map(([value, label]) => (
            <div key={label} className={`${card} px-5 py-4`}>
              <p className={`${heading} text-3xl tabular-nums`}>{value}</p>
              <p className="mt-1 text-[13px] text-muted">{label}</p>
            </div>
          ))}
        </div>
      </section>
      <section id="how-it-works" className={band}>
        <div className={`${wrap} ${section}`}>
          <h2 className={sectionHeading}>How Studio works</h2>
          <ol className="mt-8 grid gap-4 sm:grid-cols-3">
            {steps.map(([title, text], index) => (
              <li key={title} className={`${card} p-6`}>
                <span className="flex size-9 items-center justify-center rounded-full bg-primary font-display text-sm font-semibold text-white">{index + 1}</span>
                <h3 className={`${heading} mt-4 text-lg`}>{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className={`${wrap} ${section}`}>
        <h2 className={sectionHeading}>Four parts, one studio</h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">Apply and Practice feed each other, and Track shows your progress. Find External Tools in Settings.</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">{tracks.map(track => <TrackCard key={track.name} track={track} />)}</div>
      </section>
      <section id="faq" className={band}>
        <div className={`${wrap} ${section}`}>
          <h2 className={sectionHeading}>Questions, answered</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {questions.map(([question, answer]) => (
              <article key={question} className={`${card} p-5`}>
                <h3 className="text-sm font-semibold">{question}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{answer}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className={`${wrap} py-16 sm:py-24`}><Closing /></section>
    </>
  )
}

function FeaturesPage() {
  return (
    <>
      <section className={`${wrap} pb-10 pt-14 sm:pt-20`}>
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Features</p>
        <h1 className={`${heading} mt-4 text-4xl sm:text-5xl`}>Everything inside Studio</h1>
        <p className="mt-4 max-w-2xl leading-relaxed text-muted">One place for cold calls, speaking drills, free practice tools and progress — with Apply and Practice feeding into each other.</p>
      </section>
      <section aria-label="Studio features" className={`${wrap} space-y-5 pb-16 sm:pb-24`}>
        {tracks.map(track => <TrackCard key={track.name} track={track} detailed />)}
        <Closing features />
      </section>
    </>
  )
}

export default function App() {
  const location = useLocation()
  const features = /^\/features\/?$/.test(location.pathname)
  useEffect(() => { if (location.hash) { document.getElementById(location.hash.slice(1))?.scrollIntoView() } else { window.scrollTo(0, 0) } }, [location.pathname, location.hash])
  return (
    <div className="flex min-h-screen flex-col">
      <title>{features ? 'Features — Flowt Studio' : 'Flowt Studio — speak better, out loud, every day'}</title>
      <Header features={features} />
      <main className="flex-1">{features ? <FeaturesPage /> : <HomePage />}</main>
      <Footer features={features} />
    </div>
  )
}

