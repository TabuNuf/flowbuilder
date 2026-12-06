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

export function fitLabel(text, max) {
  const s = String(text);
  return s.length <= max ? s : s.slice(0, Math.max(1, max - 1)) + '…';
}

// A position near (x, y) where no node sits on top of another: steps down and right until it is free.
export function freeSpot(nodes, x, y, step = 32) {
  let at = { x, y };
  for (let i = 0; i < 50 && nodes.some((n) => Math.abs(n.x - at.x) < step && Math.abs(n.y - at.y) < step); i++) {
    at = { x: at.x + step, y: at.y + step };
  }
  return at;
}
