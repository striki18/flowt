import { getGeminiKey } from "./services";

export const narrators = ["Kore", "Puck", "Aoede", "Charon", "Leda", "Fenrir"];

async function loadVoice(ctx: AudioContext, text: string, voice: string, signal: AbortSignal) {
  const key = getGeminiKey();
  if (!key) throw Error("Add your API key in Settings or use the default voice.");
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      model: "gemini-3.8-flash-tts",
      store: false,
      input: [{ type: "user_input", content: [{ type: "text", text }] }],
      response_format: { type: "audio" },
      generation_config: { speech_config: [{ voice }] },
    }),
  });
  if ([408,429,500,502,503,504].includes(response.status)) {
    const hint=response.headers.get("Retry-After")
    const wait=hint && !/^\d+$/.test(hint)?Date.parse(hint)-Date.now():Number(hint)*1000
    throw new TemporaryFailure(response.status===429?"Voice limit reached. Try again later.":"Online voice temporarily unavailable.",wait)
  }
  if (!response.ok)
    throw Error(
      response.status === 429
        ? "Voice limit reached. Try the default voice."
        : "Online voice unavailable. Check your key or try the default voice.",
    );
  const result = await response.json();
  const data = result.steps
    ?.flatMap((step: any) => (step.type === "model_output" ? step.content : []))
    .find((part: any) => part?.type === "audio")?.data;
  if (!data) throw Error("No narration returned. Try the default voice.");
  const bytes = Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0));
  return ctx.decodeAudioData(bytes.buffer);
}

class TemporaryFailure extends Error {
  constructor(message:string, readonly wait:number){ super(message) }
}
export async function narrate(ctx:AudioContext,text:string,voice:string,signal:AbortSignal){
  for(let attempt=0;;attempt++){
    signal.throwIfAborted()
    const timeout=AbortSignal.timeout(45000)
    try {
      return await loadVoice(ctx,text,voice,AbortSignal.any([signal,timeout]))
    } catch(error){
      signal.throwIfAborted()
      if(attempt>=3 || !(error instanceof TemporaryFailure || error instanceof TypeError || timeout.aborted)) throw error
      const delay=Math.max(1500*2**attempt,error instanceof TemporaryFailure?error.wait||0:0)
      if(delay>90000)throw error
      await new Promise<void>((resolve,reject)=>{
        const abort=()=>{clearTimeout(timer);reject(signal.reason)}
        const timer=setTimeout(()=>{signal.removeEventListener("abort",abort);resolve()},delay)
        signal.addEventListener("abort",abort,{once:true})
      })
    }
  }
}
