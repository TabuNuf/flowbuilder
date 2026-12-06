// The screen editor's behaviour with no DOM: which screen is open, what is selected, drag to move and resize, nudging,
// and the property changes. Every change goes through the Editor, so it is recorded; a refusal's reason goes to ui.notify.
// The page feeds pointer positions in canvas units (page pixels divided by the scale). ui: {changed(), notify(text)}.
import { COMPONENTS, CLICKABLE_TYPES, SIZE_PRESETS, PATTERNS } from '/domain/screens/index.js';
import { hitElement, hitHandle, moveDelta, resizeRect, nudgeStep, fitScale, centredAt, clampTo, groupOf } from './geometry.js';
import { moveMany, removeMany } from './edits.js';

const THRESHOLD = 3; // page pixels a press must travel before it is a drag
const DOUBLE_MS = 500; // two presses on one element this close in time are a double-click

// The page cannot use the browser's dblclick: every press redraws the canvas, so the pressed element is replaced and
// Chromium sends no click or dblclick. The controller counts presses itself, from their timestamps.

export class ScreenController {
  #editor;
  #selection;
  #ui;
  #getSize;
  #drag = null;
  #lastPress = null; // { id, p, time } of the last plain press on an element, for double-click
  selected = [];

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

  // What to draw: the open screen with an element being dragged shown where it would land.
  snapshot() {
    const screen = this.screen;
    const d = this.#drag;
    const elements = (screen?.elements ?? []).map((e) => (d?.moved && d.preview[e.id] ? { ...e, ...d.preview[e.id] } : e));
    const picked = elements.filter((e) => this.selected.includes(e.id));
    return {
      screens: this.screenNodes().map((n) => ({ id: n.id, name: n.name })),
      screenId: this.screenId,
      size: screen?.size ?? null,
      sizes: SIZE_PRESETS,
      scale: this.scale,
      elements,
      selected: [...this.selected],
      handles: picked.length === 1 ? picked[0] : null,
      dragging: Boolean(d?.moved),
      props: this.properties(),
    };
  }

  // The properties panel's content for the selection; null when nothing is selected.
  properties() {
    if (this.selected.length > 1) return { group: this.selected.length };
    const e = this.#selectedElement();
    if (!e) return null;
    const linked = e.actionId !== undefined;
    const types = (linked ? CLICKABLE_TYPES : Object.keys(COMPONENTS)).map((type) => ({ type, name: COMPONENTS[type].name }));
    return { id: e.id, label: e.label, type: e.type, types, linked, items: e.items ?? null, x: e.x, y: e.y, w: e.w, h: e.h };
  }

  selectScreen(id) {
    this.#selection.select(id);
    this.selected = [];
    this.#ui.changed();
  }

  // Drops selected elements that are gone (undo, a new flow, a deleted screen).
  onModelChanged() {
    const ids = new Set((this.screen?.elements ?? []).map((e) => e.id));
    this.selected = this.selected.filter((id) => ids.has(id));
    this.#ui.changed();
  }

  // `time` is the event's timestamp in ms; without it a press never counts toward a double-click.
  pointerDown(p, time) {
    const screen = this.screen;
    if (!screen) return;
    const k = this.scale;
    const current = this.#selectedElement();
    const handle = current ? hitHandle(current, p.x, p.y, k) : null;
    if (handle) {
      this.#lastPress = null;
      this.#drag = { kind: 'resize', id: current.id, handle, origin: { x: current.x, y: current.y, w: current.w, h: current.h }, start: p, preview: {}, moved: false };
    } else {
      const hit = hitElement(screen.elements, p.x, p.y);
      const second = !!hit && this.#isSecondPress(hit.id, p, time);
      this.#lastPress = hit && !second && time !== undefined ? { id: hit.id, p, time } : null;
      // A click selects the hit element's whole group; a second press picks that piece alone, and it stays alone.
      if (second) this.selected = [hit.id];
      else if (hit && !this.selected.includes(hit.id)) this.selected = groupOf(screen.elements, hit).map((e) => e.id);
      else if (!hit) this.selected = [];
      const origins = Object.fromEntries(screen.elements.filter((e) => this.selected.includes(e.id)).map((e) => [e.id, { x: e.x, y: e.y }]));
      this.#drag = hit ? { kind: 'move', id: hit.id, origins, start: p, preview: {}, moved: false } : null;
    }
    this.#ui.changed();
  }

