// The canvas press with no DOM: a press on a corner of the selection resizes it; otherwise it selects by tree level
// (hits.js), a second press on the same element within DOUBLE_MS steps one level in, and dragging moves what is selected.
// A pan press (middle button, or Space held) drags the view instead, by page pixels, and selects nothing. A Shift press
// adds the element under the pointer to the selection or takes it out, and drags nothing.
// host: {root(), boxes(), scale(), selected(), select(ids), run(command), pan(dx, dy), changed()}; points are in canvas units.
import { hitHandle } from './geometry.js';
import { pickAt, stepIn } from './hits.js';
import { startGesture, previewTree } from './drag.js';
import { hitSplit, splitGesture, splitCursor } from './split.js';

const THRESHOLD = 3; // page pixels a press must travel before it is a drag
const DOUBLE_MS = 500; // two presses on one element this close in time are a double press

// The page cannot use the browser's dblclick: every press redraws the canvas, so the pressed element is replaced and
// Chromium sends no click or dblclick. The pointer counts presses itself, from their timestamps.
export class CanvasPointer {
  #host;
  #press = null; // { start, moved, id, gesture } while the pointer is down, or { pan, last } while it pans
  #lastPress = null; // { id, p, time } of the last plain press on an element, for the double press
  #hover = null; // the split under the idle pointer, for its cursor
  #split = null; // the split a press began on

  constructor(host) { this.#host = host; }

  get dragging() { return Boolean(this.#press?.moved); }
  get panning() { return Boolean(this.#press?.pan); }

  // A selection made elsewhere (the layer tree, a command) is never the first half of a double press.
  forget() { this.#lastPress = null; }

  // The tree as a running move, resize or split shows it.
  preview(root) {
    const d = this.#press;
    if (!root || !d?.moved || !d.gesture) return root;
    return d.gesture.tree ? d.gesture.tree(root) : previewTree(root, d.id, d.gesture.style());
  }

  // col-resize or row-resize over a split handle (hovered or dragged); null elsewhere.
  get cursor() { return splitCursor(this.#split ?? this.#hover); }

  // A running split drag's edge and both values, {x, y, text}; null otherwise.
  splitLabel() {
    const d = this.#press;
    return d?.moved && d.gesture?.label ? d.gesture.label() : null;
  }

  // The split handle under a point, unless a selected element's corner handle is there (it wins).
  #splitAt(p) {
    const h = this.#host;
    const root = h.root();
    if (!root) return null;
    const boxes = h.boxes();
    if (h.selected().some((id) => boxes[id] && hitHandle(boxes[id], p.x, p.y, h.scale()))) return null;
    return hitSplit(root, boxes, p, h.scale());
  }

  // A relative drag's insertion line, or null.
  insertion() {
    const d = this.#press;
    return (d?.moved && d.gesture?.insertion()) || null;
  }

  // `time` is the event's timestamp in ms; without it a press never counts toward a double press.
  // With `pan`, `page` is the press in page pixels; the view follows it from then on.
  down(p, time, { pan = false, page = null, shift = false } = {}) {
    const h = this.#host;
    if (pan) {
      this.#press = { pan: true, last: page ?? { x: 0, y: 0 } };
      h.changed();
      return;
    }
    const root = h.root();
    if (!root) return;
    const boxes = h.boxes();
    const selected = h.selected();
    const current = selected[0] ?? null;
    for (const id of shift ? [] : selected) {
      const handle = boxes[id] ? hitHandle(boxes[id], p.x, p.y, h.scale()) : null;
      if (!handle) continue;
      this.#lastPress = null;
      this.#press = { start: p, moved: false, id, gesture: startGesture(root, boxes, id, handle) };
      h.changed();
      return;
    }
    const split = shift ? null : this.#splitAt(p);
    if (split) {
      this.#lastPress = null;
      this.#split = split;
      this.#press = { start: p, moved: false, id: split.a.id, gesture: splitGesture(root, boxes, split) };
      h.changed();
      return;
    }
    const hit = pickAt(root, boxes, p, current);
    if (shift) {
      this.#lastPress = null;
      if (hit) h.select(selected.includes(hit) ? selected.filter((x) => x !== hit) : [...selected, hit]);
      h.changed();
      return;
    }
    let id = hit;
    if (hit && this.#isSecondPress(hit, p, time)) {
      id = stepIn(root, boxes, p, hit) ?? hit;
      this.#lastPress = null;
    } else {
      this.#lastPress = hit && time !== undefined ? { id: hit, p, time } : null;
    }
    h.select(id ? [id] : []);
    this.#press = { start: p, moved: false, id, gesture: id ? startGesture(root, boxes, id) : null };
    h.changed();
  }

  #isSecondPress(id, p, time) {
    const last = this.#lastPress;
    return !!last && time !== undefined && last.id === id && time - last.time <= DOUBLE_MS
      && Math.hypot(p.x - last.p.x, p.y - last.p.y) * this.#host.scale() < THRESHOLD * 2;
  }

  move(p, page = null) {
    const d = this.#press;
    if (!d) {
      const split = this.#splitAt(p);
      const key = (s) => (s ? `${s.a.id}:${s.b.id}` : null);
      if (key(split) !== key(this.#hover)) { this.#hover = split; this.#host.changed(); }
      return;
    }
    if (d.pan) {
      if (!page) return;
      this.#host.pan(page.x - d.last.x, page.y - d.last.y);
      d.last = page;
      this.#host.changed();
      return;
    }
    const dx = p.x - d.start.x;
    const dy = p.y - d.start.y;
    if (!d.moved && Math.hypot(dx, dy) * this.#host.scale() < THRESHOLD) return;
    d.moved = true;
    d.gesture?.update(p, dx, dy);
    this.#host.changed();
  }

  // Release runs the gesture's one command, if it changed anything.
  up() {
    const d = this.#press;
    this.#press = null;
    this.#split = null;
    this.#hover = null;
    if (d?.moved && !d.pan) {
      this.#lastPress = null; // a drag is not the first half of a double press
      this.#host.run(d.gesture?.command());
    }
    this.#host.changed();
  }
}
