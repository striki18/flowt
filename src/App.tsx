import { Link } from "react-router";
import "./marketing.css";

const features = [
  { name: "Read", title: "Bring your own reading", text: "Open a book, PDF or article. Read at your pace, listen with synced text, and pick up where you left off.", path: "/studio/read", action: "Open Read" },
  { name: "Notes", title: "Capture what matters", text: "Save a thought, link or task as quickly as sending a message. Set a time for a reminder or find related ideas in Graph.", path: "/studio/notes", action: "Open Notes" },
  { name: "Flow", title: "Say it out loud", text: "Practise a speaking skill, then use it in a mock interview, sales call, negotiation or presentation.", path: "/studio/train", action: "Open Flow" },
] as const;

const questions = [
  ["What do I need to start speaking practice?", "Save your voice API key in Settings and allow microphone access. Read and typed Notes are available without that key."],
  ["Can I bring my own books?", "Yes. Import a readable PDF, DRM-free EPUB or text file. You can also paste text or add an article link."],
  ["What does Track show?", "Review session feedback and compare matching speaking benchmarks. Recording quality and the evidence available determine which skills can be assessed."],
  ["I see Drop on Android. Is that Notes?", "Yes. Drop is the Android name for your notes, links, tasks and reminders. The browser tab is called Notes."],
];

function WorkspacePreview() {
  return (
    <div className="marketing-preview" aria-label="Example Notes workspace">
      <div className="marketing-preview-head"><strong>Notes</strong><span>Example workspace</span></div>
      <div className="marketing-preview-row">
        <span className="marketing-preview-marker">↗</span>
        <div><strong>What makes an answer memorable?</strong><small>Article saved from Read</small></div>
      </div>
      <div className="marketing-preview-row">
        <span className="marketing-preview-marker">□</span>
        <div><strong>Draft one story for the interview</strong><small>Task</small></div>
      </div>
      <div className="marketing-preview-note">
        <strong>Rehearse the story after work</strong>
        <small>Reminder · Today at 6:30 PM</small>
      </div>
      <div className="marketing-preview-compose">Drop an idea, link or task <span aria-hidden="true">↑</span></div>
    </div>
  );
}

export default function Marketing() {
  return (
    <main className="marketing" aria-label="Flowt overview">
      <header className="marketing-nav">
        <Link className="marketing-brand" to="/"><img src="/flowt-icon.svg" alt=""/>Flowt</Link>
        <nav aria-label="Main navigation">
          <a href="#workspace">Workspace</a>
          <a href="#questions">FAQ</a>
          <Link className="marketing-button" to="/studio">Open Studio <span aria-hidden="true">↗</span></Link>
        </nav>
      </header>
      <section className="marketing-hero">
        <div className="marketing-pitch">
          <h1>Read it. Capture it.<br/>Say it out loud.</h1>
          <p>Keep the ideas you want to use, then practise saying them before the conversation that matters.</p>
          <Link className="marketing-button" to="/studio">Open Studio <span aria-hidden="true">↗</span></Link>
        </div>
        <WorkspacePreview/>
      </section>
      <section className="marketing-workspace" id="workspace">
        <h2>From an idea to a real conversation</h2>
        <div className="marketing-feature-list">{features.map(({name,title,text,path,action})=>(
          <article key={name}>
            <span className="marketing-feature-name">{name}</span>
            <h3>{title}</h3>
            <p>{text}</p>
            <Link to={path}>{action} <span aria-hidden="true">→</span></Link>
          </article>
        ))}</div>
      </section>
      <section className="marketing-practice">
        <div>
          <h2>Walk into your next conversation prepared.</h2>
          <p>Rehearse with an interviewer, handle a buyer’s objection or present your own topic. Replay your recording and see where your answer could be clearer.</p>
          <Link className="marketing-button" to="/studio/flow">Explore Apply <span aria-hidden="true">↗</span></Link>
        </div>
        <ul><li>Interview preparation</li><li>Sales calls</li><li>Negotiation</li><li>Presentation</li></ul>
      </section>
      <section className="marketing-questions" id="questions">
        <h2>Questions</h2>
        {questions.map(([question,answer])=>(
          <details key={question}><summary>{question}</summary><p>{answer}</p></details>
        ))}
      </section>
      <footer className="marketing-footer"><span>Flowt</span><Link to="/studio">Open Studio →</Link></footer>
    </main>
  );
}
