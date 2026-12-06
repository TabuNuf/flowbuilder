// The screens, one per screen node of the flow, kept in step by sync() without moving what the user placed.
import { COMPONENTS, CLICKABLE_TYPES, SIZE_PRESETS, DEFAULT_SIZE, PATTERNS } from './catalogue.js';

export { COMPONENTS, CLICKABLE_TYPES, SIZE_PRESETS, DEFAULT_SIZE, PATTERNS };

const MARGIN = 40;
const GAP = 16;
const MIN_SIZE = 8;

const refuse = (reason) => ({ ok: false, reason });
const copy = (value) => JSON.parse(JSON.stringify(value));
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// First free slot of a column: columns run left to right, slots top to bottom; below everything when the canvas is full.
function freeSlot(screen, w, h) {
  for (let x = MARGIN; x + w <= screen.size.w; x += w + GAP) {
    for (let y = MARGIN; y + h <= screen.size.h; y += h + GAP) {
      const slot = { x, y, w, h };
      if (!screen.elements.some((e) => overlaps(slot, e))) return { x, y };
    }
  }
  const bottom = screen.elements.reduce((max, e) => Math.max(max, e.y + e.h), MARGIN - GAP);
  return { x: MARGIN, y: bottom + GAP };
}

export class ScreenSet {
  #seq = 0;
  #screens = {};

  ids() { return Object.keys(this.#screens); }
  get(screenId) { return this.#screens[screenId] ? copy(this.#screens[screenId]) : null; }

  // Brings the screens in line with the flow: a screen per screen node, a button per action leaving it.
  sync(flow) {
    const screenNodes = flow.nodes().filter((n) => n.type === 'screen');
    for (const id of Object.keys(this.#screens)) {
      if (!screenNodes.some((n) => n.id === id)) delete this.#screens[id];
    }
    for (const node of screenNodes) {
      const screen = (this.#screens[node.id] ??= { size: { ...DEFAULT_SIZE }, elements: [] });
      const actions = flow.screenActions(node.id);
      screen.elements = screen.elements.filter((e) => e.actionId === undefined || actions.some((a) => a.id === e.actionId));
      for (const action of actions) {
        const linked = screen.elements.find((e) => e.actionId === action.id);
        if (linked) { linked.label = action.name; continue; }
        const { w, h } = COMPONENTS.button;
        screen.elements.push({ id: `e${++this.#seq}`, type: 'button', label: action.name, ...freeSlot(screen, w, h), w, h, actionId: action.id });
      }
    }
  }

  // Puts back a layout that came out of the flow's bin; the next sync reconciles it with the flow.
  put(screenId, layout) {
    if (!layout || !layout.size || !Array.isArray(layout.elements)) return refuse('Not a screen layout');
    this.#screens[screenId] = copy(layout);
    return { ok: true };
  }

  setSize(screenId, w, h) {
    const screen = this.#screens[screenId];
    if (!screen) return refuse('No such screen');
    if (!SIZE_PRESETS.some((p) => p.w === w && p.h === h)) return refuse('Pick one of the canvas sizes');
    screen.size = { w, h };
    return { ok: true };
  }

  addElement(screenId, type, { x = MARGIN, y = MARGIN, label, w, h } = {}) {
    const screen = this.#screens[screenId];
    if (!screen) return refuse('No such screen');
    const def = COMPONENTS[type];
    if (!def) return refuse(`Unknown component type: ${type}`);
    const element = this.#make(type, label ?? def.label, x, y, w ?? def.w, h ?? def.h, def.items);
    screen.elements.push(element);
    return { ok: true, id: element.id };
  }

  // Inserts a pattern's components with its top-left corner at (x, y). They share a groupId so the page can move them together.
  insertPattern(screenId, patternId, x = MARGIN, y = MARGIN) {
    const screen = this.#screens[screenId];
    if (!screen) return refuse('No such screen');
    const pattern = PATTERNS[patternId];
    if (!pattern) return refuse(`Unknown pattern: ${patternId}`);
    const groupId = `g${++this.#seq}`;
    const ids = pattern.parts.map((p) => {
      const element = { ...this.#make(p.type, p.label, x + p.x, y + p.y, p.w, p.h, p.items ?? COMPONENTS[p.type].items), groupId };
      screen.elements.push(element);
      return element.id;
    });
    return { ok: true, ids };
  }

  moveElement(screenId, elementId, x, y) {
    const e = this.#element(screenId, elementId);
    if (!e) return refuse('No such element');
    if (!Number.isFinite(x) || !Number.isFinite(y)) return refuse('A position needs two numbers');
    e.x = x;
    e.y = y;
    return { ok: true };
  }

  resizeElement(screenId, elementId, w, h) {
    const e = this.#element(screenId, elementId);
    if (!e) return refuse('No such element');
    if (!(w >= MIN_SIZE) || !(h >= MIN_SIZE) || !Number.isFinite(w) || !Number.isFinite(h)) return refuse(`A size is at least ${MIN_SIZE} wide and high`);
    e.w = w;
    e.h = h;
    return { ok: true };
  }

  // A generated element is named by its action, so its label changes through the action.
  setElementLabel(screenId, elementId, label) {
    const e = this.#element(screenId, elementId);
    if (!e) return refuse('No such element');
    if (e.actionId !== undefined) return refuse('Rename the action to relabel this element');
    e.label = String(label);
    return { ok: true };
  }

  setElementItems(screenId, elementId, items) {
    const e = this.#element(screenId, elementId);
    if (!e) return refuse('No such element');
    if (!e.items) return refuse('This component has no items');
    e.items = items.map(String);
    return { ok: true };
  }

  setElementType(screenId, elementId, type) {
    const e = this.#element(screenId, elementId);
    if (!e) return refuse('No such element');
    if (!COMPONENTS[type]) return refuse(`Unknown component type: ${type}`);
    if (e.actionId !== undefined && !CLICKABLE_TYPES.includes(type)) return refuse('A generated element stays clickable');
    e.type = type;
    if (COMPONENTS[type].items) e.items ??= [...COMPONENTS[type].items];
    else delete e.items;
    return { ok: true };
  }

  removeElement(screenId, elementId) {
    const screen = this.#screens[screenId];
    const at = screen ? screen.elements.findIndex((e) => e.id === elementId) : -1;
    if (at < 0) return refuse('No such element');
    if (screen.elements[at].actionId !== undefined) return refuse('Delete the action to remove this element');
    screen.elements.splice(at, 1);
    return { ok: true };
  }

  toJSON() { return copy({ seq: this.#seq, screens: this.#screens }); }

  static fromJSON(data) {
    const set = new ScreenSet();
    if (!data || typeof data.screens !== 'object' || data.screens === null) throw new Error('The file has no screens');
    for (const [id, s] of Object.entries(data.screens)) {
      if (!s || !s.size || !Array.isArray(s.elements)) throw new Error(`Screen ${id} is not a screen layout`);
    }
    set.#seq = Number(data.seq) || 0;
    set.#screens = copy(data.screens);
    return set;
  }

  #make(type, label, x, y, w, h, items) {
    return { id: `e${++this.#seq}`, type, label, x, y, w, h, ...(items ? { items: [...items] } : {}) };
  }

  #element(screenId, elementId) {
    return this.#screens[screenId]?.elements.find((e) => e.id === elementId);
  }
}
