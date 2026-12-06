// Two presses on one thing, close in time and place, are a double-click. The page cannot use the browser's dblclick:
// every press redraws the SVG, and Chromium drops click and dblclick when the pressed element is replaced.
const DOUBLE_MS = 500;
const SLOP = 6; // pixels the second press may be away from the first

export class DoublePress {
  #last = null; // { id, p, time } of the last plain press

  // `time` is the event's timestamp in ms; without it a press never counts toward a double-click.
  note(id, p, time) { this.#last = time === undefined ? null : { id, p, time }; }

  clear() { this.#last = null; }

  second(id, p, time) {
    const last = this.#last;
    return !!last && time !== undefined && last.id === id && time - last.time <= DOUBLE_MS && Math.hypot(p.x - last.p.x, p.y - last.p.y) < SLOP;
  }
}
