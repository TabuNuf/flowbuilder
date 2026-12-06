// The pointer gestures on links, with no DOM: bend points (drag a line to add one, drag a point to move it, press it twice to remove it)
// and the end handles of the selected link (drag one onto another node to reconnect that end; empty canvas cancels).
// Each ends in one Editor command on release. The controller offers it the presses, before the nodes.
import { toWorld } from './viewport.js';
import { HANDLE_RADIUS, hitNode, nearestAnchor } from './geometry.js';
import { polyline, insertIndex, linkEnds } from './links.js';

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
    const near = (pt) => Math.hypot(pt.x - w.x, pt.y - w.y) <= reach;
    const i = points.findIndex(near);
    if (i < 0) return this.#pressEnd(p, w, link, near);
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

  // A press on an end handle of the selected link starts a reconnect drag.
  #pressEnd(p, w, link, near) {
    if (!link) return false;
    const nodes = this.#flow().nodes;
    const { start, end } = linkEnds(nodes.find((n) => n.id === link.from), nodes.find((n) => n.id === link.to), link, this.#flow().links);
    const which = near(start) ? 'from' : near(end) ? 'to' : null;
    if (!which) return false;
    this.#drag = { kind: 'end', id: link.id, end: which, fixed: which === 'from' ? end : start, start: p, cursor: w, target: null, moved: false };
    this.#presses.clear();
    return true;
  }

  // A press on a link's line: a drag from here adds a bend point there (a plain click only selects). True for the second press of a
  // double press, which starts no drag: the controller opens the label edit.
  pressLine(p, w, link, time) {
    if (this.#presses.second(link.id, p, time)) {
      this.#presses.clear();
      return true;
    }
    const byId = new Map(this.#flow().nodes.map((n) => [n.id, n]));
    const points = link.points ?? [];
    const index = points.length ? insertIndex(polyline(byId.get(link.from), byId.get(link.to), points, link), w.x, w.y) : 0;
    this.#drag = { kind: 'bend', id: link.id, index, points, insert: true, start: p, moved: false };
    this.#presses.note(link.id, p, time);
    return false;
  }

  // True when a link gesture is running (and has taken the move).
  move(p) {
    const d = this.#drag;
    if (!d) return false;
    if (!d.moved && Math.hypot(p.x - d.start.x, p.y - d.start.y) < THRESHOLD) return true;
    d.moved = true;
    const at = toWorld(this.#view(), p.x, p.y);
    if (d.kind === 'end') {
      d.cursor = at;
      const over = hitNode(this.#flow().nodes, at.x, at.y);
      d.target = over?.id ?? null;
      d.anchor = over ? nearestAnchor(over, at.x, at.y, this.#view().k) : null;
      this.#ui.changed();
      return true;
    }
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
    if (d.moved && d.kind === 'end') {
      this.#releaseEnd(d);
    } else if (d.moved) {
      this.#presses.clear();
      this.#apply(this.#editor.setLinkPoints(d.id, d.live));
    }
    this.#ui.changed();
    return true;
  }

  // A reconnect: a new node (with the anchor it was released on) is one command; the same node only moves or frees the anchor.
  #releaseEnd(d) {
    const link = this.#flow().links.find((l) => l.id === d.id);
    if (!d.target || !link) return;
    const anchor = d.anchor ?? null;
    if (d.target !== link[d.end]) this.#apply(this.#editor.reconnectLink(d.id, d.end, d.target, anchor));
    else if (anchor !== (link[`${d.end}Anchor`] ?? null)) this.#apply(this.#editor.setLinkAnchor(d.id, d.end, anchor));
  }

  // The links as they would be once the running gesture lands.
  preview(links) {
    const d = this.#drag;
    return d?.moved && d.kind === 'bend' ? links.map((l) => (l.id === d.id ? { ...l, points: d.live } : l)) : links;
  }

  // The line a drag from a link's end shows, or null.
  draft() {
    const d = this.#drag;
    return d?.kind === 'end' && d.moved ? { from: d.fixed, to: d.cursor, target: d.target, anchor: d.anchor ?? null } : null;
  }
}
