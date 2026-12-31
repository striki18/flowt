import { KokoroTTS } from "kokoro-js";
import { AutoTokenizer, env } from "@huggingface/transformers";
import { engineCache, model, runtime, type Narrator } from "./voice-files";

let nextId=0;
const callbacks=new Map<number,{resolve:(value:unknown)=>void;reject:(reason:Error)=>void}>();
async function load(native:boolean) {
  const cache = await caches.open(engineCache);
  env.allowLocalModels = false;
  env.useCustomCache = true;
  env.customCache = cache;
  if(native){
    const tokenizer=await AutoTokenizer.from_pretrained(model,{local_files_only:true}).catch(()=>AutoTokenizer.from_pretrained(model));
    const modelProxy=({input_ids,style,speed}:Record<string,{data:ArrayLike<number|bigint>}>)=>new Promise((resolve,reject)=>{
      const id=++nextId;
      callbacks.set(id,{resolve,reject});
      self.postMessage({native:true,id,ids:Array.from(input_ids.data,Number),style:Array.from(style.data,Number),speed:Number(speed.data[0])});
    });
    return new KokoroTTS(modelProxy as unknown as ConstructorParameters<typeof KokoroTTS>[0],tokenizer);
  }
  const wasm = env.backends.onnx.wasm!;
  wasm.numThreads = 1;
  wasm.wasmPaths = { mjs: new URL(runtime + "mjs", location.origin).href };
  wasm.wasmBinary = await (await cache.match(runtime + "wasm"))!.arrayBuffer();
  return KokoroTTS.from_pretrained(model, { dtype: "q8", device: "wasm" });
}
let engine: ReturnType<typeof load> | undefined;
self.onmessage = async ({ data }: { data: { warm?:boolean; native?:boolean; id?:number; pcm?:Float32Array; error?:string; text: string; voice: Narrator; speed: number } }) => {
  if(data.id!==undefined){
    const request=callbacks.get(data.id);
    callbacks.delete(data.id);
    if(data.error)request?.reject(Error(data.error));
    else request?.resolve({waveform:{data:data.pcm}});
    return;
  }
  if(data.warm){
    const loading=engine??=load(!!data.native)
    void loading.catch(()=>{if(engine===loading)engine=undefined})
    return
  }
  try {
    const tts = await (engine ??= load(!!data.native));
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
