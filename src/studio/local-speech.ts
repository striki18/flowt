import type { Narrator } from "./voice-files";
import { sentenceAt } from "./listen";

let worker: Worker | undefined;
let idle: number | undefined;
let queue = Promise.resolve();
const recent = new Map<string, Clip>();
type Clip = { pcm: Float32Array<ArrayBuffer>; rate: number };
function release() {
  worker?.terminate();
  worker = undefined;
}
function render(text: string, voice: Narrator, speed: number, signal: AbortSignal) {
  const result = queue.then(() => {
    signal.throwIfAborted();
    const key = JSON.stringify([voice, speed, text]);
    const hit = recent.get(key);
    if (hit) return hit;
    clearTimeout(idle);
    const engine = (worker ??= new Worker(new URL("./voice-worker.ts", import.meta.url), {
      type: "module",
    }));
    return new Promise<Clip>((resolve, reject) => {
      const fail = (message: string) => {
        release();
        reject(Error(message));
      };
      const timeout = setTimeout(() => fail("Voice timed out. Try a device voice."), 90000);
      engine.onmessage = ({ data }) => {
        clearTimeout(timeout);
        if (data.error || !data.pcm?.length) fail(data.error || "No sound generated.");
        else {
          recent.set(key, data);
          if (recent.size > 5) recent.delete(recent.keys().next().value!);
          idle = window.setTimeout(() => {
            recent.clear();
            release();
          }, 120000);
          resolve(data);
        }
      };
      engine.onerror = () => {
        clearTimeout(timeout);
        fail("Voice unavailable. Try a device voice.");
      };
      engine.postMessage({ text, voice, speed });
    });
  });
  queue = result.then(
    () => {},
    () => {},
  );
  return result;
}

function* parts(pages: string[], first: number, from: number) {
  for (let n = first; n < pages.length; n++) {
    const text = pages[n];
    for (let offset = n === first ? from : 0; offset < text.length;) {
      let end = sentenceAt(text, offset)[1];
      if (end <= offset) end = text.length;
      if (end - offset > 180) {
        const space = text.lastIndexOf(" ", offset + 180);
        end = space > offset + 60 ? space + 1 : offset + 180;
      }
      const part = text.slice(offset, end);
      if (part.trim()) yield { n, offset, part, last: !text.slice(end).trim() };
      offset = end;
    }
  }
}

// Schedule two sentences ahead without waiting for the previous audio to end.
export function speakLocal(
  voice: Narrator,
  pages: string[],
  first: number,
  from: number,
  rate: number,
  pitch: number,
  progress: (n: number, at: number) => void,
  completed: (n: number, offset: number) => void,
  finish: (error?: Error) => void,
) {
  const ctx = new AudioContext();
  const controller = new AbortController();
  const signal = controller.signal;
  const stream = parts(pages, first, from);
  let next = stream.next();
  let end = 0,
    queued = 0,
    rendering = false,
    done = false;
  const timeline: { start: number; duration: number; n: number; part: string; offset: number }[] =
    [];
  const tick = window.setInterval(() => {
    const now = ctx.currentTime;
    const clip = timeline.find((c) => now >= c.start && now < c.start + c.duration);
    if (!clip) return;
    const at = Math.floor(((now - clip.start) * clip.part.length) / clip.duration);
    progress(clip.n, clip.offset + clip.part.lastIndexOf(" ", at) + 1);
  }, 120);
  const stop = () => {
    if (signal.aborted) return;
    controller.abort();
    clearInterval(tick);
    void ctx.close().catch(() => {});
  };
  function close(error?: Error) {
    if (signal.aborted) return;
    stop();
    finish(error);
  }
  async function pump() {
    if (rendering || done || signal.aborted) return;
    rendering = true;
    try {
      while (queued < 3 && !signal.aborted) {
        if (next.done) {
          done = true;
          if (!queued) close();
          break;
        }
        const { part, n, offset, last } = next.value;
        next = stream.next();
        const { pcm, rate: hz } = await render(part, voice, rate / pitch, signal);
        // Pair short sentences after startup or an underrun. The next iteration
        // reuses the cached clip and schedules both on the same audio clock.
        if (
          !queued &&
          !next.done &&
          part.length + next.value.part.length <= 120 &&
          !signal.aborted
        ) {
          await render(next.value.part, voice, rate / pitch, signal);
        }
        if (signal.aborted) return;
        const buffer = ctx.createBuffer(1, pcm.length, hz);
        buffer.copyToChannel(pcm, 0);
        const node = ctx.createBufferSource();
        node.buffer = buffer;
        node.playbackRate.value = pitch;
        node.connect(ctx.destination);
        const start = Math.max(ctx.currentTime, end);
        const duration = buffer.duration / pitch;
        end = start + duration;
        timeline.push({ start, duration, n, offset, part });
        queued++;
        node.onended = () => {
          if (signal.aborted) return;
          timeline.shift();
          queued--;
          if (last) completed(n, n === first ? from : 0);
          if (done && !queued) close();
          else void pump();
        };
        node.start(start);
      }
    } catch (e) {
      close(e instanceof Error ? e : Error("Voice unavailable."));
    } finally {
      rendering = false;
    }
  }
  void ctx
    .resume()
    .then(pump)
    .catch(() => close(Error("Tap Play to resume.")));
  return stop;
}
