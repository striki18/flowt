import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Icon } from "./layout";
import { onPhone } from "./phone-reminders";
import "./tour.css";

const seen = "flowt.tour.seen";
export function showTour() {
  if (onPhone || location.search || location.hash) return false;
  try {
    return ![seen, "flowt.device", "flowt.profile", "flowt.priorities", "nexus.capture.draft"].some(
      (k) => localStorage.getItem(k),
    );
  } catch {
    return false;
  }
}
const slides = [
  [
    "Speak better. Think clearer.",
    "Practise speaking, read a book and save the ideas you want to keep.",
  ],
  [
    "Practise real conversations.",
    "Rehearse an interview, negotiate a deadline or present an idea.",
  ],
  [
    "See yourself improve.",
    "Compare your weekly benchmarks and listen back to earlier recordings.",
  ],
  [
    "Read. Listen. Remember.",
    "Follow the narration, look up a word or quiz yourself on the pages you’ve read.",
  ],
  ["Capture anything.", "Save a thought, link, file or voice message in one conversation."],
  [
    "Just say it.",
    "Type or speak a reminder. Confirm the suggested time or cancel to keep it as a note.",
  ],
  [
    "Stay ahead of your day.",
    "See what’s due. With Android alerts on, get reminders 30 minutes before, 10 minutes before and when it’s time.",
  ],
  ["Connect the dots.", "Explore shared keywords to rediscover related notes and ideas."],
];
function Wave({ small = false }: { small?: boolean }) {
  return (
    <div className={"tour-wave" + (small ? " short" : "")}>
      {Array.from({ length: small ? 24 : 43 }, (_, i) => (
        <i
          key={i}
          style={{
            height: 12 + Math.abs(Math.sin(i * 1.87) * Math.sin((i + 1) * 0.29)) * 83 + "%",
            animationDelay: -i * 0.16 + "s",
          }}
        />
      ))}
    </div>
  );
}
function Graph() {
  const groups = [
    ["Morning walks", 151, 137],
    ["Habits", 61, 67],
    ["Planning", 227, 48],
    ["Focus", 246, 203],
    ["Health", 72, 225],
  ] as const;
  return (
    <svg viewBox="0 0 300 275" width="100%" height="100%">
      {groups.slice(1).map(([name, x, y], i) => (
        <path
          key={name}
          d={"M151 137L" + x + " " + y + "L" + groups[i === 3 ? 1 : i + 2].slice(1).join(" ")}
          fill="none"
          stroke="#7a9fce"
          strokeOpacity=".65"
          pathLength="1"
          strokeDasharray="1"
          className="tour-edge"
        />
      ))}
      {groups.map(([name, x, y], i) => (
        <g key={name} transform={"translate(" + x + " " + y + ")"}>
          {Array.from({ length: 14 }, (_, k) => {
            const a = k * 2.4,
              r = 17 + (k % 5) * 5,
              dx = Math.cos(a) * r,
              dy = Math.sin(a) * r;
            return (
              <g key={k}>
                <path stroke="#9bc3ef" strokeOpacity=".4" d={"M0 0L" + dx + " " + dy} />
                <circle cx={dx} cy={dy} r={(k % 3) + 1.5} fill={i % 2 ? "#87dfd1" : "#91b5eb"} />
              </g>
            );
          })}
          <circle r="13" fill="#bfe2fc" opacity=".16" />
          <circle r="6" fill="white" />
          <rect
            x={-name.length * 3.6 - 7}
            width={name.length * 7.2 + 14}
            height="22"
            y="14"
            rx="9"
            fill="#19305b"
          />
          <text textAnchor="middle" y="29" fill="white" fontSize="12">
            {name}
          </text>
        </g>
      ))}
    </svg>
  );
}
function Scene({ index }: { index: number }) {
  const [decision, set] = useState("");
  if (index === 0)
    return (
      <div className="tour-intro">
        <Wave />
        <div className="tour-brand">
          {(["mic", "book", "note"] as const).map((k, i) => (
            <span key={k}>
              <Icon name={k} size={21} />
              {["Flow", "Read", "Notes"][i]}
            </span>
          ))}
        </div>
      </div>
    );
  if (index === 1)
    return (
      <>
        <div className="tour-line">
          <Icon name="case" /> Interview Preparation
        </div>
        <div className="tour-bubble">Tell me about a time you changed someone’s mind.</div>
        <div className="tour-bubble mine">
          We had a launch deadline…
          <Wave small />
        </div>
      </>
    );
  if (index === 2)
    return (
      <div className="tour-paper">
        <div className="tour-line">
          <Icon name="trend" /> Weekly benchmark <small>Example</small>
        </div>
        <strong>
          7.6 <small>/ 10</small>
        </strong>
        <p>+1.4 since baseline</p>
        <svg width="100%" viewBox="0 0 260 86">
          <path stroke="#d5deea" d="M6 17H254M6 43H254M6 70H254" />
          <path
            className="tour-edge"
            stroke="#19305b"
            strokeWidth="3"
            d="M8 70L57 55L106 59L155 35L204 24L252 10"
            pathLength="1"
            strokeDasharray="1"
            fill="none"
          />
          <circle cx="252" cy="10" r="6" fill="#248778" />
        </svg>
        <div className="tour-line">
          <Icon name="audio" />
          Compare recordings
        </div>
      </div>
    );
  if (index === 3)
    return (
      <div className="tour-paper">
        <div className="tour-line">
          <span className="tour-cover">
            The
            <br />
            Long
            <br />
            Walk
          </span>
          The Long Walk<small>Chapter 2</small>
        </div>
        <div className="tour-lyrics">
          {[
            "The town was still asleep.",
            "I followed the river east.",
            "Daylight touched the hills.",
          ].map((t, i) => (
            <div style={{ animationDelay: i * 2 + "s" }} key={t}>
              {t}
            </div>
          ))}
        </div>
        <div className="tour-time" />
        <div className="tour-line">
          <Icon name="audio" />
          Listening<small>Recall</small>
        </div>
      </div>
    );
  if (index === 4)
    return (
      <>
        <div className="tour-bubble mine">I think more clearly after a walk.</div>
        <div className="tour-bubble">
          <div className="tour-line">
            <Icon name="book" />
            An article on daily habits
          </div>
          <small>example.org/habits</small>
        </div>
        <div className="tour-bubble tour-line">
          <Icon name="note" />
          Business proposal.pdf
        </div>
        <div className="tour-bubble mine tour-line">
          <Icon name="mic" />
          <Wave small />
          0:18
        </div>
      </>
    );
  if (index === 5)
    return (
      <>
        <div className="tour-bubble mine">Remind me to call John tomorrow at 5 pm.</div>
        <div className="tour-paper">
          <div className="tour-line">
            <Icon name={decision === "Note" ? "note" : "bell"} />
            {decision || "Call John"}
            <small>Demo</small>
          </div>
          <p>{decision === "Note" ? "Saved as a note. No alert." : "Tomorrow · 5:00 pm"}</p>
          {decision ? (
            <button onClick={() => set("")}>Try again</button>
          ) : (
            <div className="tour-actions">
              <button onClick={() => set("Note")}>Cancel</button>
              <button onClick={() => set("Call John · Confirmed")}>Confirm</button>
            </div>
          )}
        </div>
      </>
    );
  if (index === 6)
    return (
      <>
        {["4:30 pm", "4:50 pm", "5:00 pm"].map((time, i) => (
          <div className="tour-paper" key={time}>
            <div className="tour-line">
              <Icon name="bell" />
              Flowt<small>{time}</small>
            </div>
            <p>Call John {["in 30 minutes", "in 10 minutes", "now"][i]}</p>
          </div>
        ))}
      </>
    );
  return <Graph />;
}
export function Tour() {
  const [index, change] = useState(0),
    touch = useRef([0, 0]),
    navigate = useNavigate();
  const go = (n: number) => change(Math.max(0, Math.min(slides.length - 1, n)));
  function open() {
    try {
      localStorage.setItem(seen, "1");
    } catch {}
    navigate("/studio/notes", { replace: true });
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "ArrowRight") go(index + 1);
      if (e.key === "ArrowLeft") go(index - 1);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [index]);
  return (
    <main
      className="flow-tour"
      onTouchStart={(e) => {
        touch.current = [e.touches[0].clientX, e.touches[0].clientY];
      }}
      onTouchEnd={(e) => {
        const t = e.changedTouches[0],
          dx = touch.current[0] - t.clientX;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(touch.current[1] - t.clientY))
          go(index + Math.sign(dx));
      }}
    >
      <title>Discover Flowt</title>
      <header>
        <span>
          <i>
            <Icon name="audio" size={20} />
          </i>
          Flowt
        </span>
        <button onClick={open}>Skip</button>
      </header>
      <div className="tour-body">
        <section
          key={index}
          className={"tour-scene scene-" + index}
          aria-label={"Example " + (index + 1) + " of 8"}
        >
          <Scene index={index} />
        </section>
        <div className="tour-copy" aria-live="polite">
          <h1>{slides[index][0]}</h1>
          <p>{slides[index][1]}</p>
        </div>
      </div>
      <footer>
        <nav aria-label="Introduction">
          <button aria-label="Previous" disabled={!index} onClick={() => go(index - 1)}>
            ‹
          </button>
          {slides.map(([t], i) => (
            <button
              key={t}
              aria-label={t}
              aria-current={index === i ? "step" : undefined}
              onClick={() => go(i)}
            >
              <i />
            </button>
          ))}
          <button aria-label="Next" disabled={index === 7} onClick={() => go(index + 1)}>
            ›
          </button>
        </nav>
        <button className="tour-open" onClick={open}>
          Open Studio <Icon name="arrow" />
        </button>
        <Link to="/features">About Flowt</Link>
      </footer>
    </main>
  );
}
