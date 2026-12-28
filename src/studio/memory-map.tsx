import { useEffect, useMemo, useRef, useState } from "react";
import type { MemoryItem, NexusData, MemoryEdge } from "./nexus-store";
import { arrange } from "./graph-layout";
import { secondary } from "./layout";

type Link = { item: MemoryItem; reason: string; edge?: MemoryEdge };
type XY = { x: number; y: number };
const colors = ["#56daf4", "#ba92fc", "#ffad61", "#70e7bd", "#fa7da6", "#76adff"];
const title = (item: MemoryItem) => item.title || item.body.slice(0, 60) || "Untitled";
export function MemoryMap({
  data,
  selected,
  select,
  search,
  change,
  matches,
  links,
  open,
  dismiss,
  disabled,
}: {
  data: NexusData;
  selected: string | null;
  select: (id: string | null) => void;
  search: string;
  change: (s: string) => void;
  matches: MemoryItem[];
  links: Link[];
  open: () => void;
  dismiss: (a: string, b: string) => void;
  disabled: boolean;
}) {
  const graph = useMemo(() => arrange(data), [data]);
  const { nodes, neighbors, ordered } = graph;
  const svg = useRef<SVGSVGElement>(null);
  const [size, measure] = useState({ w: 320, h: 420 });
  const [view, move] = useState({ x: 0, y: 0, k: 1 });
  const [index, step] = useState(0);
  const [expanded, expand] = useState(false);
  const points = useRef(new Map<number, XY>());
  const dragged = useRef(false);
  const start = useRef<XY>({ x: 0, y: 0 });
  const active = nodes.find((n) => n.item.id === selected);
  const match = new Set(matches.map((i) => i.id));
  const filter = !!search.trim();
  const nearby = new Set(active ? neighbors[active.i].map((n) => n.i) : []);
  const current = links[index % links.length];
  useEffect(() => {
    const el = svg.current!;
    const observer = new ResizeObserver(() => measure({ w: el.clientWidth, h: el.clientHeight }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") expand(false);
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  const fit = useMemo(() => {
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity;
    for (const n of nodes) {
      left = Math.min(left, n.x);
      right = Math.max(right, n.x);
      top = Math.min(top, n.y);
      bottom = Math.max(bottom, n.y);
    }
    return nodes.length
      ? {
          x: (right + left) / 2,
          y: (top + bottom) / 2,
          k: Math.min(
            1.5,
            (size.w - 75) / Math.max(1, right - left),
            (size.h - 90) / Math.max(1, bottom - top),
          ),
        }
      : { x: 0, y: 0, k: 1 };
  }, [nodes, size]);
  const k = view.k * fit.k;
  function transform(q: XY) {
    return {
      x: (q.x - fit.x) * k + view.x + size.w / 2,
      y: (q.y - fit.y) * k + view.y + size.h / 2,
    };
  }
  function zoom(ratio: number, x = size.w / 2, y = size.h / 2, dx = 0, dy = 0) {
    move((v) => {
      const next = Math.max(0.45, Math.min(Math.max(8, 2 / fit.k), v.k * ratio));
      const r = next / v.k;
      return {
        x: v.x * r + (x - size.w / 2) * (1 - r) + dx,
        y: v.y * r + (y - size.h / 2) * (1 - r) + dy,
        k: next,
      };
    });
  }
  function pick(id: string | null, center = false) {
    select(id);
    change("");
    step(0);
    const n = nodes.find((p) => p.item.id === id);
    if (n && center) {
      const scale = Math.max(1, k);
      move({ k: scale / fit.k, x: (fit.x - n.x) * scale, y: (fit.y - n.y) * scale });
    }
  }
  function reset() {
    move({ x: 0, y: 0, k: 1 });
    pick(null);
  }
  const plotted = nodes.map(transform);
  const occupied: XY[] = [];
  const offsets = new Map<number, number>();
  const labels = new Map<number, string>();
  for (const n of active ? [active, ...ordered] : ordered) {
    if (
      labels.has(n.i) ||
      (filter && !match.has(n.item.id)) ||
      (active && active !== n && !nearby.has(n.i))
    )
      continue;
    const p = plotted[n.i];
    if (p.x < 0 || p.x > size.w || p.y < 0 || p.y > size.h - 24) continue;
    const x = Math.max(55, Math.min(p.x, size.w - 55));
    const offset = [22,-18,36,-32,50,-46].find(d => {
      const y = p.y + d;
      return y > 36 && y < size.h - 50 &&
        !occupied.some(o => Math.abs(o.x-x)<107 && Math.abs(o.y-y)<22) &&
        !plotted.some(o => Math.abs(o.x-x)<55 && Math.abs(o.y-y+4)<14);
    });
    if (!offset) continue;
    offsets.set(n.i, offset);
    const name = title(n.item);
    occupied.push({x,y:p.y+offset});
    labels.set(n.i, name.length > 17 ? name.slice(0, 15) + "…" : name);
  }
  const buttons =
    "min-h-10 min-w-10 rounded-full border border-white/25 bg-[#15294b] px-3 text-sm text-white";
  return (
    <section data-map={expanded?"expanded":"normal"}
      className={
        expanded ? "fixed inset-0 z-50 flex flex-col bg-background p-3 overflow-auto" : "space-y-3"
      }
    >
      <div className="flex items-center gap-2 py-1">
        <input
          aria-label="Search all memories"
          type="search"
          value={search}
          onChange={(e) => {
            change(e.target.value);
            select(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches.length) pick(matches[0].id, true);
          }}
          placeholder="Search all notes and links…"
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-border bg-card px-3"
        />
        <button className={secondary} onClick={() => expand(!expanded)}>
          {expanded ? "Close" : "Expand"}
        </button>
      </div>
      <div
        className={
          "relative isolate overflow-hidden rounded-2xl bg-[#0b1529] text-white " +
          (expanded ? "min-h-64 flex-1" : "h-[clamp(320px,52dvh,620px)]")
        }
      >
        <div className="pointer-events-none absolute left-4 top-3 text-xs text-[#aec6da]">
          {filter
            ? matches.length + " matches"
            : nodes.length + " memories · " + graph.links.length + " connections"}
        </div>
        <svg
          ref={svg}
          role="group"
          aria-label="Knowledge graph"
          className="h-full w-full touch-none select-none"
          onWheel={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - rect.left, e.clientY - rect.top);
          }}
          onPointerDown={(e) => {
            if (!points.current.size) {
              dragged.current = false;
              start.current = { x: e.clientX, y: e.clientY };
            }
            points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (points.current.size > 1) dragged.current = true;
            (e.target as Element).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const prev = points.current.get(e.pointerId);
            if (!prev) return;
            const x = e.clientX,
              y = e.clientY;
            if (!dragged.current && Math.hypot(x - start.current.x, y - start.current.y) < 5)
              return;
            dragged.current = true;
            const other = [...points.current.entries()].find(([id]) => id !== e.pointerId)?.[1];
            if (other) {
              const rect = e.currentTarget.getBoundingClientRect();
              zoom(
                Math.hypot(x - other.x, y - other.y) /
                  Math.max(1, Math.hypot(prev.x - other.x, prev.y - other.y)),
                (prev.x + other.x) / 2 - rect.left,
                (prev.y + other.y) / 2 - rect.top,
                (x - prev.x) / 2,
                (y - prev.y) / 2,
              );
            } else move((v) => ({ ...v, x: v.x + x - prev.x, y: v.y + y - prev.y }));
            points.current.set(e.pointerId, { x, y });
          }}
          onPointerUp={(e) => points.current.delete(e.pointerId)}
          onPointerCancel={(e) => points.current.delete(e.pointerId)}
          onClick={(e) => {
            if (e.target === e.currentTarget && !dragged.current) pick(null);
          }}
        >
          <g pointerEvents="none">
            {graph.links.map(({ a, b, manual }) => {
              const bright = active === a || active === b;
              return (
                <line
                  key={a.i + ":" + b.i}
                  x1={plotted[a.i].x}
                  y1={plotted[a.i].y}
                  x2={plotted[b.i].x}
                  y2={plotted[b.i].y}
                  stroke={bright ? "#fff" : colors[a.group % colors.length]}
                  opacity={bright ? 0.96 : active ? 0.09 : manual ? 0.72 : 0.36}
                  strokeWidth={bright ? 1.7 : manual ? 1.35 : 0.85}
                />
              );
            })}
          </g>
          {nodes.map((n) => {
            const p = plotted[n.i];
            if (p.x < -55 || p.x > size.w + 55 || p.y < -32 || p.y > size.h + 32) return null;
            const color = colors[n.group % colors.length];
            const r = active === n ? 10 : Math.min(9, (nodes.length > 35 ? 2 : 4.5) + Math.sqrt(n.degree));
            const name = title(n.item);
            return (
              <g
                key={n.item.id}
                role="button"
                tabIndex={0}
                aria-label={name}
                aria-pressed={n === active}
                transform={"translate(" + p.x + " " + p.y + ")"}
                className="cursor-pointer"
                opacity={
                  (filter && !match.has(n.item.id)) || (active && n !== active && !nearby.has(n.i))
                    ? 0.26
                    : 1
                }
                onClick={(e) => {
                  if (!dragged.current || !e.detail) pick(n.item.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    pick(n.item.id);
                  }
                }}
              >
                <title>{name}</title>
                <circle r={Math.max(14, r + 4)} fill="transparent" />
                <circle
                  r={r + 5}
                  fill={color}
                  fillOpacity=".13"
                  stroke={n === active ? "#fff" : "none"}
                />
                <circle r={r} fill={color} stroke="#fff" strokeOpacity=".6" />
                {labels.has(n.i) && (
                  <text
                    x={Math.max(55 - p.x, Math.min(0, size.w - 55 - p.x))}
                    y={offsets.get(n.i)}
                    fontSize={12}
                    fill="#e4f4ff"
                    stroke="#0b1529"
                    strokeWidth="3"
                    paintOrder="stroke"
                    textAnchor="middle"
                  >
                    {labels.get(n.i)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {active&&<div className="graph-note" aria-hidden="true"><b>{title(active.item).slice(0,38)}</b><span>{nearby.size} connected</span></div>}
        {(!nodes.length || (filter && !matches.length)) && (
          <p className="pointer-events-none absolute inset-x-3 top-1/2 text-center text-sm">
            {nodes.length ? "No matching memories." : "Save a memory to start your graph."}
          </p>
        )}
        <div className="absolute bottom-2 right-2 flex gap-1">
          <button aria-label="Zoom out" className={buttons} onClick={() => zoom(0.75)}>
            −
          </button>
          <button aria-label="Zoom in" className={buttons} onClick={() => zoom(1.35)}>
            +
          </button>
          <button className={buttons} onClick={reset}>
            Fit
          </button>
        </div>
      </div>
      {filter && matches.length > 0 && (
        <button className={secondary + " w-full"} onClick={() => pick(matches[0].id, true)}>
          Find {title(matches[0]).slice(0, 24)}
        </button>
      )}
      {active ? (
        <div className="space-y-2 py-2">
          <div className="flex items-center justify-between gap-3">
            <h3 className="min-w-0 truncate font-medium">{title(active.item)}</h3>
            <button className={secondary + " shrink-0"} onClick={open}>
              Open memory
            </button>
          </div>
          {current ? (
            <div className="flex items-center gap-2 border-t border-border pt-2">
              <button
                className="min-w-0 flex-1 text-left"
                onClick={() => pick(current.item.id, true)}
              >
                <span className="block truncate">{title(current.item)} →</span>
                <span className="text-xs text-muted">{current.reason}</span>
              </button>
              {!current.edge && (
                <button
                  className="min-h-11 text-sm underline"
                  disabled={disabled}
                  onClick={() => dismiss(active.item.id, current.item.id)}
                >
                  Dismiss
                </button>
              )}
              {links.length > 1 && (
                <button
                  aria-label="Next connection"
                  className={secondary}
                  onClick={() => step((i) => (i + 1) % links.length)}
                >
                  {(index % links.length) + 1}/{links.length} ›
                </button>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted">
              No connections yet. Open this memory to add a link.
            </p>
          )}
        </div>
      ) : (
        <p className="py-2 text-center text-xs text-muted">
          Tap a dot to explore · Drag to move · Pinch to zoom
        </p>
      )}
    </section>
  );
}
