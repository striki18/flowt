import { useState } from "react";
import { Link } from "react-router";

const sections = [
  {
    name: "Flow",
    action: "Practise speaking",
    path: "/speak",
    title: "Say it out loud.",
    text: "Build one skill at a time in Practice. In Apply, choose interview preparation, sales calls, negotiation or a full presentation.",
    detail:
      "Record a benchmark and compare it with your next attempt in Track. Replay your answer to hear what changed.",
  },
  {
    name: "Read",
    action: "Open Read",
    path: "/studio/read",
    title: "Pick up where you left off.",
    text: "Bring a PDF, EPUB, article or pasted text. Read it yourself or listen while the words follow the narration.",
    detail:
      "Jump to a sentence, look up a word or test your recall on the pages you’ve already covered.",
  },
  {
    name: "Notes",
    action: "Open Notes",
    path: "/studio/notes",
    title: "Write it down once.",
    text: "Send a thought, link or voice note to yourself. When you mention a task and a time, confirm the reminder or keep it as a note.",
    detail: "Filter your tasks, find a favourite or open Graph to see which notes share a topic.",
  },
];
const questions = [
  [
    "How do I get started?",
    "Open Studio to start in Notes. Choose Flow for speaking practice or Read to add your first book.",
  ],
  [
    "What do I need for speaking practice?",
    "Save your API key in Settings and allow microphone access. Your first speaking benchmark gives you a starting point for later comparisons.",
  ],
  [
    "Can I listen without an API key?",
    "Yes. Read can use the voices installed on your device. Voice availability and playback speed depend on the device.",
  ],
  [
    "Do reminders need calendar sync?",
    "No. Confirm the time in Notes. On Android, allow notifications for alerts 30 minutes before, 10 minutes before and at the scheduled time.",
  ],
];
const pill =
  "inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-medium bg-primary text-white";
function Demo({ index }: { index: number }) {
  const [step, change] = useState(0);
  const [answer, choose] = useState("");
  const next = () => change((step + 1) % 3);
  return (
    <div className="flex min-h-80 flex-col justify-between rounded-3xl bg-[#192f59] p-6 text-white sm:p-9">
      <div className="flex justify-between text-xs tracking-widest">
        <span>{["FLOW · APPLY", "READ · RECALL", "NOTES · REMINDER"][index]}</span>
        <span>DEMO</span>
      </div>
      <div className="my-7" aria-live="polite">
        {index === 0 ? (
          <>
            <div className="mb-5 flex h-14 items-center gap-1" aria-hidden="true">
              {Array.from({ length: 36 }, (_, i) => (
                <span
                  key={i}
                  className="w-1 flex-1 rounded-full bg-white"
                  style={{
                    height: 8 + 44 * Math.abs(Math.sin(i * 0.74 + step) * Math.cos(i * 0.13)),
                  }}
                />
              ))}
            </div>
            <p className="font-display text-2xl">
              {
                [
                  "“Tell me about a time you changed someone’s mind.”",
                  "“We need this by Friday. What can you deliver?”",
                  "“What’s the one thing you want us to remember?”",
                ][step]
              }
            </p>
          </>
        ) : index === 1 ? (
          <>
            <p className="font-display text-2xl">
              The lighthouse flashed twice. Mara folded the map and steered east.
            </p>
            <p className="mt-5 text-sm">
              {answer
                ? answer === "East"
                  ? "Correct. Mara steered east."
                  : "Try again. Look at the last word."
                : "Which way did Mara steer?"}
            </p>
          </>
        ) : (
          <>
            <p className="rounded-2xl rounded-br-sm bg-white/15 px-4 py-3">
              Remind me to call John tomorrow at 5 pm.
            </p>
            <p className="mt-6 font-display text-2xl">
              {["Tomorrow at 5 pm?", "Reminder confirmed", "Kept as a note"][step]}
            </p>
            {step === 1 && <p className="mt-2 text-sm">Android alerts at 4:30, 4:50 and 5 pm</p>}
          </>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {(index === 0
          ? ["Next prompt →"]
          : index === 1
            ? ["East", "West"]
            : step
              ? ["Reset"]
              : ["Confirm", "Keep as note"]
        ).map((label, i) => (
          <button
            key={label}
            className="min-h-11 rounded-full bg-white px-5 text-sm font-medium text-[#192f59]"
            onClick={() =>
              index === 0 ? next() : index === 1 ? choose(label) : change(step ? 0 : i + 1)
            }
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
export default function App() {
  const [index, select] = useState(0);
  const item = sections[index];
  return (
    <div className="mx-auto max-w-5xl px-5 sm:px-8">
      <title>Flowt — Flow, Read and Notes</title>
      <header className="flex items-center justify-between gap-3 border-b border-border py-4">
        <Link to="/home" className="flex items-center gap-2 font-display text-2xl font-semibold">
          <img src="/flowt-icon.svg" alt="" width="36" height="36" />
          Flowt
        </Link>
        <nav className="flex items-center gap-6">
          <a href="#faq" className="hidden text-sm sm:inline">
            FAQ
          </a>
          <Link className={pill} to="/studio">
            Open Studio →
          </Link>
        </nav>
      </header>
      <main>
        <h1 className="mt-10 max-w-3xl font-display text-4xl leading-tight tracking-tight sm:mt-16 sm:text-6xl">
          Turn what you read into what you say.
        </h1>
        <p className="mt-4 max-w-xl text-lg text-muted">Read something useful. Save the idea in Notes, rehearse it out loud in Flow and use it in your next call or interview.</p>
        <div
          className="my-7 flex gap-1 rounded-full border border-border bg-card p-1 sm:w-fit"
          role="group"
          aria-label="Explore Flowt"
        >
          {sections.map((s, i) => (
            <button
              key={s.name}
              aria-pressed={index === i}
              className={
                "min-h-11 flex-1 rounded-full px-4 text-sm font-medium sm:px-8 " +
                (index === i ? "bg-primary text-white" : "")
              }
              onClick={() => select(i)}
            >
              {s.name}
            </button>
          ))}
        </div>
        <section className="grid items-center gap-7 md:grid-cols-2 md:gap-14">
          <div>
            <h2 className="font-display text-3xl">{item.title}</h2>
            <p className="mt-4 leading-relaxed">{item.text}</p>
            <p className="mt-3 leading-relaxed text-muted">{item.detail}</p>
            <Link
              className="mt-3 inline-flex min-h-11 items-center font-semibold text-primary"
              to={item.path}
            >
              {item.action} →
            </Link>
          </div>
          <Demo index={index} key={index} />
        </section>
        <section id="faq" className="my-14">
          <h2 className="mb-4 font-display text-3xl">Questions</h2>
          {questions.map(([q, a]) => (
            <details className="border-b border-border" key={q}>
              <summary className="cursor-pointer py-4 font-medium">{q}</summary>
              <p className="max-w-2xl pb-5 leading-relaxed text-muted">{a}</p>
            </details>
          ))}
        </section>
      </main>
    </div>
  );
}
