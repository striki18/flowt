import { KokoroTTS } from "kokoro-js";
import { env } from "@huggingface/transformers";
import { engineCache, model, runtime, type Narrator } from "./voice-files";

async function load() {
  const cache = await caches.open(engineCache);
  env.allowLocalModels = false;
  env.useCustomCache = true;
  env.customCache = cache;
  const wasm = env.backends.onnx.wasm!;
  wasm.numThreads = 1;
  wasm.wasmPaths = { mjs: new URL(runtime + "mjs", location.origin).href };
  wasm.wasmBinary = await (await cache.match(runtime + "wasm"))!.arrayBuffer();
  return KokoroTTS.from_pretrained(model, { dtype: "q8", device: "wasm" });
}
let engine: ReturnType<typeof load> | undefined;
self.onmessage = async ({ data }: { data: { text: string; voice: Narrator; speed: number } }) => {
  try {
    const tts = await (engine ??= load());
    const clip = await tts.generate(data.text, { voice: data.voice, speed: data.speed });
    const pcm = new Float32Array(clip.audio);
    self.postMessage({ pcm, rate: clip.sampling_rate }, { transfer: [pcm.buffer] });
  } catch (e) {
    console.error(e);
    self.postMessage({
      error: "Unable to start this voice. Check your download or choose a device voice.",
    });
  }
};
