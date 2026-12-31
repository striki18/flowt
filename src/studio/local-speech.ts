import {Capacitor,registerPlugin} from "@capacitor/core";
const useNative=Capacitor.getPlatform()==="android";
const bookVoice=registerPlugin<{
  ready():Promise<{ready:boolean}>;
  stage(chunk:{offset:number;data:string}):Promise<void>;
  render(args:{ids:number[];style:number[];speed:number}):Promise<{pcm:string}>;
}>("BookVoice");
let staged:Promise<void>|undefined;
function prepareNative(){
  return staged??=(async()=>{
    if((await bookVoice.ready()).ready)return;
    const model=await (await caches.open(engineCache)).match(weights);
    if(!model)throw Error("Download a voice in Settings first.");
    const blob=await model.blob();
    for(let offset=0;offset<blob.size;offset+=1048576){
      const bytes=new Uint8Array(await blob.slice(offset,offset+1048576).arrayBuffer());
      let data="";
      for(let i=0;i<bytes.length;i+=8192)data+=String.fromCharCode(...bytes.subarray(i,i+8192));
      await bookVoice.stage({offset,data:btoa(data)});
    }
    if(!(await bookVoice.ready()).ready)throw Error("Voice setup incomplete.");
  })().finally(()=>{staged=undefined});
}
import { downloaded, weights, engineCache, type Narrator } from "./voice-files";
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
// Android Listen can prepare the downloaded model while the user chooses a passage.
function getWorker(){
  return worker??=new Worker(new URL("./voice-worker.ts",import.meta.url),{type:"module"})
}
export function warmVoice(){
  if(worker)return
  try{
    const w=getWorker()
    w.onerror=()=>{if(worker===w)release()}
    if(useNative)void prepareNative().catch(()=>{})
    w.postMessage({warm:true,native:useNative})
    idle=window.setTimeout(release,60000)
  }catch{release()}
}
function render(text: string, voice: Narrator, speed: number, signal: AbortSignal) {
  const result = queue.then(async () => {
    signal.throwIfAborted();
    const key = JSON.stringify([voice, speed, text]);
    const hit = recent.get(key);
    if (hit) return hit;
    clearTimeout(idle);
    if(useNative)await prepareNative();
    signal.throwIfAborted();
    const engine = getWorker();
    return new Promise<Clip>((resolve, reject) => {
      const cancel = () => fail("Stopped")
      const fail = (message: string) => {
        clearTimeout(timeout);
        signal.removeEventListener("abort",cancel);
        release();
        reject(Error(message));
      };
      const timeout = setTimeout(() => fail("Voice timed out. Try a device voice."), 90000);
      signal.addEventListener("abort",cancel,{once:true});
      engine.onmessage = async ({ data }) => {
        if(data.native){
          try {
            const {pcm}=await bookVoice.render({ids:data.ids,style:data.style,speed:data.speed});
            if(signal.aborted||worker!==engine)return;
            const samples=new Float32Array(Uint8Array.from(atob(pcm),c=>c.charCodeAt(0)).buffer);
            engine.postMessage({id:data.id,pcm:samples},[samples.buffer]);
          }catch{
            if(!signal.aborted&&worker===engine)engine.postMessage({id:data.id,error:"Voice unavailable"});
          }
          return;
        }
        clearTimeout(timeout);
        signal.removeEventListener("abort",cancel);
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
      engine.postMessage({ text, voice, speed, native:useNative });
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
      const limit=n===first&&offset===from?72:180;
      if (end - offset > limit) {
        const space = text.lastIndexOf(" ", offset + limit);
        end = space > offset ? space + 1 : offset + limit;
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
    clearTimeout(startup);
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
  const startup = window.setTimeout(()=>close(Error("Voice took too long. Try a device voice.")),95000);
  signal.addEventListener("abort",()=>clearTimeout(startup),{once:true});
  void Promise.all([ctx.resume(),downloaded()])
    .then(([,ready])=>{if(!ready.includes(voice))return close(Error("Download this voice in Settings first."));return pump()})
    .catch(() => close(Error("Tap Play to resume.")));
  return stop;
}
