// The canvas press with no DOM: a press on a corner of the selection resizes it; otherwise it selects by tree level
// (hits.js), a second press on the same element within DOUBLE_MS steps one level in, and dragging moves what is selected.
// A pan press (middle button, or Space held) drags the view instead, by page pixels, and selects nothing. A Shift press
// adds the element under the pointer to the selection or takes it out, and drags nothing.
// host: {root(), boxes(), scale(), selected(), select(ids), run(command), pan(dx, dy), changed()}; points are in canvas units.
import { hitHandle } from './geometry.js';
import { pickAt, stepIn } from './hits.js';
import { startGesture, previewTree } from './drag.js';

const THRESHOLD = 3; // page pixels a press must travel before it is a drag
const DOUBLE_MS = 500; // two presses on one element this close in time are a double press

// The page cannot use the browser's dblclick: every press redraws the canvas, so the pressed element is replaced and
// Chromium sends no click or dblclick. The pointer counts presses itself, from their timestamps.
export class CanvasPointer {
  #host;
  #press = null; // { start, moved, id, gesture } while the pointer is down, or { pan, last } while it pans
  #lastPress = null; // { id, p, time } of the last plain press on an element, for the double press

  constructor(host) { this.#host = host; }

  get dragging() { return Boolean(this.#press?.moved); }
  get panning() { return Boolean(this.#press?.pan); }

  // A selection made elsewhere (the layer tree, a command) is never the first half of a double press.
  forget() { this.#lastPress = null; }

  // The tree as a running move or resize shows it.
  preview(root) {
    const d = this.#press;
    return root && d?.moved && d.gesture ? previewTree(root, d.id, d.gesture.style()) : root;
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
    if (!d) return;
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
    if (d?.moved && !d.pan) {
      this.#lastPress = null; // a drag is not the first half of a double press
      this.#host.run(d.gesture?.command());
    }
    this.#host.changed();
  }
}
