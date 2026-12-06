// Palette pieces put on the canvas, with no DOM: a drag over shows where a drop lands, a drop or a click adds the piece
// as one Editor command and selects it. host: {root(), boxes(), parentId(), select(ids), apply(result), changed()}.
import { dropTarget } from './hits.js';

export class PaletteDrops {
  #host;
  #target = null; // the drop place under a palette drag, from over()

  constructor(host) { this.#host = host; }

  get line() { return this.#target?.line ?? null; }

  over(p) {
    const root = this.#host.root();
    this.#target = root ? dropTarget(root, this.#host.boxes(), p) : null;
    this.#host.changed();
  }

  leave() {
    if (!this.#target) return;
    this.#target = null;
    this.#host.changed();
  }

  // At a canvas point the piece goes where the insertion line shows; with none, last in the selection or the root.
  // `run({parentId, index})` makes the Editor command; returns the new element's id, or null.
  put(at, run) {
    const h = this.#host;
    const root = h.root();
    if (!root) return null;
    const to = (at && dropTarget(root, h.boxes(), at)) || { parentId: h.parentId() ?? root.id };
    this.#target = null;
    const res = h.apply(run({ parentId: to.parentId, index: to.index }));
    if (res?.ok) h.select([res.id]);
    h.changed();
    return res?.ok ? res.id : null;
  }
}
