import { Study } from "./study";
import type { Highlight } from "./pagination";
import { putReview, readReviews } from "./practice-local";
import type { WordGoal } from "./retention";
import { useEffect, useState, type RefObject } from "react";
import { Link } from "react-router";
import { insertTranscript, makeMemory, openNexus } from "./nexus-store";
import { secondary } from "./layout";

export function PassageActions({
  page,
  highlights,
  onHighlights,
  article,
  pages,
  source,
  title,
  disabled,
}: {
  page: number;
  highlights: Highlight[];
  onHighlights: (value: Highlight[]) => void;
  article: RefObject<HTMLElement | null>;
  pages: string[];
  source: string;
  title: string;
  disabled: boolean;
}) {
  const [selection, select] = useState("");
  const [selectedPage, choosePage] = useState(page);
  const [start, position] = useState(0);
  const [note, annotate] = useState("");
  const [status, report] = useState("");
  async function vocabulary() {
    lock(true);
    try {
      const existing = (await readReviews<WordGoal>()).some(
        (r) =>
          r.kind === "word" && !r.retired && r.phrase.toLowerCase() === selection.toLowerCase(),
      );
      if (!existing) {
        const entry: WordGoal = {
          id: crypto.randomUUID(),
          kind: "word",
          phrase: selection,
          at: Date.now(),
          passes: 0,
          due: Date.now(),
        };
        await putReview(entry);
      }
      report(existing ? "Already in Active vocabulary." : "Saved to Active vocabulary in Track.");
    } catch {
      warn("Could not save this word.");
    } finally {
      lock(false);
    }
  }
  const [busy, lock] = useState(false);
  const [error, warn] = useState("");
  const [saved, remember] = useState<{ id: string; text: string }>();
  useEffect(() => {
    function capture() {
      const s = window.getSelection();
      if (!s?.rangeCount || s.isCollapsed) return;
      if (article.current?.contains(s.anchorNode) && article.current.contains(s.focusNode)) {
        const text = s.toString().trim();
        const range = s.getRangeAt(0);
        const paragraph =
          range.startContainer.parentElement?.closest<HTMLElement>("[data-passage]");
        if (!paragraph || !paragraph.contains(range.endContainer)) {
          select("");
          return;
        }
        const index = Number(paragraph.dataset.passage);
        const passage = pages[index];
        if (text && passage?.includes(text)) {
          const prefix = range.cloneRange();
          prefix.selectNodeContents(paragraph);
          prefix.setEnd(range.startContainer, range.startOffset);
          choosePage(index);
          position(passage.indexOf(text, prefix.toString().length));
          select(text);
          report("");
          annotate("");
        }
      }
    }
    document.addEventListener("selectionchange", capture);
    return () => document.removeEventListener("selectionchange", capture);
  }, [article, pages, source]);
  const text = selection || source;
  async function save() {
    lock(true);
    warn("");
    try {
      const db = await openNexus();
      try {
        const item = makeMemory(
          "note",
          text,
          selection ? title.replace(/Passage \d+$/, "Passage " + (selectedPage + 1)) : title,
        );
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
      {selection && start >= 0 && (
        <div className="flex flex-wrap gap-2">
          <input
            className="min-h-11 w-full rounded-xl border border-input bg-card px-3"
            aria-label="Highlight note"
            placeholder="Optional note"
            maxLength={2000}
            value={note}
            onChange={(e) => annotate(e.target.value)}
          />
          <button
            className={secondary}
            disabled={disabled}
            onClick={() => {
              onHighlights([
                ...highlights.filter((h) => h.page !== selectedPage || h.start !== start),
                { page: selectedPage, start, end: start + selection.length, note: note.trim() },
              ]);
              select("");
              annotate("");
              window.getSelection()?.removeAllRanges();
            }}
          >
            Highlight
          </button>
          {selection.length <= 100 && (
            <button
              className={secondary}
              disabled={busy || disabled}
              onClick={() => void vocabulary()}
            >
              Add to vocabulary
            </button>
          )}
        </div>
      )}
      {status && (
        <p role="status" className="text-sm">
          {status}
        </p>
      )}
      {highlights
        .filter((h) => h.page === page)
        .map((h) => (
          <div key={h.start} className="flex items-center justify-between gap-2 text-sm">
            <p>{h.note || source.slice(h.start, h.end)}</p>
            <button
              className="min-h-11 shrink-0 underline"
              onClick={() => onHighlights(highlights.filter((row) => row !== h))}
            >
              Remove highlight
            </button>
          </div>
        ))}
      {saved?.text === text ? (
        <div className="flex flex-wrap items-center gap-3">
          <span role="status" className="text-sm">
            Saved in Notes
          </span>
          {!disabled && (
            <Link className={secondary} to="/studio/train" state={{ recallMemory: saved.id }}>
              Practise in Flow
            </Link>
          )}
        </div>
      ) : (
        <button className={secondary} disabled={disabled || busy} onClick={() => void save()}>
          {selection ? "Save selection to Notes" : "Save passage to Notes"}
        </button>
      )}
      <Study key={text} source={text} disabled={disabled} />
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
