import type {Narrator} from "./voice-files"
import {speakLocal} from "./local-speech"
import { useEffect, useRef, useState, type RefObject } from "react";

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
}: {
  voice?:Narrator;
  article: RefObject<HTMLElement | null>;
  beforeSpeak: () => void;
  recording: boolean;
}) {
  const [audioError, warn] = useState("");
  const [playing, play] = useState(false);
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
      const word = s
        .toString()
        .trim()
        .toLowerCase()
        .replaceAll("’", "'")
        .replace(/^[^a-zA-Z\p{L}]+|[^a-zA-Z\p{L}]+$/gu, "")
        .replace(/'s$/, "");
      dismiss();
      if (!/^[a-z][a-z'-]{0,62}[a-z]$/.test(word)) return;
      const id = version;
      const rect = s.getRangeAt(0).getBoundingClientRect();
      const above = rect.top > innerHeight - 240 && rect.top > innerHeight / 2;
      const width = Math.min(340, innerWidth - 24);
      const box = {
        word,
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
  return (
    <div
      ref={popup}
      role="dialog"
      aria-label="Dictionary"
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
        <strong className="font-display text-xl break-all">{item.word}</strong>
        <button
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
        </button>
        <button
          aria-label="Close dictionary"
          className="min-h-11 min-w-11 text-xl"
          onClick={() => close.current()}
        >
          ×
        </button>
      </div>
      <div aria-live="polite">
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
      </div>
      <a
        href="/dictionary/v1/LICENSE.txt"
        target="_blank"
        rel="noreferrer"
        className="text-xs text-muted underline"
      >
        WordNet 3.1
      </a>
    </div>
  );
}
