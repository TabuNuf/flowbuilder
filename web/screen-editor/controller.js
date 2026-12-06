// The screen editor's behaviour with no DOM: the open screen, the selection, drag to move and resize (drag.js), keys, property changes.
// Every change goes through the Editor, so it is recorded; a refusal's reason goes to ui.notify.
// The page feeds pointer positions in canvas units (page pixels divided by the scale) and, after each render, every
// element's measured box (setBoxes). ui: {changed(), notify(text)}.
import { COMPONENTS, SIZE_PRESETS, PATTERNS, ROOT_ID, flatten } from '/domain/screens/index.js';
import { hitHandle } from './geometry.js';
import { fitScale } from '../wireframe/index.js';
import { pickAt, stepIn, dropTarget } from './hits.js';
import { elementProps, leadsTo } from './props-model.js';
import { createClipboard } from './clipboard.js';
import { elementCommand } from './element-commands.js';
import { ScreenView, areaOf } from './viewport.js';
import { startGesture, arrowCommand, previewTree } from './drag.js';

const THRESHOLD = 3; // page pixels a press must travel before it is a drag
const DOUBLE_MS = 500; // two presses on one element this close in time are a double press

// The page cannot use the browser's dblclick: every press redraws the canvas, so the pressed element is replaced and
// Chromium sends no click or dblclick. The controller counts presses itself, from their timestamps.

export class ScreenController {
  #editor;
  #selection;
  #ui;
  #getSize;
  #clipboard;
  #boxes = {};
  #press = null; // { start, moved, gesture } while the pointer is down
  #lastPress = null; // { id, p, time } of the last plain press on an element, for the double press
  #view = new ScreenView(() => ({ screenId: this.screenId, size: this.screen?.size ?? null, area: areaOf(this.#getSize()), fit: this.screen ? fitScale(this.screen.size, this.#getSize()) : 1 }));
  #paletteTarget = null; // the drop place under a palette drag, from dragOver
  selected = []; // the selected element's id, or empty; never the screen root

