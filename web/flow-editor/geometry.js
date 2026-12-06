// Node shapes and hit testing in world coordinates, with no DOM. A node's x and y are its centre.
import { MIN_SCREEN, MIN_ACTION, MIN_CONDITION, MIN_NOTE } from '/domain/flow/index.js';

const HALF = {
  screen: { hw: 80, hh: 32 },
  action: { hw: 40, hh: 40 },
  condition: { hw: 85, hh: 55 },
  note: { hw: 80, hh: 48 },
};

export const HANDLE_RADIUS = 7;
export const DOT_SPACING = 20; // the dot grid, and what dragged nodes and areas snap to


// A node with its own size uses it; an older file's node has the fixed shape of its type.
export function halfExtents(node) {
  if (node.w && node.h) return { hw: node.w / 2, hh: node.h / 2 };
  return HALF[node.type];
}

// The node's top-left corner, which a drag snaps to the grid.
export const topLeft = (node) => { const { hw, hh } = halfExtents(node); return { x: node.x - hw, y: node.y - hh }; };

// The shift a drag of (dx, dy) gives a thing whose top-left is `origin`: its corner lands on the grid, unless `free` (Alt held).
export function snapDelta(origin, dx, dy, free = false) {
  if (free) return { dx: Math.round(dx), dy: Math.round(dy) };
  const snap = (v) => Math.round(v / DOT_SPACING) * DOT_SPACING;
  return { dx: snap(origin.x + dx) - origin.x, dy: snap(origin.y + dy) - origin.y };
}

// The corner handle that resizes a node, at the bottom-right of its box.
export function resizePoint(node) {
  const { hw, hh } = halfExtents(node);
  return { x: node.x + hw, y: node.y + hh };
}

// True when the point is on the node's resize handle.
export function hitResize(node, x, y, k) {
  if (!node) return false;
  const p = resizePoint(node);
  return Math.hypot(x - p.x, y - p.y) <= (HANDLE_RADIUS + 4) / k;
}

// The size and centre a corner drag gives: the top-left corner stays, the opposite corner follows the pointer; never below the minimum.
export function dragSize(node, x, y) {
  const { hw, hh } = halfExtents(node);
  const left = node.x - hw;
  const top = node.y - hh;
  let w, h;
  if (node.type === 'action') {
    w = h = Math.max(MIN_ACTION, Math.round(Math.max(x - left, y - top)));
  } else {
    const min = node.type === 'condition' ? MIN_CONDITION : node.type === 'note' ? MIN_NOTE : MIN_SCREEN;
    w = Math.max(min.w, Math.round(x - left));
    h = Math.max(min.h, Math.round(y - top));
  }
  return { w, h, x: Math.round(left + w / 2), y: Math.round(top + h / 2) };
}

export function contains(node, x, y) {
  const dx = x - node.x;
  const dy = y - node.y;
  const { hw, hh } = halfExtents(node);
  if (node.type === 'action') return dx * dx + dy * dy <= hw * hw;
  if (node.type === 'condition') return Math.abs(dx) / hw + Math.abs(dy) / hh <= 1;
  return Math.abs(dx) <= hw && Math.abs(dy) <= hh;
}

// The topmost node (later in the list is drawn on top) under the point, or null.
export function hitNode(nodes, x, y) {
  for (let i = nodes.length - 1; i >= 0; i--) if (contains(nodes[i], x, y)) return nodes[i];
  return null;
}

// Where a link leaves a node: the middle of its right edge.
export function handlePoint(node) {
  return { x: node.x + halfExtents(node).hw, y: node.y };
}

// The node whose edge handle is under the point. `k` is the zoom, so the target stays about 11 screen pixels wide.
export function hitHandle(nodes, x, y, k) {
  const reach = (HANDLE_RADIUS + 4) / k;
  for (let i = nodes.length - 1; i >= 0; i--) {
    const h = handlePoint(nodes[i]);
    if (Math.hypot(x - h.x, y - h.y) <= reach) return nodes[i];
  }
  return null;
}

// The point on a node's outline in the direction of (tx, ty): where an arrow meets the node.
export function edgePoint(node, tx, ty) {
  const dx = tx - node.x;
  const dy = ty - node.y;
  if (dx === 0 && dy === 0) return { x: node.x, y: node.y };
  const { hw, hh } = halfExtents(node);
  let t;
  if (node.type === 'action') t = hw / Math.hypot(dx, dy);
  else if (node.type === 'condition') t = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh);
  else t = Math.min(dx === 0 ? Infinity : hw / Math.abs(dx), dy === 0 ? Infinity : hh / Math.abs(dy));
  return { x: node.x + dx * t, y: node.y + dy * t };
}

// The eight anchor points of a node, index 0 the top-left then clockwise (top, top-right, right, bottom-right, bottom, bottom-left,
// left). A screen or note has its corners and side midpoints; an action every 45 degrees round the circle; a condition its four tips
// at 1, 3, 5 and 7 and the midpoints of its four edges at 0, 2, 4 and 6.
const DIRS = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];

export function anchorPoints(node) {
  const { hw, hh } = halfExtents(node);
  return DIRS.map(([dx, dy]) => {
    const diagonal = dx !== 0 && dy !== 0;
    if (node.type === 'action') return { x: node.x + (dx * hw) / (diagonal ? Math.SQRT2 : 1), y: node.y + (dy * hh) / (diagonal ? Math.SQRT2 : 1) };
    if (node.type === 'condition' && diagonal) return { x: node.x + (dx * hw) / 2, y: node.y + (dy * hh) / 2 };
    return { x: node.x + dx * hw, y: node.y + dy * hh };
  });
}

// The anchor within `reach` screen px of the world point (x, y) at zoom `k`, the nearest one, or null.
export function nearestAnchor(node, x, y, k, reach = 16) {
  let best = null;
  let bestD = reach / k;
  anchorPoints(node).forEach((p, i) => {
    const d = Math.hypot(x - p.x, y - p.y);
    if (d <= bestD) { best = i; bestD = d; }
  });
  return best;
}

// Where a link end meets a node: its anchor when it has one, else the outline point towards (tx, ty).
export const endPoint = (node, anchor, tx, ty) => (Number.isInteger(anchor) ? anchorPoints(node)[anchor] : edgePoint(node, tx, ty));

export function fitLabel(text, max) {
  const s = String(text);
  return s.length <= max ? s : s.slice(0, Math.max(1, max - 1)) + '…';
}

// A position near (x, y) where a new node of half sizes `size` overlaps no node, boxes kept `gap` apart: steps down and right until free.
export function freeSpot(nodes, x, y, size = { hw: 0, hh: 0 }, step = 32, gap = 16) {
  const taken = (at) => nodes.some((n) => {
    const { hw, hh } = halfExtents(n) ?? { hw: 0, hh: 0 };
    return Math.abs(n.x - at.x) < hw + size.hw + gap && Math.abs(n.y - at.y) < hh + size.hh + gap;
  });
  let at = { x, y };
  for (let i = 0; i < 200 && taken(at); i++) at = { x: at.x + step, y: at.y + step };
  return at;
}
