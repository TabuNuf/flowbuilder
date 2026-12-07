// The split handle with no DOM: the shared edge of two relative % siblings along their container's main axis. A hit finds
// the pair; a drag moves the edge (one grows as the other shrinks, the sum stays) and makes one command on release.
import { resolveStyle, isShare } from '/domain/screens/index.js';
import { pathTo, parentContent } from './hits.js';
import { previewTrees } from './drag.js';

const REACH = 6; // page pixels either side of the edge that still grab it
const MIN_PCT = 5;

const pct = (e, key) => (typeof e.style?.[key] === 'string' && e.style[key].endsWith('%') ? parseFloat(e.style[key]) : null);

// The pair of relative % siblings of `node` under the point, or null. Main axis: x in a row, y in a column.
function pairAt(node, boxes, p, reach) {
  const { flexDirection } = resolveStyle(node.style);
  const row = flexDirection.startsWith('row');
  const [main, cross, size, csize, key] = row ? ['x', 'y', 'w', 'h', 'width'] : ['y', 'x', 'h', 'w', 'height'];
  const flow = (node.children ?? []).filter((c) => c.style?.position !== 'absolute');
  for (let i = 0; i + 1 < flow.length; i++) {
    const [a, b] = [flow[i], flow[i + 1]];
    const [ba, bb] = [boxes[a.id], boxes[b.id]];
    if (!isShare(a) || !isShare(b) || !ba || !bb || pct(a, key) === null || pct(b, key) === null) continue;
    const [lo, hi] = ba[main] + ba[size] <= bb[main] + 1e-6 ? [ba[main] + ba[size], bb[main]] : [bb[main] + bb[size], ba[main]];
    const [c0, c1] = [Math.max(ba[cross], bb[cross]), Math.min(ba[cross] + ba[csize], bb[cross] + bb[csize])];
    if (c1 <= c0 || p[main] < lo - reach || p[main] > hi + reach || p[cross] < c0 || p[cross] > c1) continue;
    const at = (lo + hi) / 2;
    return { row, key, reverse: flexDirection.endsWith('reverse'), a, b, edge: row ? { x: at, y: (c0 + c1) / 2 } : { x: (c0 + c1) / 2, y: at } };
  }
  return null;
}

// The split under a canvas point (`scale`: page pixels per canvas unit), the innermost container first; null for none.
export function hitSplit(root, boxes, p, scale) {
  const reach = REACH / scale;
  const walk = (node) => {
    for (const child of node.children ?? []) {
      const hit = walk(child);
      if (hit) return hit;
    }
    return pairAt(node, boxes, p, reach);
  };
  return walk(root);
}

// A drag of a split: the two shares move by the pointer's travel over the container's content size, whole percents.
export function splitGesture(root, boxes, split) {
  const { a, b, key, row, reverse, edge } = split;
  const whole = parentContent(root, boxes, a.id)?.[row ? 'w' : 'h'] ?? 0;
  const [from, total] = [pct(a, key), pct(a, key) + pct(b, key)];
  const lo = Math.min(MIN_PCT, total / 2);
  let now = from;
  return {
    kind: 'split',
    update(p, dx, dy) {
      const travel = (row ? dx : dy) * (reverse ? -1 : 1);
      now = whole > 0 ? Math.min(Math.max(Math.round(from + (travel / whole) * 100), lo), total - lo) : from;
    },
    style: () => null,
    tree: (tree) => previewTrees(tree, { [a.id]: { [key]: `${now}%` }, [b.id]: { [key]: `${Math.round((total - now) * 100) / 100}%` } }),
    insertion: () => null,
    label: () => ({ ...edge, text: `${now}% | ${Math.round((total - now) * 100) / 100}%` }),
    command() {
      if (now === from) return null;
      return ['resizeSplit', [{ id: a.id, style: { [key]: `${now}%` } }, { id: b.id, style: { [key]: `${Math.round((total - now) * 100) / 100}%` } }]];
    },
  };
}

export const splitCursor = (split) => (split ? (split.row ? 'col-resize' : 'row-resize') : null);
