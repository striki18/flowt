import type {Narrator} from "./voice-files"
import {speakLocal} from "./local-speech"
import { useEffect, useRef, useState, type RefObject } from "react";
import {Link} from "react-router";
import {sentenceAt} from "./listen";
import {putReview,readReviews} from "./practice-local";
import {insertTranscript,makeMemory,openNexus} from "./nexus-store";
import type {WordGoal} from "./retention";

type Sense = [string, ...string[]];
type Entries = Record<string, Sense[]>;
const cache = new Map<string, Promise<Entries>>();
function load(letter: string) {
  const existing = cache.get(letter);
  if (existing) return existing;
  const pending = (async () => {
    const [r, { gunzipSync, strFromU8 }] = await Promise.all([
      fetch("/dictionary/v1/" + letter + ".bin"),
      import("fflate"),
    ]);
    if (!r.ok) throw Error();
    const bytes = new Uint8Array(await r.arrayBuffer());
    return JSON.parse(strFromU8(gunzipSync(bytes))).entries as Entries;
  })();
  cache.set(letter, pending);
  if (cache.size > 4) cache.delete(cache.keys().next().value!);
  pending.catch(() => {
    if (cache.get(letter) === pending) cache.delete(letter);
  });
  return pending;
}
const irregular: Record<string, string> = {
  went: "go",
  gone: "go",
  ran: "run",
  took: "take",
  taken: "take",
  spoke: "speak",
  spoken: "speak",
  wrote: "write",
  written: "write",
  children: "child",
  men: "man",
  women: "woman",
  feet: "foot",
  better: "good",
  bought: "buy",
  thought: "think",
  saw: "see",
  seen: "see",
  made: "make",
  said: "say",
  gave: "give",
  given: "give",
  knew: "know",
  known: "know",
  was: "be",
  were: "be",
  had: "have",
};
function forms(word: string) {
  const list = [word];
  if (Object.hasOwn(irregular, word)) list.push(irregular[word]);
  if (/i(es|ed)$/.test(word)) list.push(word.slice(0, -3) + "y");
  if (word.endsWith("s")) list.push(word.slice(0, -1));
  if (word.endsWith("es")) list.push(word.slice(0, -2));
  if (/(ed|ing|er|est)$/.test(word)) {
    const stem = word.replace(/(ed|ing|er|est)$/, "");
    if (/(.)\1$/.test(stem)) list.push(stem.slice(0, -1));
    list.push(stem, stem + "e");
  }
  return list.filter((w) => w.length > 1);
}
type Lookup = {
  word: string;
  selection?: string;
  context?: string;
  left: number;
  top: number;
  above: boolean;
  lemma?: string;
  senses?: Sense[];
  error?: string;
};
export function WordPopup({
  voice,
  article,
  beforeSpeak,
  recording,
  bookTitle,
}: {
  voice?:Narrator;
  article: RefObject<HTMLElement | null>;
  beforeSpeak: () => void;
  recording: boolean;
  bookTitle: string;
}) {
  const [audioError, warn] = useState("");
  const [playing, play] = useState(false);
  const [saved,setSaved]=useState<{text:string;id?:string}>();
  const [saving,setSaving]=useState(false);
  const speech = useRef<SpeechSynthesisUtterance | null>(null);
  const localStop=useRef<(()=>void)|undefined>(undefined)
  function silence() {
    localStop.current?.()
    if (!speech.current) return;
    speech.current = null;
    window.speechSynthesis?.cancel();
  }
  function pronounce(word: string) {
    if (recording) return;
    warn("");
    if(voice){
      beforeSpeak()
      silence()
      play(true)
      try{
        localStop.current=speakLocal(voice,[word],0,0,0.9,1,()=>{},()=>{},e=>{play(false);if(e)warn(e.message)})
      }catch{play(false);warn("Pronunciation unavailable.")}
      return
    }
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      warn("Speech is unavailable in this browser.");
      return;
    }
    beforeSpeak();
    silence();
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = "en-US";
    utterance.rate = 0.9;
    utterance.voice =
      speechSynthesis.getVoices().find((v) => v.localService && /^en[-_]US/i.test(v.lang)) ?? null;
    speech.current = utterance;
    play(true);
    utterance.onend = () => {
      if (speech.current === utterance) {
        speech.current = null;
        play(false);
      }
    };
    utterance.onerror = () => {
      if (speech.current === utterance) {
        speech.current = null;
        play(false);
        warn("Pronunciation unavailable. Try again.");
      }
    };
    speechSynthesis.speak(utterance);
  }
  const [item, set] = useState<Lookup>();
  const close = useRef<() => void>(() => {});
  const popup = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let version = 0;
    let timer: number | undefined;
    function dismiss() {
      silence();
      play(false);
      warn("");
      version++;
      clearTimeout(timer);
      set(undefined);
    }
    close.current = dismiss;
    function capture() {
      const s = window.getSelection(),
        pane = article.current;
      if (popup.current?.contains(s?.anchorNode ?? null)) return;
      if (
        !pane ||
        !s?.rangeCount ||
        s.isCollapsed ||
        !pane.contains(s.anchorNode) ||
        !pane.contains(s.focusNode)
      )
        return dismiss();
      const selected=s.toString().trim()
      const word = selected
        .toLowerCase()
        .replaceAll("’", "'")
        .replace(/^[^a-zA-Z\p{L}]+|[^a-zA-Z\p{L}]+$/gu, "")
        .replace(/'s$/, "");
      dismiss();
      const single=/^[a-z][a-z'-]{0,62}[a-z]$/.test(word)
      if(!single&&(selected.length<3||selected.length>2000))return;
      const id = version;
      const range=s.getRangeAt(0)
      const rect = range.getBoundingClientRect();
      const passage=range.startContainer.parentElement?.closest<HTMLElement>('[data-passage]')
      let context:string|undefined
      if(single&&passage){
        const before=range.cloneRange()
        before.selectNodeContents(passage)
        before.setEnd(range.startContainer,range.startOffset)
        const body=passage.textContent||''
        const sentence=sentenceAt(body,before.toString().length)
        context=body.slice(sentence[0],sentence[1]).trim().slice(0,500)
      }
      const above = rect.top > innerHeight - 240 && rect.top > innerHeight / 2;
      const width = Math.min(340, innerWidth - 24);
      const box = {
        word,
        context,
        selection:single?undefined:selected,
        above,
        left: Math.max(
          12,
          Math.min(innerWidth - width - 12, rect.left + rect.width / 2 - width / 2),
        ),
        top: above ? Math.min(innerHeight-12,rect.top-12) : Math.max(12,rect.bottom+12),
      };
      timer = window.setTimeout(async () => {
        if (id !== version) return;
        set(box);
        setSaved(undefined);
        if(!single)return;
        try {
          for (const lemma of forms(word)) {
            const entries = await load(lemma[0]);
            if (id !== version) return;
            if (Object.hasOwn(entries, lemma)) {
              set({ ...box, lemma, senses: entries[lemma] });
              return;
            }
          }
          set({ ...box, error: "No English definition found." });
        } catch {
          if (id === version) set({ ...box, error: "Connect to load this dictionary entry." });
        }
      }, 330);
    }
    function outside(e: Event) {
      if (!popup.current?.contains(e.target as Node)) dismiss();
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape" && popup.current) {
        e.stopImmediatePropagation();
        dismiss();
      }
    }
    document.addEventListener("selectionchange", capture);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("scroll", outside, true);
    window.addEventListener("resize", dismiss);
    window.addEventListener("keydown", escape, true);
    return () => {
      version++;
      clearTimeout(timer);
      silence();
      document.removeEventListener("selectionchange", capture);
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("scroll", outside, true);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("keydown", escape, true);
    };
  }, [article]);
  if (!item) return null;
  async function saveSelection(value:Lookup){
    setSaving(true)
    try{
      if(value.selection){
        const db=await openNexus()
        try{
          const saved=await insertTranscript(db,makeMemory('note',value.selection,bookTitle))
          setSaved({text:'Saved to Drop',id:saved.id})
        }finally{db.close()}
      }else{
        const now=Date.now()
        const phrase=value.word
        const existing=(await readReviews<WordGoal>()).find(entry=>entry.kind==='word'&&!entry.retired&&entry.phrase.toLowerCase()===phrase)
        const entry:WordGoal={
          ...(existing??{id:crypto.randomUUID(),kind:'word',phrase,at:now,due:now,passes:0}),
          meaning:existing?.meaning||value.senses?.[0]?.[1],context:existing?.context||value.context,
        }
        if(!existing||(!existing.meaning&&entry.meaning)||(!existing.context&&entry.context))await putReview(entry)
        setSaved({text:'Saved to Active vocabulary'})
      }
    }catch{setSaved({text:'Could not save. Try again.'})}
    finally{setSaving(false)}
  }
  return (
    <div
      ref={popup}
      role="dialog"
      aria-label={item.selection?"Selected text":"Dictionary"}
      className="fixed z-[250] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card px-4 pb-4 text-sm text-foreground shadow-xl"
      style={{
        left: item.left,
        top: item.top,
        width: "min(340px, calc(100vw - 24px))",
        maxHeight: Math.min(270, (item.above ? item.top : innerHeight - item.top) - 12),
        transform: item.above ? "translateY(-100%)" : undefined,
      }}
    >
      <div className="sticky top-0 flex items-center justify-between bg-card">
        <strong className="font-display text-xl break-all">{item.selection?"Selected text":item.word}</strong>
        {!item.selection&&<button
          type="button"
          aria-label={"Pronounce " + item.word}
          title="Pronounce"
          disabled={recording || playing}
          className="mr-auto grid min-h-11 min-w-11 place-items-center text-primary disabled:opacity-50"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => pronounce(item.word)}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="20"
            height="20"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          >
            <path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14" />
          </svg>
        </button>}
        <button
          aria-label="Close dictionary"
          className="min-h-11 min-w-11 text-xl"
          onClick={() => close.current()}
        >
          ×
        </button>
      </div>
      {item.selection?<p className="line-clamp-3">{item.selection}</p>:<div aria-live="polite">
        {audioError && <p className="text-xs text-muted">{audioError}</p>}
        {item.lemma && item.lemma !== item.word && (
          <p className="text-xs text-muted">{item.lemma}</p>
        )}
        {item.senses?.map(([part, ...meanings]) => (
          <div key={part} className="mb-2">
            <em className="text-xs text-muted">{part}</em>
            {meanings.map((meaning, i) => (
              <p key={i} className="mt-1">
                {meaning}
              </p>
            ))}
          </div>
        )) ??
          item.error ??
          "Looking up…"}
      </div>}
      {saved?.text.startsWith('Saved')?<div className="mt-2 flex flex-wrap items-center gap-2"><p role="status">{saved.text}</p>
        {saved.id?<Link className="text-primary underline" to="/studio/train" state={{recallMemory:saved.id}}>Practise in Flow</Link>:
          <Link className="text-primary underline" to="/studio/track?section=vocabulary">Review words</Link>}</div>:
        <button type="button" className="mt-2 min-h-11 rounded-lg bg-primary px-3 font-medium text-white" disabled={recording||saving}
          onPointerDown={e=>e.preventDefault()} onClick={()=>void saveSelection(item)}>{item.selection?'Save selection':'Save word'}</button>}
      {saved&&!saved.text.startsWith('Saved')&&<p role="status">{saved.text}</p>}
      {!item.selection&&<a
        href="/dictionary/v1/LICENSE.txt"
        target="_blank"
        rel="noreferrer"
        className="text-xs text-muted underline"
      >
        WordNet 3.1
      </a>}
    </div>
  );
}
