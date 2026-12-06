// Link maths with no DOM: which exit a new link takes, where a link is drawn, and what a click on it hits.
import { edgePoint } from './geometry.js';

const BEND = 36; // how far a link bends aside when another runs back the other way

// A condition's first link is its true exit, the second its false exit; anything else has none.
// With both taken it answers true, so the domain refuses with its own reason.
export function nextExit(node, links) {
  if (node.type !== 'condition') return undefined;
  const used = links.filter((l) => l.from === node.id).map((l) => l.exit);
  if (!used.includes(true)) return true;
  return used.includes(false) ? true : false;
}

export const linkLabel = (link) => (link.exit === true ? 'true' : link.exit === false ? 'false' : '');

// True when another link runs between the same two nodes the other way, so both bend apart.
export const isCurved = (link, links) => links.some((l) => l.from === link.to && l.to === link.from);

// The link as a quadratic curve from one outline to the other: {p0, c, p1}.
export function linkCurve(from, to, curved) {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const c = curved ? { x: mx - (dy / len) * BEND * 2, y: my + (dx / len) * BEND * 2 } : { x: mx, y: my };
  return { p0: edgePoint(from, c.x, c.y), c, p1: edgePoint(to, c.x, c.y) };
}

export function curvePoint({ p0, c, p1 }, t) {
  const a = (1 - t) * (1 - t);
  const b = 2 * (1 - t) * t;
  const d = t * t;
  return { x: a * p0.x + b * c.x + d * p1.x, y: a * p0.y + b * c.y + d * p1.y };
}

function distanceToSegment(x, y, a, b) {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len2 = vx * vx + vy * vy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / len2));
  return Math.hypot(x - (a.x + t * vx), y - (a.y + t * vy));
}

export function distanceToCurve(curve, x, y, steps = 16) {
  let best = Infinity;
  let last = curvePoint(curve, 0);
  for (let i = 1; i <= steps; i++) {
    const next = curvePoint(curve, i / steps);
    best = Math.min(best, distanceToSegment(x, y, last, next));
    last = next;
  }
  return best;
}

// The link nearest the point if it is within about 8 screen pixels (`k` is the zoom), or null.
export function hitLink(nodes, links, x, y, k) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let found = null;
  let best = 8 / k;
  for (const link of links) {
    const from = byId.get(link.from);
    const to = byId.get(link.to);
    if (!from || !to) continue;
    const d = distanceToCurve(linkCurve(from, to, isCurved(link, links)), x, y);
    if (d <= best) { best = d; found = link; }
  }
  return found;
}
