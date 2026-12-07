// Hit tests on a laid-out screen tree with no DOM: the page measures each element's box (id -> {x, y, w, h}, canvas units)
// and these walks pick what a press selects and where a drop lands. The tree is the screen's plain data, the root included.
import { resolveStyle } from '/domain/screens/index.js';
import { contains } from './geometry.js';

// Near an element's edge along its parent's direction a drop goes beside it rather than into it: the outer quarter,
// at most EDGE_PX canvas units, so a big container still takes drops near its first and last child.
const EDGE = 0.25;
const EDGE_PX = 16;

const isAbsolute = (e) => e.style?.position === 'absolute';

// The nodes from the root down to `id`, both included; null when `id` is not in the tree.
export function pathTo(node, id) {
  if (node.id === id) return [node];
  for (const child of node.children ?? []) {
    const path = pathTo(child, id);
    if (path) return [node, ...path];
  }
  return null;
}

// Children in the order a press meets them: absolute ones paint over the flow, and later siblings over earlier ones.
export function hitOrder(children = []) {
  const reversed = [...children].reverse();
  return [...reversed.filter(isAbsolute), ...reversed.filter((c) => !isAbsolute(c))];
}

// The topmost child of `node` whose box holds the point; null when none does.
export function childAt(node, boxes, p) {
  return hitOrder(node.children).find((c) => boxes[c.id] && contains(boxes[c.id], p.x, p.y)) ?? null;
}

// What a press selects: the topmost child under the pointer at the selection's level (its parent's children, or the
// root's with nothing selected); when none is there, the level above, and so on to the root. null on empty canvas.
export function pickAt(root, boxes, p, selectedId = null) {
  const path = (selectedId && pathTo(root, selectedId)) || [root, null];
  const levels = path.slice(0, -1).reverse();
  for (const level of levels) {
    const hit = childAt(level, boxes, p);
    if (hit) return hit.id;
  }
  return null;
}

// A double press: one level in, to the child of `id` under the pointer; null when there is none.
export function stepIn(root, boxes, p, id) {
  const path = pathTo(root, id);
  return path ? childAt(path.at(-1), boxes, p)?.id ?? null : null;
}

// The deepest element whose box holds the point, the root included; `skipId` and everything inside it are never hit.
export function deepestAt(node, boxes, p, skipId = null) {
  if (node.id === skipId || !boxes[node.id] || !contains(boxes[node.id], p.x, p.y)) return null;
  for (const child of hitOrder(node.children)) {
    const hit = deepestAt(child, boxes, p, skipId);
    if (hit) return hit;
  }
  return node;
}

// The flow's axes for a container's direction: main is where children follow each other.
function axesOf(style) {
  const { flexDirection, flexWrap } = resolveStyle(style);
  const row = flexDirection.startsWith('row');
  return { row, reverse: flexDirection.endsWith('reverse'), wrap: flexWrap !== 'nowrap', main: row ? 'x' : 'y', cross: row ? 'y' : 'x', size: row ? 'w' : 'h', csize: row ? 'h' : 'w' };
}

// Where a dragged element (or a palette piece, with no draggedId) would land for a pointer: the deepest element under it,
// unless the pointer is near the edge of an element on the way down (outermost first), which drops beside that one; the index among the
// container's children once the dragged one is out of them (placeElement's index); and the insertion line {x, y, w, h}
// (w or h is 0) in canvas units. null when the pointer is off the canvas.
export function dropTarget(root, boxes, p, draggedId = null) {
  const deepest = deepestAt(root, boxes, p, draggedId);
  if (!deepest) return null;
  const path = pathTo(root, deepest.id);
  const edge = path.findIndex((e, i) => i > 0 && !isAbsolute(e) && nearEdge(boxes[e.id], path[i - 1].style, p));
  const target = edge > 0 ? path[edge - 1] : deepest;
  return { parentId: target.id, ...insertion(target, boxes, p, draggedId) };
}

function nearEdge(b, parentStyle, p) {
  const { main, size } = axesOf(parentStyle);
  const band = Math.min(b[size] * EDGE, EDGE_PX);
  return p[main] - b[main] < band || b[main] + b[size] - p[main] < band;
}

// The index and line inside one container; the children in flow are compared with the pointer along its direction.
function insertion(target, boxes, p, draggedId) {
  const { reverse, wrap, main, cross, size, csize, row } = axesOf(target.style);
  const siblings = (target.children ?? []).filter((c) => c.id !== draggedId);
  const flow = siblings.filter((c) => !isAbsolute(c) && boxes[c.id]);
  const before = (b) => {
    const mid = b[main] + b[size] / 2;
    const past = reverse ? p[main] < mid : p[main] > mid;
    if (!wrap) return past;
    if (p[cross] > b[cross] + b[csize]) return true; // on a later wrapped line
    if (p[cross] < b[cross]) return false;
    return past;
  };
  let k = 0;
  while (k < flow.length && before(boxes[flow[k].id])) k++;
  const index = k < flow.length ? siblings.indexOf(flow[k]) : siblings.length;
  const tb = boxes[target.id];
  const ref = boxes[flow[Math.min(k, flow.length - 1)]?.id];
  let at;
  if (!ref) at = reverse ? tb[main] + tb[size] : tb[main];
  else if (k < flow.length) at = reverse ? ref[main] + ref[size] : ref[main];
  else at = reverse ? ref[main] : ref[main] + ref[size];
  const span = wrap && ref ? ref : tb;
  const [c0, clen] = [span[cross], span[csize]];
  const line = row ? { x: at, y: c0, w: 0, h: clen } : { x: c0, y: at, w: clen, h: 0 };
  return { index, line };
}

// The content box of an element's parent (its box minus the parent's px padding) as {w, h} in canvas units; null for the
// root or when the parent was not measured.
export function parentContent(root, boxes, id) {
  const path = pathTo(root, id);
  const parent = path && path.length > 1 ? path.at(-2) : null;
  const b = parent ? boxes[parent.id] : null;
  if (!b) return null;
  const pad = (k) => (typeof parent.style?.[k] === 'number' ? parent.style[k] : 0);
  return { w: b.w - pad('paddingLeft') - pad('paddingRight'), h: b.h - pad('paddingTop') - pad('paddingBottom') };
}
