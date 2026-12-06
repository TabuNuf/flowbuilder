// Link maths with no DOM: which exit a new link takes, where a link is drawn, and what a click on it hits.
import { endPoint } from './geometry.js';
import { linkText } from '/domain/flow/index.js';

const BEND = 36; // how far a link bends aside when another runs back the other way

// A condition's first link is its true exit, the second its false exit; anything else has none.
// With both taken it answers true, so the domain refuses with its own reason.
export function nextExit(node, links) {
  if (node.type !== 'condition') return undefined;
  const used = links.filter((l) => l.from === node.id).map((l) => l.exit);
  if (!used.includes(true)) return true;
  return used.includes(false) ? true : false;
}

// The words a link shows: its stored label, else "true" or "false" on a condition exit, else nothing (the domain's rule).
export const linkLabel = linkText;

// True when another link runs between the same two nodes the other way, so both bend apart.
export const isCurved = (link, links) => links.some((l) => l.from === link.to && l.to === link.from);

// The link as a quadratic curve from one outline to the other: {p0, c, p1}. An end with an anchor in `link` (fromAnchor, toAnchor)
// starts at that anchor point, and the bend aims between the two ends as attached.
export function linkCurve(from, to, curved, link = {}) {
  const a = Number.isInteger(link.fromAnchor) ? endPoint(from, link.fromAnchor) : from;
  const b = Number.isInteger(link.toAnchor) ? endPoint(to, link.toAnchor) : to;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const c = curved ? { x: mx - (dy / len) * BEND * 2, y: my + (dx / len) * BEND * 2 } : { x: mx, y: my };
  return { p0: endPoint(from, link.fromAnchor, c.x, c.y), c, p1: endPoint(to, link.toAnchor, c.x, c.y) };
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

// The path of a link with bend points, in world points: it leaves `from` toward the first bend and enters `to` from the last.
export function polyline(from, to, points, link = {}) {
  const first = points[0];
  const last = points[points.length - 1];
  return [endPoint(from, link.fromAnchor, first.x, first.y), ...points, endPoint(to, link.toAnchor, last.x, last.y)];
}

// Where a link starts and ends on the two outlines, bent or not.
export function linkEnds(from, to, link, links) {
  if (link.points?.length) {
    const path = polyline(from, to, link.points, link);
    return { start: path[0], end: path[path.length - 1] };
  }
  const { p0, p1 } = linkCurve(from, to, isCurved(link, links), link);
  return { start: p0, end: p1 };
}

function segments(path, x, y) {
  return path.slice(1).map((b, i) => distanceToSegment(x, y, path[i], b));
}

export const distanceToPolyline = (path, x, y) => Math.min(...segments(path, x, y));

// The place in a link's bend list for a new point at (x, y): the one before the nearest segment's far end.
export function insertIndex(path, x, y) {
  const d = segments(path, x, y);
  return d.indexOf(Math.min(...d));
}

// The middle of a bent link, where its label sits.
export function polylineMid(path) {
  const i = Math.floor((path.length - 1) / 2);
  return { x: (path[i].x + path[i + 1].x) / 2, y: (path[i].y + path[i + 1].y) / 2 };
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
    const d = link.points?.length ? distanceToPolyline(polyline(from, to, link.points, link), x, y) : distanceToCurve(linkCurve(from, to, isCurved(link, links), link), x, y);
    if (d <= best) { best = d; found = link; }
  }
  return found;
}

// The middle of a link as drawn, bent or curved: where its label sits and its label box opens.
export function linkMid(from, to, link, links) {
  if (link.points?.length) return polylineMid(polyline(from, to, link.points, link));
  return curvePoint(linkCurve(from, to, isCurved(link, links), link), 0.5);
}
