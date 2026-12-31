import { useEffect, useRef, useState } from "react";
import { catalog, downloaded, downloadVoice, ids, type Narrator } from "./voice-files";
import { get, update } from "./library-store";

export function VoiceSettings() {
  const [ready, list] = useState<Narrator[]>([]);
  const [tuning,tune]=useState({rate:1,pitch:1})
  async function change(key:"rate"|"pitch",value:number){
    try{await update<Record<string,unknown>>("reader-style",old=>({...old,[key]:value}));tune(old=>({...old,[key]:value}))}catch{warn("Could not save this setting.")}
  }
  const [choice, choose] = useState("");
  const [preview, playing] = useState("");
  const [busy, loading] = useState("");
  const [status, progress] = useState("");
  const [error, warn] = useState("");
  const audio = useRef<HTMLAudioElement | null>(null);
  const sampleURL = useRef("");
  function stopPreview() {
    audio.current?.pause();
    audio.current = null;
    if (sampleURL.current) URL.revokeObjectURL(sampleURL.current);
    sampleURL.current = "";
  }
  const abort = useRef<AbortController | null>(null);
  useEffect(() => {
    void downloaded()
      .then(list)
      .catch(() => warn("Allow storage to download voices."));
    void get<{ voice?: string; rate?:number; pitch?:number }>("reader-style").then(p=>{choose(p?.voice||"");tune({rate:p?.rate??1,pitch:p?.pitch??1})});
    return () => {
      stopPreview();
      abort.current?.abort();
    };
  }, []);
  async function sample(id: Narrator) {
    stopPreview();
    warn("");
    if (preview === id) {
      playing("");
      return;
    }
    const clip = new Audio();
    audio.current = clip;
    playing(id);
    clip.onended = () => {
      if (audio.current === clip) playing("");
    };
    try {
      const res = await fetch("/voice-samples/" + id + ".wav");
      if (!res.ok) throw Error();
      const blob = await res.blob();
      if (audio.current !== clip) return;
      sampleURL.current = URL.createObjectURL(blob);
      clip.src = sampleURL.current;
      await clip.play();
    } catch {
      if (audio.current === clip) {
        playing("");
        warn("Preview unavailable.");
      }
    }
  }
  async function useVoice(id: Narrator) {
    warn("");
    try {
      await update<Record<string, unknown>>("reader-style", (p) => ({ ...p, voice: id }));
      choose(id);
    } catch {
      warn("Could not save this voice.");
    }
  }
  async function install(id: Narrator) {
    const controller = new AbortController();
    abort.current = controller;
    loading(id);
    progress("Saving…");
    warn("");
    try {
      await downloadVoice(id, progress, controller.signal);
      const verified=await downloaded();
      if(!verified.includes(id))throw Error("Incomplete download");
      list(verified);
      if (!ready.length) await useVoice(id);
    } catch (e) {
      if (!controller.signal.aborted)
        warn(
          e instanceof Error && e.name === "QuotaExceededError"
            ? "Free some space and retry."
            : "Download failed. Check your connection and retry.",
        );
    } finally {
      loading("");
    }
  }
  return (
    <details
      name="preferences"
      onToggle={(e) => {
        if (!e.currentTarget.open) {
          stopPreview();
          playing("");
        }
      }}
    >
      <summary>
        <svg
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        >
          <path d="M3 14v-2a9 9 0 0118 0v2M3 14h4v7H5a2 2 0 01-2-2zM21 14h-4v7h2a2 2 0 002-2z" />
        </svg>
        Voices, speed &amp; pitch
      </summary>
      {(["rate","pitch"] as const).map(k=><label className="flex justify-between py-2 text-sm" key={k}>{k==="rate"?"Speed":"Pitch"}<select className="bg-card" value={tuning[k]} onChange={e=>void change(k,+e.target.value)}>{[...new Set([.75,.9,1,1.1,1.25,1.5,tuning[k]])].sort((a,b)=>a-b).map(v=><option key={v} value={v}>{v}×</option>)}</select></label>)}
      <p className="text-xs text-muted mb-2">
        {ready.length
          ? "Additional voices · 0.5 MB each"
          : "First download · 115 MB including the speech engine"}
      </p>
      {ids.map((id) => (
        <div className="voice-row" key={id}>
          <button
            aria-label={(preview === id ? "Stop " : "Preview ") + catalog[id]}
            onClick={() => sample(id)}
          >
            {preview === id ? "Ⅱ" : "▶"}
          </button>
          <div>
            {catalog[id]}
            <small>
              {id[0] === "a" ? "US" : "UK"} · {id[1] === "f" ? "Female" : "Male"}
            </small>
          </div>
          {ready.includes(id) ? (
            <button disabled={choice === id} onClick={() => void useVoice(id)}>
              {choice === id ? "✓ Selected" : "Use"}
            </button>
          ) : (
            <button
              disabled={!!busy && busy !== id}
              onClick={() => (busy ? abort.current?.abort() : void install(id))}
            >
              {busy === id ? status + " ×" : "Download"}
            </button>
          )}
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
