// Pure walks over a screen's element tree (plain data), shared by ScreenSet and the modules that read its copies.

export const ROOT_ID = 'root';

// Every element under `node`, depth first in drawing order (a parent before its children); the node itself is not included.
export function flatten(node) {
  const out = [];
  for (const child of node.children ?? []) out.push(child, ...flatten(child));
  return out;
}

// The element with `id` under `node` (or `node` itself), with its parent; null when it is not there.
export function locate(node, id, parent = null) {
  if (node.id === id) return { element: node, parent };
  for (const child of node.children ?? []) {
    const found = locate(child, id, node);
    if (found) return found;
  }
  return null;
}

export const findElement = (node, id) => locate(node, id)?.element ?? null;

// True when a tree is shaped as a screen root: id 'root', and every node an object with an id, a type, a style and children.
export function isScreenTree(root) {
  const ok = (n) => !!n && typeof n === 'object' && typeof n.id === 'string' && typeof n.type === 'string'
    && (n.style === undefined || (typeof n.style === 'object' && n.style !== null && !Array.isArray(n.style)))
    && (n.children === undefined || (Array.isArray(n.children) && n.children.every(ok)));
  return ok(root) && root.id === ROOT_ID;
}

// Fills in a missing style or children on every node, keeps a unit only when it is '%' (px is no unit), so later code never checks for them.
// A `group` (saved before it was renamed) becomes a visual element.
export function normalise(node) {
  if (node.type === 'group') node.type = 'visualElement';
  node.style ??= {};
  node.children ??= [];
  if (node.unit !== '%') delete node.unit;
  node.children.forEach(normalise);
  return node;
}

// Drops offsets stored on a relative element: they only mean something on an absolute one.
export function dropRelativeOffsets(node) {
  if (node.style.position !== 'absolute') for (const k of ['left', 'top', 'right', 'bottom']) delete node.style[k];
  node.children.forEach(dropRelativeOffsets);
  return node;
}

// Puts `element` among `children` at `index`; undefined means last. Refuses an index outside 0..length.
export function insertAt(children, element, index) {
  const at = index === undefined ? children.length : index;
  if (!Number.isInteger(at) || at < 0 || at > children.length) return { ok: false, reason: `An index is a whole number from 0 to ${children.length}` };
  children.splice(at, 0, element);
  return { ok: true };
}
