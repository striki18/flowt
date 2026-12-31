import { narrate } from "./narration";

const segmenter = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("en", { granularity: "sentence" }) : null;

export function sentenceStarts(text:string){
  return new Set(segmenter ? Array.from(segmenter.segment(text), s=>s.index) :
    Array.from(text.matchAll(/[.!?]+\s+/g),m=>m.index+m[0].length))
}

export function sentenceAt(text: string, at: number) {
  const segment = segmenter?.segment(text).containing(at);
  if (segment) return [segment.index, segment.index + segment.segment.length];
  let start = 0;
  for (const part of text.matchAll(/[.!?]+["')]*\s+/g)) {
    const end = part.index! + part[0].length;
    if (end > at) return [start, end];
    start = end;
  }
  return [start, text.length];
}

// Use the actual text node under the finger, including paragraphs without word spans.
export function tappedOffset(p: HTMLElement, x: number, y: number) {
  const doc = document as Document & {
    caretPositionFromPoint?: (x:number,y:number)=>{offsetNode:Node;offset:number}|null;
    caretRangeFromPoint?: (x:number,y:number)=>Range|null;
  };
  const caret = doc.caretPositionFromPoint?.(x,y);
  const range = caret ? null : doc.caretRangeFromPoint?.(x,y);
  const node = caret?.offsetNode ?? range?.startContainer;
  if (!node || !p.contains(node)) return;
  const before = document.createRange();
  before.selectNodeContents(p);
  before.setEnd(node, caret?.offset ?? range!.startOffset);
  return Math.max(0, Math.min(before.toString().length, (p.textContent?.length ?? 1)-1));
}

// Shorten digital padding at clip edges only. Leave breaths and internal pauses intact.
function bounds(buffer: AudioBuffer) {
  const samples = buffer.getChannelData(0);
  let a=0,b=samples.length;
  while (a<b && Math.abs(samples[a])<0.0005) a++;
  if(a===b) return [0,buffer.duration];
  while(b>a && Math.abs(samples[b-1])<0.0005) b--;
  const offset=Math.max(0,a/buffer.sampleRate-0.035);
  return [offset,Math.min(buffer.duration,b/buffer.sampleRate+0.09)-offset];
}

export type ClipCache = Map<string,AudioBuffer>;

export function streamBook(ctx:AudioContext, signal:AbortSignal, pages:string[], first:number,
  from:number, voice:string, rate:number, cache:ClipCache,
  progress:(n:number,offset:number)=>void, finish:(error?:Error, missed?:number)=>void, completed:(n:number,from:number)=>void) {
  let playing=first, next=first, end=0, pumping=false;
  let failure:Error|undefined;
  const pending=new Map<number,Promise<AudioBuffer|Error>>();
  const timeline:{n:number;start:number;duration:number;offset:number}[]=[];
  function prepare(n:number) {
    if(n>=pages.length || pending.has(n))return;
    const text=pages[n].slice(n===first?from:0);
    const key=voice+"\n"+text;
    const cached=cache.get(key);
    pending.set(n,cached?Promise.resolve(cached):narrate(ctx,text,voice,signal).then(buffer=>{
      if(!signal.aborted){
        cache.set(key,buffer);
        if(cache.size>7)cache.delete(cache.keys().next().value!);
      }
      return buffer;
    }).catch(e=>e instanceof Error?e:new Error("Online voice unavailable.")));
  }
  let lastPage=-1,lastOffset=-1;
  function tick(){
    if(signal.aborted || ctx.state!=="running")return;
    const now=ctx.currentTime;
    const clip=timeline.find(c=>c.start<=now && now<c.start+c.duration);
    if(!clip)return;
    const {n,start,duration,offset}=clip;
    const estimated=offset+Math.floor((pages[n].length-offset)*(now-start)/duration);
    const word=Math.max(offset,pages[n].lastIndexOf(" ",estimated)+1);
    if(n!==lastPage||word!==lastOffset){
      lastPage=n;lastOffset=word;progress(n,word);
    }
  }
  const timer=window.setInterval(tick,100);
  signal.addEventListener("abort",()=>clearInterval(timer),{once:true});

  async function pump(){
    if(pumping||signal.aborted||failure)return;
    pumping=true;
    try {
      while(next<pages.length && next<=playing+2 && !signal.aborted){
        const n=next;
        prepare(n);
        const buffer=await pending.get(n)!;
        pending.delete(n);
        if(signal.aborted)return;
        if(buffer instanceof Error)throw buffer;
        const source=ctx.createBufferSource();
        source.buffer=buffer;
        source.playbackRate.value=rate;
        source.connect(ctx.destination);
        const [skip,length]=bounds(buffer);
        const start=Math.max(ctx.currentTime,end);
        const duration=length/rate;
        end=start+duration;
        timeline.push({n,start,duration,offset:n===first?from:0});
        source.onended=()=>{
          if(signal.aborted)return;
          completed(n,n===first?from:0);
          playing=n+1;
          while(timeline.length && timeline[0].n<=n)timeline.shift();
          if(!timeline.length && (failure||playing===pages.length)){finish(failure,next);return}
          tick();
          void pump();
        };
        source.start(start,skip,length);
        next++;
        tick();
        // Only speculate after the first request succeeds, and at most two clips ahead.
        if(next+1<=playing+2){prepare(next);prepare(next+1)}
      }
    } catch(e){
      failure=e instanceof Error?e:new Error("Playback failed.");
      if(!signal.aborted && !timeline.length)finish(failure,next);
    } finally { pumping=false }
  }
  void pump();
}
