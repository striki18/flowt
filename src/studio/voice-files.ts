export const catalog = {
  af_heart: "Heart",
  af_bella: "Bella",
  bf_emma: "Emma",
  am_michael: "Michael",
  bm_george: "George",
  bm_daniel: "Daniel",
};
export type Narrator = keyof typeof catalog;
export const ids = Object.keys(catalog) as Narrator[];
export const model = "onnx-community/Kokoro-82M-v1.0-ONNX";
export const root = "https://huggingface.co/" + model + "/resolve/main/";
export const runtime = "/kokoro-v1/ort-wasm-simd-threaded.jsep.";
export const engineCache = "flowt-kokoro-v1";
export const dataUrl = (id: Narrator) => root + "voices/" + id + ".bin";
export const isNarrator = (v: string): v is Narrator => ids.some((id) => id === v);
export const weights = root + "onnx/model_quantized.onnx";
const baseFiles = [
  root + "config.json",
  root + "tokenizer.json",
  root + "tokenizer_config.json",
  runtime + "wasm",
  weights,
];

export async function downloaded() {
  if (!window.caches) return [];
  const [engine, voices] = await Promise.all([
    caches.open(engineCache),
    caches.open("kokoro-voices"),
  ]);
  const keys = new Set((await engine.keys()).map((k) => k.url));
  if (!baseFiles.every((k) => keys.has(new URL(k, location.href).href))) return [];
  const installed = new Set((await voices.keys()).map((k) => k.url));
  return ids.filter((id) => installed.has(dataUrl(id)));
}

export async function downloadVoice(
  id: Narrator,
  progress: (s: string) => void,
  signal: AbortSignal,
) {
  const cache = await caches.open(engineCache);
  const stored = new Set((await cache.keys()).map((k) => k.url));
  for (const file of [...baseFiles, dataUrl(id)]) {
    if (stored.has(new URL(file, location.href).href)) continue;
    const voice = file === dataUrl(id);
    const url = voice ? "/kokoro-v1/" + id + ".bin" : file;
    const res = await fetch(url, { signal });
    if (!res.ok || !res.body) throw Error("Download failed. Check your connection and retry.");
    const reader = res.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
      if (file === weights) progress(Math.floor((100 * size) / 92361116) + "%");
    }
    const blob = new Blob(chunks);
    if (file === weights) {
      const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
      const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join(
        "",
      );
      if (hash !== "fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478")
        throw Error("Incomplete or changed speech model. Retry later.");
    } else if (file.endsWith(".json")) JSON.parse(await blob.text());
    else if (voice ? size !== 522240 : size !== 21596019) throw Error("Incomplete voice files.");
    signal.throwIfAborted();
    await (voice ? await caches.open("kokoro-voices") : cache).put(file, new Response(blob));
  }
}