  #isSecondPress(id, p, time) {
    const last = this.#lastPress;
    return !!last && time !== undefined && last.id === id && time - last.time <= DOUBLE_MS
      && Math.hypot(p.x - last.p.x, p.y - last.p.y) * this.scale < THRESHOLD * 2;
  }

  pointerMove(p) {
    const d = this.#drag;
    if (!d) return;
    const dx = p.x - d.start.x;
    const dy = p.y - d.start.y;
    if (!d.moved && Math.hypot(dx, dy) * this.scale < THRESHOLD) return;
    d.moved = true;
    if (d.kind === 'move') {
      const step = moveDelta(d.origins[d.id], dx, dy);
      d.preview = Object.fromEntries(Object.entries(d.origins).map(([id, o]) => [id, { x: o.x + step.dx, y: o.y + step.dy }]));
    } else {
      d.preview = { [d.id]: resizeRect(d.origin, d.handle, dx, dy) };
    }
    this.#ui.changed();
  }

  pointerUp() {
    const d = this.#drag;
    this.#drag = null;
    if (d?.moved) {
      this.#lastPress = null; // a drag is not the first half of a double-click
      this.#commit(d);
    }
    this.#ui.changed();
  }

  // Arrow keys nudge the selection (Shift for 10); Delete removes it. Returns true when the key was used.
  key(key, { shift = false } = {}) {
    const picked = this.#selectedElements();
    if (!picked.length) return false;
    const step = nudgeStep(key, shift);
    if (step) {
      this.#apply(moveMany(this.#editor, this.screenId, picked.map((e) => ({ id: e.id, x: e.x + step.dx, y: e.y + step.dy })), { nudge: true }));
      return true;
    }
    if (key === 'Delete' || key === 'Backspace') { this.removeSelection(); return true; }
    return false;
  }

  removeSelection() {
    if (!this.selected.length) return;
    if (this.#apply(removeMany(this.#editor, this.screenId, this.selected))?.ok) this.selected = [];
    this.#ui.changed();
  }

  setLabel(id, text) {
    const e = this.screen?.elements.find((x) => x.id === id);
    if (e && text !== e.label) this.#apply(this.#editor.setElementLabel(this.screenId, id, text));
    this.#ui.changed();
  }

  setType(id, type) {
    const e = this.screen?.elements.find((x) => x.id === id);
    if (e && type !== e.type) this.#apply(this.#editor.setElementType(this.screenId, id, type));
    this.#ui.changed();
  }

  // One line per item; empty lines are dropped.
  setItems(id, text) {
    const items = String(text).split('\n').map((line) => line.trim()).filter(Boolean);
    const e = this.screen?.elements.find((x) => x.id === id);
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

  // Adds a pattern's group of components with its centre on a canvas point (the drop), or the screen's centre; selects the group.
  // One history entry named "Add pattern <name>".
  addPattern(patternId, at = null) {
    const size = this.screen?.size;
    const pattern = PATTERNS[patternId];
    if (!size || !pattern) return null;
    const pos = clampTo(size, centredAt(at ?? { x: size.w / 2, y: size.h / 2 }, pattern.w, pattern.h), pattern.w, pattern.h);
    const res = this.#apply(this.#editor.insertPattern(this.screenId, patternId, pos.x, pos.y));
    if (res?.ok) this.selected = res.ids;
    this.#ui.changed();
    return res?.ok ? res.ids : null;
  }

  #commit(d) {
    const id = this.screenId;
    if (d.kind === 'move') {
      const moves = Object.entries(d.preview).filter(([eid, to]) => to.x !== d.origins[eid].x || to.y !== d.origins[eid].y).map(([eid, to]) => ({ id: eid, x: to.x, y: to.y }));
      if (moves.length) this.#apply(moveMany(this.#editor, id, moves));
      return;
    }
    const to = d.preview[d.id];
    this.#apply(this.#editor.setElementRect(id, d.id, to));
  }

  #selectedElements() {
    const ids = new Set(this.selected);
    return (this.screen?.elements ?? []).filter((e) => ids.has(e.id));
  }

  #selectedElement() {
    return this.selected.length === 1 ? this.screen?.elements.find((e) => e.id === this.selected[0]) ?? null : null;
  }

  // Shows a refusal's reason; returns the result so callers can read ok.
  #apply(result) {
    if (result && result.ok === false) this.#ui.notify(result.reason);
    return result;
  }
}
