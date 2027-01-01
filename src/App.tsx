import { Link, Navigate, useParams } from "react-router";
import "./marketing.css";

const features = [
  {
    id: "flow", name: "Flow Practice", headline: "Practise one speaking skill at a time.",
    intro: "Short drills for fluency, clarity, vocabulary, vocal delivery and more.",
    href: "/studio/train", action: "Open Practice", example: "Try a no-filler challenge. State your point, pause, then give one reason.",
    sections: [
      ["How it’s designed", "Each drill focuses on a skill and gives you a concrete task. Practise at your level before adding more pressure or complexity."],
      ["Why it’s useful", "A focused exercise gives you something specific to listen for on replay. Pick one change for the next attempt."],
      ["What to expect", "A microphone and a voice API key are needed for live coaching. Review the feedback and use Track for comparable benchmark results."],
    ],
  },
  {
    id: "apply", name: "Flow Apply", headline: "Rehearse the conversation before it happens.",
    intro: "Mock interviews, sales calls, negotiation and presentations.",
    href: "/studio/flow", action: "Open Apply", example: "Practise answering a hiring manager’s follow-up about your role in a project.",
    sections: [
      ["How it’s designed", "Set the situation, speak your answer and respond to what comes next. Interview Preparation can use your background and details about the role you want."],
      ["Why it’s useful", "An interruption or follow-up shows where a prepared answer runs out. You can rehearse that moment before the actual conversation."],
      ["What to expect", "You can also rehearse a presentation around your own topic and audience. Voice coaching and assessment depend on your recording and connection."],
    ],
  },
  {
    id: "read", name: "Read", headline: "Keep your place between reading and listening.",
    intro: "Bring your own books, articles and notes to a single reading library.",
    href: "/studio/read", action: "Open Read", example: "Import a readable PDF, listen to a passage, then select a word to look it up.",
    sections: [
      ["How it’s designed", "Read keeps the book and the text in view. Listen follows the passage as it plays. Recall draws from what you’ve covered."],
      ["Why it’s useful", "You can switch from reading to listening on the same material and revisit a line without searching for the section again."],
      ["What to expect", "Use text, readable PDFs, DRM-free EPUBs and supported article links. Available voices and playback speed depend on the device."],
    ],
  },
  {
    id: "notes", name: "Notes / Drop", headline: "Capture an idea as quickly as sending a message.",
    intro: "Keep notes, links, tasks and reminders in one stream. On Android, it’s called Drop.",
    href: "/studio/notes", action: "Open Notes", example: "Save a meeting idea now. Later, confirm a time for the task you want to follow up on.",
    sections: [
      ["How it’s designed", "Start with a single composer. Search or filter your saved items later, and use Graph to explore links between related ideas."],
      ["Why it’s useful", "You can save an idea while it’s fresh and organise it when you have time. Time-sensitive items can become reminders after you confirm them."],
      ["What to expect", "On Android, Drop transcribes English voice notes on-device. Review words and dates when recognition is uncertain. Allow notifications for scheduled alerts."],
    ],
  },
  {
    id: "track", name: "Track", headline: "See what changed between comparable attempts.",
    intro: "Review speaking sessions, benchmark recordings and skills over time.",
    href: "/studio/track", action: "Open Track", example: "Replay two matching benchmarks and listen for a clearer opening or steadier pace.",
    sections: [
      ["How it’s designed", "Track keeps the original session and the comparison together. Benchmarks provide repeatable conditions for measuring change."],
      ["Why it’s useful", "Matching exercises and conditions make comparisons easier to interpret. The recording helps you understand what a change in score represents."],
      ["What to expect", "Results depend on evidence quality. When a reliable comparison isn’t available, use the individual scorecard and recording as feedback on that attempt."],
    ],
  },
  {
    id: "retention", name: "Retention", headline: "Bring useful words and skills into the next conversation.",
    intro: "Save words and phrases, revisit them and try using them in context.",
    href: "/studio/track?section=retention", action: "Open Retention", example: "Save “the trade-off is,” then try it in a negotiation or presentation on a later day.",
    sections: [
      ["How it’s designed", "Review is spaced over time. The goal is to recall a phrase or use a skill again after a delay."],
      ["Why it’s useful", "Using a word in your own example makes it easier to reach for in conversation. A later attempt shows whether it stayed with you."],
      ["What to expect", "Review activity and evidence from eligible sessions help determine what to practise next."],
    ],
  },
] as const;

function FeatureNav() {
  return <header className="feature-nav">
    <Link to="/" className="feature-brand"><img src="/flowt-icon.svg" alt=""/>Flowt</Link>
    <nav aria-label="Features"><Link to="/features">Features</Link><Link className="feature-button" to="/studio">Open Studio</Link></nav>
  </header>;
}

export default function Marketing() {
  const { feature } = useParams();
  const entry = features.find(item => item.id === feature);
  if (feature && !entry) return <Navigate replace to="/features"/>;
  return <main className="feature-site">
    <FeatureNav/>
    {entry ? <>
      <section className="feature-hero">
        <Link className="feature-back" to="/features">‹ All features</Link>
        <p className="feature-label">{entry.name}</p>
        <h1>{entry.headline}</h1>
        <p>{entry.intro}</p>
        <Link className="feature-button" to={entry.href}>{entry.action} →</Link>
      </section>
      <aside className="feature-example"><strong>Try it</strong><p>{entry.example}</p></aside>
      <div className="feature-reasons">{entry.sections.map(([title,body])=><section key={title}><h2>{title}</h2><p>{body}</p></section>)}</div>
      <nav aria-label="Other features" className="feature-footer">{features.filter(item=>item.id!==feature).map(item=><Link key={item.id} to={"/features/"+item.id}>{item.name} →</Link>)}</nav>
    </> : <>
      <section className="feature-hero">
        <h1>Read, capture and practise.</h1>
        <p>Explore the tools in Flowt Studio and see how each one fits into your day.</p>
      </section>
      <div className="feature-directory">{features.map(item=>
        <Link to={"/features/"+item.id} key={item.id}><h2>{item.name}</h2><p>{item.intro}</p><span aria-hidden="true">Explore →</span></Link>
      )}</div>
    </>}
  </main>;
}
