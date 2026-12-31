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

// Explicitly select a local engine. An unspecified browser default can be remote.
export function voiceId(v: SpeechSynthesisVoice) {
  return JSON.stringify([v.voiceURI, v.name, v.lang])
}

export function installedVoices() {
  const voices = window.speechSynthesis?.getVoices() ?? []
  return [...new Map(voices.filter(v=>v.localService).map(v=>[voiceId(v),v])).values()]
}