  // getSize() is the room the canvas has, in page pixels.
  constructor({ editor, selection, ui, getSize, clipboard = createClipboard() }) {
    this.#clipboard = clipboard;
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

  get view() { return this.#view; } // the pan and zoom (viewport.js); the page changes it and redraws
  get scale() { return this.screen ? this.#view.scale : 1; }

  get selectedId() { return this.selected[0] ?? null; }

  // Selects one element of the open screen, or nothing with null (the layer tree's click).
  select(id) {
    const e = id ? this.#element(id) : null;
    this.selected = e ? [e.id] : [];
    this.#lastPress = null;
    this.#ui.changed();
  }

  // The layer tree's row drag: one placeElement; a refusal (into its own descendant) goes to the notice.
  moveElement(id, parentId, index) {
    if (this.#element(id)) this.#apply(this.#editor.placeElement(this.screenId, id, parentId, index));
    this.#ui.changed();
  }

  // The boxes the page measured after its last render: id -> {x, y, w, h} in canvas units. Draws nothing.
  setBoxes(boxes) { this.#boxes = boxes ?? {}; }

  // What to draw: the open screen's tree, with a running move or resize shown, and the selection.
  snapshot() {
    const screen = this.screen;
    const d = this.#press;
    const root = screen && d?.moved && d.gesture ? previewTree(screen.root, this.selectedId, d.gesture.style()) : screen?.root ?? null;
    return {
      screens: this.screenNodes().map((n) => ({ id: n.id, name: n.name })),
      screenId: this.screenId,
      size: screen?.size ?? null,
      sizes: SIZE_PRESETS,
      scale: this.scale,
      zoom: { ...this.#view.view, percent: this.#view.percent },
      root,
      selected: [...this.selected],
      dragging: Boolean(this.#press?.moved),
      props: this.properties(),
      layout: this.layout(),
    };
  }

  // What draws over the laid-out tree, from the measured boxes: the selection's corner handles and a relative drag's
  // insertion line ({x, y, w, h}, w or h 0).
  overlay() {
    const d = this.#press;
    return { handles: this.#boxes[this.selectedId] ?? null, insertion: (d?.moved && d.gesture?.insertion()) || this.#paletteTarget?.line || null };
  }

  // The properties panel's content for the selection; null when nothing is selected.
  properties() {
    const e = this.#element(this.selectedId);
    if (!e) return null;
    return elementProps(e, this.#boxes[e.id], leadsTo(this.#editor.state().flow, this.screenId, e));
  }

  // The layout section's content: the selection's style, or the screen root's with nothing selected.
  layout() {
    const e = this.#element(this.selectedId);
    const root = this.screen?.root;
    return e ? { id: e.id, style: e.style ?? {}, isRoot: false } : root ? { id: ROOT_ID, style: root.style ?? {}, isRoot: true } : null;
  }

  // One layout field committed: a partial style for the element, or the root; one history entry, a refusal in the notice.
  setStyle(id, partial) {
    if (id === ROOT_ID || this.#element(id)) this.#apply(this.#editor.setElementStyle(this.screenId, id, partial));
    this.#ui.changed();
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

  // A press on a corner of the selection resizes it. Otherwise it selects by tree level (hits.js), a second press on the
  // same element within DOUBLE_MS steps one level in, and dragging moves what is then selected.
  // `time` is the event's timestamp in ms; without it a press never counts toward a double press.
  pointerDown(p, time) {
    const screen = this.screen;
    if (!screen) return;
    const box = this.#boxes[this.selectedId];
    const handle = box ? hitHandle(box, p.x, p.y, this.scale) : null;
    if (handle) {
      this.#lastPress = null;
      this.#press = { start: p, moved: false, gesture: startGesture(screen.root, this.#boxes, this.selectedId, handle) };
      this.#ui.changed();
      return;
    }
    const hit = pickAt(screen.root, this.#boxes, p, this.selectedId);
    const second = !!hit && this.#isSecondPress(hit, p, time);
    if (second) {
      this.selected = [stepIn(screen.root, this.#boxes, p, hit) ?? hit];
      this.#lastPress = null;
    } else {
      this.selected = hit ? [hit] : [];
      this.#lastPress = hit && time !== undefined ? { id: hit, p, time } : null;
    }
    this.#press = { start: p, moved: false, gesture: hit ? startGesture(screen.root, this.#boxes, this.selectedId) : null };
    this.#ui.changed();
  }

  #isSecondPress(id, p, time) {
    const last = this.#lastPress;
    return !!last && time !== undefined && last.id === id && time - last.time <= DOUBLE_MS
      && Math.hypot(p.x - last.p.x, p.y - last.p.y) * this.scale < THRESHOLD * 2;
  }

  pointerMove(p) {
    const d = this.#press;
    if (!d) return;
    const dx = p.x - d.start.x;
    const dy = p.y - d.start.y;
    if (!d.moved && Math.hypot(dx, dy) * this.scale < THRESHOLD) return;
    d.moved = true;
    d.gesture?.update(p, dx, dy);
    this.#ui.changed();
  }

  // Release runs the gesture's one command, if it changed anything.
  pointerUp() {
    const d = this.#press;
    this.#press = null;
    if (d?.moved) {
      this.#lastPress = null; // a drag is not the first half of a double press
      this.#run(d.gesture?.command());
    }
    this.#ui.changed();
  }

  // Arrow keys nudge an absolute selection (Shift for 10) or move a relative one among its siblings; Delete removes it.
  // Returns true when the key was used.
  key(key, { shift = false } = {}) {
    const screen = this.screen;
    if (!this.#element(this.selectedId)) return false;
    const command = arrowCommand(screen.root, this.#boxes, this.selectedId, key, shift);
    if (command !== undefined) { this.#run(command); this.#ui.changed(); return true; }
    if (key === 'Delete' || key === 'Backspace') { this.removeSelection(); return true; }
    return false;
  }

  // A menu or key command on the selection (see element-commands.js); each edit is one history entry.
  command(name, arg) {
    const root = this.screen?.root;
    if (!root) return;
    const id = arg?.id ?? this.selectedId;
    const res = this.#apply(elementCommand(this.#editor, { screenId: this.screenId, root, id, element: this.#element(id), clipboard: this.#clipboard }, name, arg));
    if (res?.ids) this.selected = [res.ids[0]];
    this.#ui.changed();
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

  // Adds a component at a canvas point (a drop: the insertion point under it) or, with no point, as the last child of the
  // selection or the root (a click); selects it.
  addComponent(type, at = null) {
    if (!COMPONENTS[type]) return null;
    return this.#putPiece(at, (to) => this.#editor.addElement(this.screenId, type, to));
  }

  // Adds a pattern the same way: one subtree, one history entry named "Add pattern <name>"; selects its root.
  addPattern(patternId, at = null) {
    if (!PATTERNS[patternId]) return null;
    return this.#putPiece(at, (to) => this.#editor.insertPattern(this.screenId, patternId, to));
  }

  // A palette piece is being dragged over the canvas at p: the insertion line shows where a drop would land.
  dragOver(p) {
    const root = this.screen?.root;
    this.#paletteTarget = root ? dropTarget(root, this.#boxes, p) : null;
    this.#ui.changed();
  }

  dragLeave() {
    if (!this.#paletteTarget) return;
    this.#paletteTarget = null;
    this.#ui.changed();
  }

  #putPiece(at, run) {
    const root = this.screen?.root;
    if (!root) return null;
    const to = (at && dropTarget(root, this.#boxes, at)) || { parentId: this.selectedId ?? root.id };
    this.#paletteTarget = null;
    const res = this.#apply(run({ parentId: to.parentId, index: to.index }));
    if (res?.ok) this.selected = [res.id];
    this.#ui.changed();
    return res?.ok ? res.id : null;
  }

  // An element of the open screen by id, never the root; null when it is not there.
  #element(id) {
    const root = this.screen?.root;
    return id && root ? flatten(root).find((e) => e.id === id) ?? null : null;
  }

  // Runs a gesture's or key's [method, ...args] on the open screen; null does nothing.
  #run(command) {
    if (!command) return;
    const [method, ...args] = command;
    this.#apply(this.#editor[method](this.screenId, ...args));
  }

  // Shows a refusal's reason; returns the result so callers can read ok.
  #apply(result) {
    if (result && result.ok === false) this.#ui.notify(result.reason);
    return result;
  }
}
