// The screen editor's behaviour with no DOM: which screen is open, what is selected, and the property changes.
// Every change goes through the Editor, so it is recorded; a refusal's reason goes to ui.notify.
// The page feeds pointer positions in canvas units (page pixels divided by the scale) and, after each render, every
// element's measured box (setBoxes). ui: {changed(), notify(text)}.
import { COMPONENTS, CLICKABLE_TYPES, SIZE_PRESETS, PATTERNS, flatten } from '/domain/screens/index.js';
import { fitScale, centredAt, clampTo } from './geometry.js';
import { pickAt, stepIn } from './hits.js';

const THRESHOLD = 3; // page pixels a press must travel before it is a drag
const DOUBLE_MS = 500; // two presses on one element this close in time are a double press

// The page cannot use the browser's dblclick: every press redraws the canvas, so the pressed element is replaced and
// Chromium sends no click or dblclick. The controller counts presses itself, from their timestamps.

export class ScreenController {
  #editor;
  #selection;
  #ui;
  #getSize;
  #boxes = {};
  #press = null; // { start, moved } while the pointer is down
  #lastPress = null; // { id, p, time } of the last plain press on an element, for the double press
  selected = []; // the selected element's id, or empty; never the screen root

  // getSize() is the room the canvas has, in page pixels.
  constructor({ editor, selection, ui, getSize }) {
    this.#editor = editor;
    this.#selection = selection;
    this.#ui = ui;
    this.#getSize = getSize;
  }

