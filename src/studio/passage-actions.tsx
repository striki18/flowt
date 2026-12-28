import { useEffect, useState, type RefObject } from "react";
import { Link } from "react-router";
import { insertTranscript, makeMemory, openNexus } from "./nexus-store";
import { secondary } from "./layout";

export function PassageActions({
  article,
  source,
  title,
  disabled,
}: {
  article: RefObject<HTMLElement | null>;
  source: string;
  title: string;
  disabled: boolean;
}) {
  const [selection, select] = useState("");
  const [busy, lock] = useState(false);
  const [error, warn] = useState("");
  const [saved, remember] = useState<{ id: string; text: string }>();
  useEffect(() => {
    function capture() {
      const s = window.getSelection();
      if (!s?.rangeCount || s.isCollapsed) return;
      if (article.current?.contains(s.anchorNode) && article.current.contains(s.focusNode)) {
        const text = s.toString().trim();
        if (text && source.includes(text)) select(text);
      }
    }
    document.addEventListener("selectionchange", capture);
    return () => document.removeEventListener("selectionchange", capture);
  }, [article, source]);
  const text = selection || source;
  async function save() {
    lock(true);
    warn("");
    try {
      const db = await openNexus();
      try {
        const item = makeMemory("note", text, title);
        const entry = await insertTranscript(db, item);
        remember({ id: entry.id, text });
      } finally {
        db.close();
      }
    } catch {
      warn("Could not save to Notes. Check browser storage and retry.");
    } finally {
      lock(false);
    }
  }
  return (
    <div className="space-y-2">
      {selection && (
        <p className="text-sm text-muted">
          Selected · {selection.slice(0, 64)}
          {selection.length > 64 ? "…" : ""}{" "}
          <button className="underline" onClick={() => select("")}>
            Use full passage
          </button>
        </p>
      )}
      {saved?.text === text ? (
        <div className="flex flex-wrap items-center gap-3">
          <span role="status" className="text-sm">
            Saved in Notes
          </span>
          {!disabled && (
            <Link className={secondary} to="/studio/train" state={{ recallMemory: saved.id }}>
              Practise in Train
            </Link>
          )}
        </div>
      ) : (
        <button className={secondary} disabled={disabled || busy} onClick={() => void save()}>
          {selection ? "Save selection to Notes" : "Save passage to Notes"}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
