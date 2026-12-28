import { getGeminiKey } from "./services";

export const narrators = ["Kore", "Puck", "Aoede", "Charon", "Leda", "Fenrir"];

export async function narrate(ctx: AudioContext, text: string, voice: string, signal: AbortSignal) {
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