  screenNodes() { return this.#editor.state().flow.nodes.filter((n) => n.type === 'screen'); }

  // The selected screen, or the first one when none is selected (or the selected one is gone).
  get screenId() {
    const nodes = this.screenNodes();
    const chosen = this.#selection.get();
    return nodes.some((n) => n.id === chosen) ? chosen : nodes[0]?.id ?? null;
  }

  get screen() { return this.screenId ? this.#editor.state().screens[this.screenId] ?? null : null; }

  get scale() { return this.screen ? fitScale(this.screen.size, this.#getSize()) : 1; }

  get selectedId() { return this.selected[0] ?? null; }

  // Selects one element of the open screen, or nothing with null (the layer tree's click).
  select(id) {
    const e = id ? this.#element(id) : null;
    this.selected = e ? [e.id] : [];
    this.#lastPress = null;
    this.#ui.changed();
  }

  // The boxes the page measured after its last render: id -> {x, y, w, h} in canvas units. Draws nothing.
  setBoxes(boxes) { this.#boxes = boxes ?? {}; }

  // What to draw: the open screen's tree and the selection.
  snapshot() {
    const screen = this.screen;
    return {
      screens: this.screenNodes().map((n) => ({ id: n.id, name: n.name })),
      screenId: this.screenId,
      size: screen?.size ?? null,
      sizes: SIZE_PRESETS,
      scale: this.scale,
      root: screen?.root ?? null,
      selected: [...this.selected],
      dragging: Boolean(this.#press?.moved),
      props: this.properties(),
    };
  }

  // What draws over the laid-out tree, from the measured boxes: the selection's corner handles.
  overlay() {
    return { handles: this.#boxes[this.selectedId] ?? null };
  }

  // The properties panel's content for the selection; null when nothing is selected.
  properties() {
    const e = this.#element(this.selectedId);
    if (!e) return null;
    const linked = e.actionId !== undefined;
    const types = (linked ? CLICKABLE_TYPES : Object.keys(COMPONENTS)).map((type) => ({ type, name: COMPONENTS[type].name }));
    const box = this.#boxes[e.id] ?? { x: 0, y: 0, w: 0, h: 0 };
    const [x, y, w, h] = [box.x, box.y, box.w, box.h].map(Math.round);
    return { id: e.id, label: e.label, type: e.type, types, linked, items: e.items ?? null, x, y, w, h };
  }

  selectScreen(id) {
    this.#selection.select(id);
    this.selected = [];
    this.#ui.changed();
  }

  // Drops a selected element that is gone (undo, a new flow, a deleted screen).
  onModelChanged() {
    if (!this.#element(this.selectedId)) this.selected = [];
    this.#ui.changed();
  }

  // A press selects by tree level (hits.js); a second press on the same element within DOUBLE_MS steps one level in.
  // `time` is the event's timestamp in ms; without it a press never counts toward a double press.
  pointerDown(p, time) {
    const screen = this.screen;
    if (!screen) return;
    const hit = pickAt(screen.root, this.#boxes, p, this.selectedId);
    const second = !!hit && this.#isSecondPress(hit, p, time);
    if (second) {
      this.selected = [stepIn(screen.root, this.#boxes, p, hit) ?? hit];
      this.#lastPress = null;
    } else {
      this.selected = hit ? [hit] : [];
      this.#lastPress = hit && time !== undefined ? { id: hit, p, time } : null;
    }
    this.#press = { start: p, moved: false };
    this.#ui.changed();
  }

  #isSecondPress(id, p, time) {
    const last = this.#lastPress;
    return !!last && time !== undefined && last.id === id && time - last.time <= DOUBLE_MS
      && Math.hypot(p.x - last.p.x, p.y - last.p.y) * this.scale < THRESHOLD * 2;
  }

  pointerMove(p) {
    const d = this.#press;
    if (!d || d.moved) return;
    if (Math.hypot(p.x - d.start.x, p.y - d.start.y) * this.scale < THRESHOLD) return;
    d.moved = true;
    this.#ui.changed();
  }

  pointerUp() {
    const d = this.#press;
    this.#press = null;
    if (d?.moved) this.#lastPress = null; // a drag is not the first half of a double press
    this.#ui.changed();
  }

  // Delete removes the selection. Returns true when the key was used.
  key(key) {
    if (!this.#element(this.selectedId)) return false;
    if (key === 'Delete' || key === 'Backspace') { this.removeSelection(); return true; }
    return false;
  }

  removeSelection() {
    const id = this.selectedId;
    if (!id) return;
    if (this.#apply(this.#editor.removeElement(this.screenId, id))?.ok) this.selected = [];
    this.#ui.changed();
  }

  setLabel(id, text) {
    const e = this.#element(id);
    if (e && text !== e.label) this.#apply(this.#editor.setElementLabel(this.screenId, id, text));
    this.#ui.changed();
  }

  setType(id, type) {
    const e = this.#element(id);
    if (e && type !== e.type) this.#apply(this.#editor.setElementType(this.screenId, id, type));
    this.#ui.changed();
  }

  // One line per item; empty lines are dropped.
  setItems(id, text) {
    const items = String(text).split('\n').map((line) => line.trim()).filter(Boolean);
    const e = this.#element(id);
    if (e && JSON.stringify(items) !== JSON.stringify(e.items)) this.#apply(this.#editor.setElementItems(this.screenId, id, items));
    this.#ui.changed();
  }

  setSize(value) {
    const preset = SIZE_PRESETS.find((s) => s.id === value);
    const size = this.screen?.size;
    if (preset && size && (preset.w !== size.w || preset.h !== size.h)) this.#apply(this.#editor.setCanvasSize(this.screenId, preset.w, preset.h));
    this.#ui.changed();
  }

  // Adds a component centred on a canvas point (the drop), or on the screen's centre (a click); selects it.
  addComponent(type, at = null) {
    const size = this.screen?.size;
    const def = COMPONENTS[type];
    if (!size || !def) return null;
    const pos = clampTo(size, centredAt(at ?? { x: size.w / 2, y: size.h / 2 }, def.w, def.h), def.w, def.h);
    const res = this.#apply(this.#editor.addElement(this.screenId, type, pos));
    if (res?.ok) this.selected = [res.id];
    this.#ui.changed();
    return res?.ok ? res.id : null;
  }

  // Adds a pattern as one element with children, in one history entry named "Add pattern <name>"; selects it.
  addPattern(patternId, at = null) {
    const size = this.screen?.size;
    const pattern = PATTERNS[patternId];
    if (!size || !pattern) return null;
    const res = this.#apply(this.#editor.insertPattern(this.screenId, patternId, {}));
    if (res?.ok) this.selected = [res.id];
    this.#ui.changed();
    return res?.ok ? res.id : null;
  }

  // An element of the open screen by id, never the root; null when it is not there.
  #element(id) {
    const root = this.screen?.root;
    return id && root ? flatten(root).find((e) => e.id === id) ?? null : null;
  }

  // Shows a refusal's reason; returns the result so callers can read ok.
  #apply(result) {
    if (result && result.ok === false) this.#ui.notify(result.reason);
    return result;
  }
}
