import { related, type NexusData } from "./nexus-store";
import { conceptLinks, graphKeys } from "./nexus-search";

export function arrange(data: NexusData) {
  const nodes = data.items.map((item, i) => ({ item, i, x: 0, y: 0, group: i, degree: 0 }));
  const ids = new Map(nodes.map((n) => [n.item.id, n]));
  type Point = (typeof nodes)[number];
  const links: { a: Point; b: Point; manual: boolean }[] = [];
  const taken = new Set<string>();
  const bucket = new Map<string, Point[]>();
  const key = (a: Point, b: Point) => Math.min(a.i, b.i) + ":" + Math.max(a.i, b.i);
  function link(a: Point, b: Point, manual: boolean, hidden = false) {
    if (a === b || taken.has(key(a, b))) return;
    taken.add(key(a, b));
    if (!hidden) {
      links.push({ a, b, manual });
      a.degree++;
      b.degree++;
    }
  }
  for (const e of [...data.edges].sort((a, b) => Number(b.manual) - Number(a.manual))) {
    const a = ids.get(e.a),
      b = ids.get(e.b);
    if (a && b) link(a, b, true, !!e.dismissed);
  }
  // Inverted index keeps common topics from producing an all-pairs graph.
  for (const node of nodes) {
    const pool = new Set<Point>();
    for (const k of graphKeys(node.item)) {
      const list = bucket.get(k) || [];
      for (const p of list) if (!taken.has(key(p, node))) pool.add(p);
      list.push(node);
      if (list.length > 32) list.shift();
      bucket.set(k, list);
    }
    const candidates = [...pool].slice(-64).map((n) => n.item);
    for (const { item } of [
      ...related(node.item, candidates, 8),
      ...conceptLinks(node.item, candidates),
    ])
      link(node, ids.get(item.id)!, false);
  }
  const neighbors = nodes.map(() => [] as Point[]);
  for (const { a, b } of links) {
    neighbors[a.i].push(b);
    neighbors[b.i].push(a);
  }
  const ordered = [...nodes].sort((a, b) => b.degree - a.degree);
  const assigned = new Set<number>();
  let groups = 0;
  for (const n of ordered) {
    if (assigned.has(n.i)) continue;
    const group = groups++;
    for (const p of [n, ...neighbors[n.i]])
      if (!assigned.has(p.i)) {
        assigned.add(p.i);
        p.group = group;
      }
  }
  const golden = 2.399963;
  const gap = nodes.length < 10 ? 87 : nodes.length < 40 ? 56 : 36;
  for (const p of nodes) {
    const r = gap * Math.sqrt(p.group) * 1.55,
      phi = golden * p.group;
    p.x = r * Math.cos(phi) + gap * 0.78 * Math.cos(p.i * golden);
    p.y = r * Math.sin(phi) + gap * 0.78 * Math.sin(p.i * golden);
  }
  for (let tick = 0; tick < (nodes.length > 750 ? 25 : 72); tick++) {
    const grid = new Map<string, Point[]>();
    for (const p of nodes) {
      const x = Math.floor(p.x / (gap * 2)),
        y = Math.floor(p.y / (gap * 2));
      for (let i = x - 1; i <= x + 1; i++)
        for (let j = y - 1; j <= y + 1; j++) {
          for (const q of grid.get(i + "," + j) || []) {
            const dx = p.x - q.x,
              dy = p.y - q.y,
              d = Math.hypot(dx, dy) || 0.01;
            const f = (Math.max(0, gap * 1.7 - d) * 0.16) / d;
            p.x += dx * f;
            p.y += dy * f;
            q.x -= dx * f;
            q.y -= dy * f;
          }
        }
      const cell = x + "," + y;
      if (!grid.has(cell)) grid.set(cell, []);
      grid.get(cell)!.push(p);
      p.x *= 0.99;
      p.y *= 0.99;
    }
    for (const { a, b } of links) {
      const dx = a.x - b.x,
        dy = a.y - b.y,
        d = Math.hypot(dx, dy) || 1;
      const f = ((d - gap) * 0.09) / d;
      a.x -= dx * f;
      a.y -= dy * f;
      b.x += dx * f;
      b.y += dy * f;
    }
  }
  return { nodes, links, neighbors, ordered };
}
