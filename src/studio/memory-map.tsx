import { useState } from "react";
import { secondary } from "./layout";
type Node = { id: string; title: string };
export function MemoryMap({
  center,
  links,
  focus,
}: {
  center: Node;
  links: { item: Node; reason: string }[];
  focus: (id: string) => void;
}) {
  const [page, setPage] = useState(0);
  if (!links.length) return null;
  const pages = Math.ceil(links.length / 6);
  const current = Math.min(page, pages - 1);
  const batch = links.slice(current * 6, current * 6 + 6);
  const points = batch.map(({ item, reason }, i) => {
    const angle = (2 * Math.PI * i) / batch.length - Math.PI / 2;
    return { item, reason, x: 50 + 32 * Math.cos(angle), y: 50 + 39 * Math.sin(angle) };
  });
  return (
    <details className="border-y border-border py-2">
      <summary className="text-sm font-medium">Connection map · {links.length}</summary>
      <div className="relative my-3 aspect-square w-full max-w-md mx-auto">
        <svg
          className="absolute inset-0 size-full text-muted"
          viewBox="0 0 100 100"
          aria-hidden="true"
        >
          {points.map((p) => (
            <line
              key={p.item.id}
              x1={50}
              y1={50}
              x2={p.x}
              y2={p.y}
              stroke="currentColor"
              strokeWidth=".45"
              strokeDasharray={p.reason === "Connected by you" ? undefined : "1.5 1"}
            />
          ))}
        </svg>
        <span className="absolute left-1/2 top-1/2 w-[32%] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-primary p-2 text-center text-xs text-white">
          <span className="line-clamp-2">{center.title}</span>
        </span>
        {points.map(({ x, y, item, reason }) => (
          <button
            key={item.id}
            className="absolute min-h-11 w-[31%] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-input bg-card px-1 text-xs"
            style={{ left: x + "%", top: y + "%" }}
            onClick={() => focus(item.id)}
            aria-label={"Explore " + item.title}
            title={reason}
          >
            <span className="line-clamp-2">{item.title}</span>
          </button>
        ))}
      </div>
      {pages > 1 && (
        <div className="flex items-center justify-between">
          <button className={secondary} disabled={!current} onClick={() => setPage(current - 1)}>
            Previous
          </button>
          {current + 1} / {pages}
          <button
            className={secondary}
            disabled={current === pages - 1}
            onClick={() => setPage(current + 1)}
          >
            Next
          </button>
        </div>
      )}
      <p className="text-xs text-muted">Tap a memory to explore. Dotted lines are suggestions.</p>
    </details>
  );
}
