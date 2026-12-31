import { copyFileSync, mkdirSync } from "node:fs";
const dest = "public/kokoro-v1/";
mkdirSync(dest, { recursive: true });
for (const id of ["af_heart", "af_bella", "bf_emma", "am_michael", "bm_george", "bm_daniel"]) {
  copyFileSync("node_modules/kokoro-js/voices/" + id + ".bin", dest + id + ".bin");
}
for (const ext of ["wasm", "mjs"]) {
  const file = "ort-wasm-simd-threaded.jsep." + ext;
  copyFileSync("node_modules/onnxruntime-web/dist/" + file, dest + file);
}
copyFileSync("node_modules/kokoro-js/LICENSE", dest + "LICENSE.txt");
