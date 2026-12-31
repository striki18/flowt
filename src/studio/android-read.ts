import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export const androidRead = Capacitor.getPlatform() === "android";
type Event = { id: string; type: "start" | "word" | "done" | "error"; at: number };
const speech = registerPlugin<{
  voices(): Promise<{ voices: SpeechSynthesisVoice[] }>;
  addListener(name: "progress", fn: (event: Event) => void): Promise<PluginListenerHandle>;
  enqueue(data: {
    session: string;
    id: string;
    first: boolean;
    text: string;
    voice: string;
    rate: number;
    pitch: number;
  }): Promise<void>;
  stop(data: { session: string }): Promise<void>;
}>("ReadSpeech");

export async function androidVoices() {
  return (await speech.voices()).voices;
}

type Span = { page: number; offset: number; start: number; end: number; last: boolean };
// Keep page boundaries inside utterances. Split long runs at natural pauses.
export function* batches(pages: string[], first: number, from: number) {
  let text = "",
    spans: Span[] = [];
  for (let page = first; page < pages.length; page++) {
    const source = pages[page];
    let offset = page === first ? from : 0;
    while (offset < source.length) {
      const room = 1200 - text.length;
      let end = Math.min(source.length, offset + room);
      if (end < source.length) {
        const slice = source.slice(offset, end);
        const stop = Math.max(
          slice.lastIndexOf(". "),
          slice.lastIndexOf("? "),
          slice.lastIndexOf("! "),
        );
        const cut = stop > room / 2 ? stop : slice.lastIndexOf(" ");
        if (cut > 0) end = offset + cut + 1;
        else if (/[\uD800-\uDBFF]/.test(source[end - 1])) end--;
      }
      const start = text.length;
      text += source.slice(offset, end);
      spans.push({ page, offset, start, end: text.length, last: end === source.length });
      offset = end;
      if (end < source.length || text.length >= 1000) {
        if (text.trim()) yield { text, spans };
        text = "";
        spans = [];
      } else text += " ";
    }
  }
  if (text.trim()) yield { text, spans };
}

export function speakAndroid(
  voice: string,
  pages: string[],
  first: number,
  from: number,
  rate: number,
  pitch: number,
  progress: (page: number, at: number) => void,
  completed: (page: number, offset: number) => void,
  finish: (error?: Error) => void,
) {
  const session = crypto.randomUUID();
  const stream = batches(pages, first, from);
  const pending = new Map<string, Span[]>();
  let count = 0,
    stopped = false,
    listener: PluginListenerHandle | undefined;
  function stop() {
    if (stopped) return;
    stopped = true;
    void listener?.remove();
    void speech.stop({ session });
  }
  function fail() {
    if (stopped) return;
    stop();
    finish(Error("Could not play this Android voice. Try another installed voice."));
  }
  function fill() {
    while (!stopped && pending.size < 3) {
      const next = stream.next();
      if (next.done) break;
      const id = session + "-" + count++;
      pending.set(id, next.value.spans);
      void speech
        .enqueue({ session, id, first: count === 1, text: next.value.text, voice, rate, pitch })
        .catch(fail);
    }
    if (!pending.size && !stopped) {
      stop();
      finish();
    }
  }
  void speech
    .addListener("progress", ({ id, type, at }) => {
      const spans = pending.get(id);
      if (stopped || !spans) return;
      if (type === "error") return fail();
      while (spans.length && (type === "done" || at >= spans[0].end)) {
        const span = spans.shift()!;
        if (span.last) completed(span.page, span.page === first ? from : 0);
      }
      if (type === "done") {
        pending.delete(id);
        fill();
        return;
      }
      const span = spans[0];
      if (span) progress(span.page, span.offset + Math.max(0, at - span.start));
    })
    .then((handle) => {
      if (stopped) return handle.remove();
      listener = handle;
      fill();
    })
    .catch(fail);
  return stop;
}
