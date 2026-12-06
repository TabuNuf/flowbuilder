// The pointer gestures on areas, with no DOM: draw (after "+ Area"), move by the title bar, resize by the corner, rename, delete.
// Each ends in one Editor command on release. The controller offers it each press, before and after the nodes.
import { toWorld, toScreen } from './viewport.js';
import { snapDelta } from './geometry.js';
import { TITLE_H, titleAt, hitAreaCorner, dragAreaSize, drawnRect, holds } from './area-geometry.js';

const THRESHOLD = 3; // pixels a press must travel before it is a drag

export class AreaGestures {
  #editor;
  #ui;
  #view;
  #select;
  #apply;
  #presses;
  #drag = null;
  armed = false;

  // view(): the current view; select(selection): the controller's selection; presses: the shared DoublePress.
  constructor({ editor, ui, view, select, apply, presses }) {
    this.#editor = editor;
    this.#ui = ui;
    this.#view = view;
    this.#select = select;
    this.#apply = apply;
    this.#presses = presses;
  }

  #areas() { return this.#editor.state().flow.areas ?? []; }

  arm() {
    this.armed = true;
    this.#ui.changed();
  }

  titleAt(w) { return titleAt(this.#areas(), w.x, w.y); }

  // An armed draw, or the corner of the selected area: taken before any node is tried. True when taken.
  pressEarly(p, w, selectedId) {
    if (this.armed) {
      this.#drag = { kind: 'draw', start: p, from: w, to: w, moved: false };
    } else {
      const area = this.#areas().find((a) => a.id === selectedId);
      if (!area || !hitAreaCorner(area, w.x, w.y, this.#view().k)) return false;
      this.#drag = { kind: 'resize', id: area.id, start: p, size: null, moved: false };
    }
    this.#presses.clear();
    return true;
  }

  // A press on a title bar (nodes and links were missed): selects the area, and a second press renames it.
  pressTitle(p, w, time) {
    const area = this.titleAt(w);
    if (!area) return false;
    this.#select({ kind: 'area', id: area.id });
    if (this.#presses.second(area.id, p, time)) {
      this.#drag = { kind: 'rename', id: area.id };
      this.#presses.clear();
    } else {
      this.#drag = { kind: 'move', id: area.id, start: p, delta: { dx: 0, dy: 0 }, moved: false };
      this.#presses.note(area.id, p, time);
    }
    return true;
  }

  // True when an area gesture is running (and has taken the move).
  // `free` (Alt held) turns the grid snap off.
  move(p, free = false) {
    const d = this.#drag;
    if (!d) return false;
    const dx = p.x - d.start.x;
    const dy = p.y - d.start.y;
    if (d.kind === 'rename' || (!d.moved && Math.hypot(dx, dy) < THRESHOLD)) return true;
    d.moved = true;
    const at = toWorld(this.#view(), p.x, p.y);
    if (d.kind === 'draw') d.to = at;
    else if (d.kind === 'move') {
      const area = this.#areas().find((x) => x.id === d.id);
      d.delta = snapDelta(area, dx / this.#view().k, dy / this.#view().k, free);
    }
    else d.size = dragAreaSize(this.#areas().find((a) => a.id === d.id), at.x, at.y);
    this.#ui.changed();
    return true;
  }

  // True when an area gesture ended here.
  release() {
    const d = this.#drag;
    if (!d) return false;
    this.#drag = null;
    if (d.kind === 'draw') {
      this.armed = false;
      const res = this.#apply(this.#editor.addArea(drawnRect(d.from, d.to, d.moved)));
      if (res?.ok) this.#select({ kind: 'area', id: res.id });
    } else if (d.kind === 'move' && d.moved) {
      this.#presses.clear();
      if (d.delta.dx || d.delta.dy) this.#apply(this.#editor.moveArea(d.id, d.delta.dx, d.delta.dy));
    } else if (d.kind === 'resize' && d.moved && d.size) {
      this.#apply(this.#editor.resizeArea(d.id, d.size.w, d.size.h));
    }
    this.#ui.changed();
    if (d.kind === 'rename') this.startRename(d.id); // on the release: the press's own focus change would close the box
    return true;
  }

  // The areas and nodes as they would be once the running gesture lands.
  preview(areas, nodes) {
    const d = this.#drag;
    if (!d?.moved) return { areas, nodes };
    if (d.kind === 'draw') return { areas: [...areas, { id: '', name: 'Area', ...drawnRect(d.from, d.to, true) }], nodes };
    if (d.kind === 'resize') return { areas: areas.map((a) => (a.id === d.id && d.size ? { ...a, ...d.size } : a)), nodes };
    const area = areas.find((a) => a.id === d.id);
    const { dx, dy } = d.delta;
    return {
      areas: areas.map((a) => (a === area ? { ...a, x: a.x + dx, y: a.y + dy } : a)),
      nodes: nodes.map((n) => (area && holds(area, n) ? { ...n, x: n.x + dx, y: n.y + dy } : n)),
    };
  }

  startRename(id) {
    const area = this.#areas().find((a) => a.id === id);
    if (!area) return;
    const view = this.#view();
    const at = toScreen(view, area.x + area.w / 2, area.y + TITLE_H / 2);
    this.#ui.edit({ x: at.x, y: at.y, width: area.w * view.k, initial: area.name, label: 'Area name', commit: (text) => this.commitRename(id, text) });
  }

  commitRename(id, text) {
    const name = text.trim();
    const area = this.#areas().find((a) => a.id === id);
    if (area && name && name !== area.name) this.#apply(this.#editor.renameArea(id, name));
  }

  remove(id) { return this.#apply(this.#editor.removeArea(id)); }
}
