// The pointer gestures on links, with no DOM: bend points (drag a line to add one, drag a point to move it, press it twice to remove it).
// Each ends in one Editor command on release. The controller offers it the presses, before the nodes.
import { toWorld } from './viewport.js';
import { HANDLE_RADIUS } from './geometry.js';
import { polyline, insertIndex } from './links.js';

const THRESHOLD = 3; // pixels a press must travel before it is a drag

export class LinkGestures {
  #editor;
  #ui;
  #view;
  #apply;
  #presses;
  #drag = null;

  // view(): the current view; presses: the shared DoublePress.
  constructor({ editor, ui, view, apply, presses }) {
    this.#editor = editor;
    this.#ui = ui;
    this.#view = view;
    this.#apply = apply;
    this.#presses = presses;
  }

  #flow() { return this.#editor.state().flow; }

  // A press on a bend point of the selected link: a second press removes it, otherwise it starts a drag. True when taken.
  pressEarly(p, w, linkId, time) {
    const link = this.#flow().links.find((l) => l.id === linkId);
    const points = link?.points ?? [];
    const reach = (HANDLE_RADIUS + 4) / this.#view().k;
    const i = points.findIndex((pt) => Math.hypot(pt.x - w.x, pt.y - w.y) <= reach);
    if (i < 0) return false;
    const key = `${link.id}#${i}`;
    if (this.#presses.second(key, p, time)) {
      this.#presses.clear();
      this.#apply(this.#editor.setLinkPoints(link.id, points.filter((_, j) => j !== i)));
    } else {
      this.#drag = { kind: 'bend', id: link.id, index: i, points, start: p, moved: false };
      this.#presses.note(key, p, time);
    }
    return true;
  }

  // A press on a link's line: a drag from here adds a bend point there (a plain click only selects).
  pressLine(p, w, link) {
    const byId = new Map(this.#flow().nodes.map((n) => [n.id, n]));
    const points = link.points ?? [];
    const index = points.length ? insertIndex(polyline(byId.get(link.from), byId.get(link.to), points), w.x, w.y) : 0;
    this.#drag = { kind: 'bend', id: link.id, index, points, insert: true, start: p, moved: false };
    this.#presses.clear();
  }

  // True when a link gesture is running (and has taken the move).
  move(p) {
    const d = this.#drag;
    if (!d) return false;
    if (!d.moved && Math.hypot(p.x - d.start.x, p.y - d.start.y) < THRESHOLD) return true;
    d.moved = true;
    const at = toWorld(this.#view(), p.x, p.y);
    const list = [...d.points];
    const point = { x: Math.round(at.x), y: Math.round(at.y) };
    if (d.insert) list.splice(d.index, 0, point);
    else list[d.index] = point;
    d.live = list;
    this.#ui.changed();
    return true;
  }

  // True when a link gesture ended here.
  release() {
    const d = this.#drag;
    if (!d) return false;
    this.#drag = null;
    if (d.moved) {
      this.#presses.clear();
      this.#apply(this.#editor.setLinkPoints(d.id, d.live));
    }
    this.#ui.changed();
    return true;
  }

  // The links as they would be once the running gesture lands.
  preview(links) {
    const d = this.#drag;
    return d?.moved ? links.map((l) => (l.id === d.id ? { ...l, points: d.live } : l)) : links;
  }

  // The line a drag from a link's end shows, or null.
  draft() { return null; }
}
