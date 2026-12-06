// Hit tests on a laid-out screen tree with no DOM: the page measures each element's box (id -> {x, y, w, h}, canvas units)
// and these walks pick what a press selects. The tree is the screen's plain data, the root included.
import { contains } from './geometry.js';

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
