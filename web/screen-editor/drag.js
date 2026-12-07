// The canvas gestures on a selected element, with no DOM: what a drag shows while it runs and the one Editor command it
// makes on release. A gesture reads the tree and the measured boxes it was started with; commands are [method, ...args]
// after the screen id. Relative elements move in the flow (placeElement), absolute ones by left and top (moveElements).
import { snap, resizeBox, nudgeStep } from './geometry.js';
import { pathTo, dropTarget, parentContent } from './hits.js';

const isAbsolute = (e) => e.style?.position === 'absolute';

// An absolute element's left and top in px from its parent: the stored numbers, else what the boxes show.
export function offsetOf(root, boxes, id) {
  const path = pathTo(root, id);
  const e = path.at(-1);
  const b = boxes[id] ?? { x: 0, y: 0 };
  const pb = boxes[path.at(-2)?.id] ?? { x: 0, y: 0 };
  const left = typeof e.style?.left === 'number' ? e.style.left : Math.round(b.x - pb.x);
  const top = typeof e.style?.top === 'number' ? e.style.top : Math.round(b.y - pb.y);
  return { left, top };
}

// A press on the selection starts a move; a press on one of its corners starts a resize. null when `id` is not there.
export function startGesture(root, boxes, id, handle = null) {
  const path = id ? pathTo(root, id) : null;
  if (!path || path.length < 2) return null;
  const element = path.at(-1);
  const parent = path.at(-2);
  const absolute = isAbsolute(element);
  const offset = absolute ? offsetOf(root, boxes, id) : null;
  if (handle) return resizeGesture(element, boxes[id] ?? { w: 0, h: 0 }, handle, offset, element.unit === '%' ? parentContent(root, boxes, id) : null);
  return absolute ? offsetGesture(element, offset) : placeGesture(root, boxes, element, parent);
}

// A relative element: the drop place follows the pointer, shown by the insertion line; release is one placeElement.
function placeGesture(root, boxes, element, parent) {
  const from = { parentId: parent.id, index: parent.children.indexOf(element) };
  let target = null;
  return {
    kind: 'place',
    update(p) { target = dropTarget(root, boxes, p, element.id); },
    style: () => null,
    insertion: () => target?.line ?? null,
    command() {
      if (!target || (target.parentId === from.parentId && target.index === from.index)) return null;
      return ['placeElement', element.id, target.parentId, target.index];
    },
  };
}

// An absolute element: left and top on the grid, never a new parent; release is one move.
function offsetGesture(element, origin) {
  let to = { ...origin };
  return {
    kind: 'offset',
    update(p, dx, dy) { to = { left: snap(origin.left + dx), top: snap(origin.top + dy) }; },
    style: () => ({ left: to.left, top: to.top }),
    insertion: () => null,
    command() {
      if (to.left === origin.left && to.top === origin.top) return null;
      return ['moveElements', [{ id: element.id, x: to.left, y: to.top }]];
    },
  };
}

// A corner: width and height on the grid (in px; for an element in %, as a % of `content`, the parent's content box, to
// two decimals); an absolute element dragged by a west or north corner keeps its far edge.
function resizeGesture(element, box, handle, offset, content) {
  const percent = (v, whole) => `${Math.round((v / whole) * 10000) / 100}%`;
  const written = (v) => (content ? { width: percent(v.w, content.w), height: percent(v.h, content.h) } : { width: v.w, height: v.h });
  const origin = { w: Math.round(box.w), h: Math.round(box.h) };
  let to = { ...origin, ...(offset ?? {}) };
  return {
    kind: 'resize',
    update(p, dx, dy) {
      const size = resizeBox(origin, handle, dx, dy);
      to = { ...size };
      if (offset) {
        to.left = handle.includes('w') ? offset.left + origin.w - size.w : offset.left;
        to.top = handle.includes('n') ? offset.top + origin.h - size.h : offset.top;
      }
    },
    style: () => ({ ...written(to), ...(offset ? { left: to.left, top: to.top } : {}) }),
    insertion: () => null,
    command() {
      const moved = offset && (to.left !== offset.left || to.top !== offset.top);
      const { width, height } = written(to);
      if (moved) return ['setElementRect', element.id, { x: to.left, y: to.top, w: width, h: height }];
      if (to.w === origin.w && to.h === origin.h) return null;
      return ['resizeElement', element.id, width, height];
    },
  };
}

// An arrow key on the selection: an absolute element nudges (1 px, Shift 10); a relative one moves a place earlier
// (up, left) or later (down, right) among its siblings. undefined for other keys, null when there is nothing to do.
export function arrowCommand(root, boxes, id, key, shift) {
  const step = nudgeStep(key, shift);
  const path = step ? pathTo(root, id) : null;
  if (!path || path.length < 2) return undefined;
  const element = path.at(-1);
  if (isAbsolute(element)) {
    const { left, top } = offsetOf(root, boxes, id);
    return ['nudgeElements', [{ id, x: left + step.dx, y: top + step.dy }]];
  }
  const siblings = path.at(-2).children;
  const from = siblings.indexOf(element);
  const to = from + (step.dx + step.dy < 0 ? -1 : 1);
  return to < 0 || to >= siblings.length ? null : ['placeElement', id, path.at(-2).id, to];
}

// The tree as a running gesture shows it: the element's style with the gesture's settings over it.
export const previewTree = (root, id, style) => (style ? previewTrees(root, { [id]: style }) : root);

// The same for several elements at once: `styles` is id -> style.
export function previewTrees(root, styles) {
  const walk = (node) => ({ ...node, ...(styles[node.id] ? { style: { ...node.style, ...styles[node.id] } } : {}), children: (node.children ?? []).map(walk) });
  return walk(root);
}

// An arrow key on several elements: one arrowElements command. Absolute ones nudge; relative ones move a place along
// their siblings, the one nearest the move first, and never past a selected sibling that could not move.
export function arrowCommandAll(root, boxes, ids, key, shift) {
  if (ids.length === 1) return arrowCommand(root, boxes, ids[0], key, shift);
  const step = nudgeStep(key, shift);
  if (!step) return undefined;
  const later = step.dx + step.dy > 0;
  const chosen = new Set(ids);
  const steps = [];
  const order = (parent) => (later ? [...parent.children].reverse() : parent.children);
  const walk = (parent) => {
    const kids = parent.children.map((c) => c.id); // the siblings as the steps so far leave them
    for (const e of order(parent)) {
      if (chosen.has(e.id) && isAbsolute(e)) {
        const { left, top } = offsetOf(root, boxes, e.id);
        steps.push({ id: e.id, x: left + step.dx, y: top + step.dy });
      } else if (chosen.has(e.id)) {
        const from = kids.indexOf(e.id);
        const to = from + (later ? 1 : -1);
        if (to >= 0 && to < kids.length && !chosen.has(kids[to])) {
          kids.splice(from, 1);
          kids.splice(to, 0, e.id);
          steps.push({ id: e.id, parentId: parent.id, index: to });
        }
      }
      walk(e);
    }
  };
  walk(root);
  return steps.length ? ['arrowElements', steps] : null;
}
