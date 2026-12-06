// Areas: named rectangles drawn behind the nodes to group them. Positions are the top-left corner.
import { applyColours } from './colours.js';

export const MIN_AREA = { w: 160, h: 100 };

const refuse = (reason) => ({ ok: false, reason });
const copy = (value) => JSON.parse(JSON.stringify(value));

export class Areas {
  #list = [];

  list() { return copy(this.#list); }
  get(id) { const a = this.#find(id); return a ? copy(a) : null; }

  // The next free "Area", "Area 2", "Area 3" ...
  #nextName() {
    const names = new Set(this.#list.map((a) => a.name));
    for (let n = 1; ; n++) { const name = n === 1 ? 'Area' : `Area ${n}`; if (!names.has(name)) return name; }
  }

  add(id, { name, x = 0, y = 0, w = 320, h = 200 } = {}) {
    if (![x, y, w, h].every(Number.isFinite)) return refuse('An area needs numbers for its place and size');
    const label = name === undefined ? this.#nextName() : String(name).trim();
    if (!label) return refuse('An area needs a name');
    this.#list.push({ id, name: label, x, y, w: Math.max(MIN_AREA.w, w), h: Math.max(MIN_AREA.h, h) });
    return { ok: true, id };
  }

  rename(id, name) {
    const area = this.#find(id);
    if (!area) return refuse('No such area');
    const label = String(name).trim();
    if (!label) return refuse('An area needs a name');
    area.name = label;
    return { ok: true };
  }

  resize(id, w, h) {
    const area = this.#find(id);
    if (!area) return refuse('No such area');
    if (!Number.isFinite(w) || !Number.isFinite(h)) return refuse('A size needs two numbers');
    if (w < MIN_AREA.w || h < MIN_AREA.h) return refuse(`An area is at least ${MIN_AREA.w} x ${MIN_AREA.h}`);
    area.w = w;
    area.h = h;
    return { ok: true };
  }

  // A copy of an area under `newId`, shifted by dx, dy; its nodes are copied by the caller.
  copy(id, newId, dx, dy) {
    const area = this.#find(id);
    if (!area) return refuse('No such area');
    this.#list.push({ ...copy(area), id: newId, x: area.x + dx, y: area.y + dy });
    return { ok: true, id: newId };
  }

  // Fill and line colours; see applyColours.
  setColours(id, colours) { const area = this.#find(id); return area ? applyColours(area, colours) : refuse('No such area'); }

  remove(id) {
    const at = this.#list.findIndex((a) => a.id === id);
    if (at < 0) return refuse('No such area');
    this.#list.splice(at, 1);
    return { ok: true };
  }

  // Moves the area and every node whose centre was inside it before the move. A node's x, y is its centre.
  move(id, dx, dy, nodes) {
    const area = this.#find(id);
    if (!area) return refuse('No such area');
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return refuse('A move needs two numbers');
    const inside = nodes.filter((n) => n.x >= area.x && n.x <= area.x + area.w && n.y >= area.y && n.y <= area.y + area.h);
    area.x += dx;
    area.y += dy;
    for (const n of inside) { n.x += dx; n.y += dy; }
    return { ok: true };
  }

  static fromJSON(list) {
    if (!Array.isArray(list)) throw new Error('The flow areas must be a list');
    const areas = new Areas();
    const ids = new Set();
    for (const a of list) {
      if (!a || typeof a.id !== 'string' || typeof a.name !== 'string' || ids.has(a.id) || ![a.x, a.y, a.w, a.h].every(Number.isFinite)) throw new Error('The flow has a bad area');
      ids.add(a.id);
    }
    areas.#list = copy(list);
    return areas;
  }

  #find(id) { return this.#list.find((a) => a.id === id); }
}
