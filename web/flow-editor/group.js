// Group selection maths with no DOM: which nodes and areas a box touches, and where a moved selection lands.
import { halfExtents } from './geometry.js';
import { TITLE_H, holds } from './area-geometry.js';

// The rectangle between two world points.
export function boxRect(a, b) {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

const overlaps = (r, x, y, w, h) => x <= r.x + r.w && x + w >= r.x && y <= r.y + r.h && y + h >= r.y;

// Every node whose box the rectangle touches, and every area whose title bar it touches (the body is empty canvas).
export function touched(nodes, areas, rect) {
  const items = [];
  for (const a of areas) if (overlaps(rect, a.x, a.y, a.w, TITLE_H)) items.push({ kind: 'area', id: a.id });
  for (const n of nodes) {
    const { hw, hh } = halfExtents(n);
    if (overlaps(rect, n.x - hw, n.y - hh, hw * 2, hh * 2)) items.push({ kind: 'node', id: n.id });
  }
  return items;
}

// Moving a selection by (dx, dy): the selected nodes and the nodes inside selected areas move to `moves`, the areas by `areaMoves`.
// `links` (optional) adds `linkMoves`: the bends of every link between two moved nodes, shifted the same way.
export function groupMove(nodes, areas, items, dx, dy, links = []) {
  const areaIds = new Set(items.filter((i) => i.kind === 'area').map((i) => i.id));
  const nodeIds = new Set(items.filter((i) => i.kind === 'node').map((i) => i.id));
  const chosen = areas.filter((a) => areaIds.has(a.id));
  const moving = nodes.filter((n) => nodeIds.has(n.id) || chosen.some((a) => holds(a, n)));
  const ids = new Set(moving.map((n) => n.id));
  return {
    moves: moving.map((n) => ({ id: n.id, x: n.x + dx, y: n.y + dy })),
    areaMoves: chosen.map((a) => ({ id: a.id, dx, dy })),
    linkMoves: links.filter((l) => l.points?.length && ids.has(l.from) && ids.has(l.to)).map((l) => ({ id: l.id, points: l.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) })),
  };
}
