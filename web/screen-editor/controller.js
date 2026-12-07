// The screen editor's behaviour with no DOM: the open screen, the selection, drag to move and resize (drag.js), keys, property changes.
// Every change goes through the Editor, so it is recorded; a refusal's reason goes to ui.notify.
// The page feeds pointer positions in canvas units (page pixels divided by the scale) and, after each render, every
// element's measured box (setBoxes). ui: {changed(), notify(text)}.
import { COMPONENTS, SIZE_PRESETS, PATTERNS, ROOT_ID, flatten } from '/domain/screens/index.js';
import { fitScale } from '../wireframe/index.js';
import { elementProps, leadsTo, groupProps, sharedStyle, sharedUnit } from './props-model.js';
import { createClipboard } from './clipboard.js';
import { elementCommand } from './element-commands.js';
import { ScreenView, areaOf } from './viewport.js';
import { arrowCommandAll } from './drag.js';
import { CanvasPointer } from './pointer.js';
import { pathTo, parentContent } from './hits.js';
import { PaletteDrops } from './drops.js';

export class ScreenController {
  #editor;
  #selection;
  #ui;
  #getSize;
  #clipboard;
  #boxes = {};
  #pointer;
  #drops;
  #space = false; // Space held: a left press pans
  #view = new ScreenView(() => ({ screenId: this.screenId, size: this.screen?.size ?? null, area: areaOf(this.#getSize()), fit: this.screen ? fitScale(this.screen.size, this.#getSize()) : 1 }));
  selected = []; // the selected elements' ids, in the order picked; never the screen root

  // getSize() is the room the canvas has, in page pixels.
  constructor({ editor, selection, ui, getSize, clipboard = createClipboard() }) {
    this.#clipboard = clipboard;
    this.#editor = editor;
    this.#selection = selection;
    this.#ui = ui;
    this.#getSize = getSize;
    const host = {
      root: () => this.screen?.root ?? null,
      boxes: () => this.#boxes,
      scale: () => this.scale,
      selected: () => this.selected,
      select: (ids) => { this.selected = ids; },
      parentId: () => this.selectedId,
      run: (command) => this.#run(command),
      pan: (dx, dy) => this.#view.drag(dx, dy),
      apply: (result) => this.#apply(result),
      changed: () => this.#ui.changed(),
    };
    this.#pointer = new CanvasPointer(host);
    this.#drops = new PaletteDrops(host);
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

  // Selects one element of the open screen, or nothing with null (the layer tree's click); with `toggle` (Shift) the
  // element is added to the selection or taken out of it.
  select(id, { toggle = false } = {}) {
    const e = id ? this.#element(id) : null;
    if (toggle && e) this.selected = this.selected.includes(e.id) ? this.selected.filter((x) => x !== e.id) : [...this.selected, e.id];
    else this.selected = e ? [e.id] : [];
    this.#pointer.forget();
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
    const root = this.#pointer.preview(screen?.root ?? null);
    return {
      screens: this.screenNodes().map((n) => ({ id: n.id, name: n.name })),
      screenId: this.screenId,
      size: screen?.size ?? null,
      sizes: SIZE_PRESETS,
      scale: this.scale,
      zoom: { ...this.#view.view, percent: this.#view.percent },
      root,
      selected: [...this.selected],
      dragging: this.#pointer.dragging,
      cursor: this.#pointer.panning ? 'grabbing' : this.#space ? 'grab' : this.#pointer.cursor,
      props: this.properties(),
      layout: this.layout(),
    };
  }

  // What draws over the laid-out tree, from the measured boxes: the selection's corner handles and a relative drag's
  // insertion line ({x, y, w, h}, w or h 0) and a split drag's label ({x, y, text}). Every selected element has its handles.
  overlay() {
    return { handles: this.selected.map((id) => this.#boxes[id]).filter(Boolean), insertion: this.#pointer.insertion() || this.#drops.line, split: this.#pointer.splitLabel() };
  }

  // The properties panel's content for the selection; null when nothing is selected, the shared fields for several.
  properties() {
    if (this.selected.length > 1) return groupProps(this.#elements());
    const e = this.#element(this.selectedId);
    if (!e) return null;
    return elementProps(e, this.#boxes[e.id], leadsTo(this.#editor.state().flow, this.screenId, e));
  }

  // The layout section's content: the selection's style, or the screen root's with nothing selected.
  layout() {
    if (this.selected.length > 1) return { id: [...this.selected], ...sharedStyle(this.#elements()), ...sharedUnit(this.#elements()), isRoot: false };
    const e = this.#element(this.selectedId);
    const root = this.screen?.root;
    return e ? { id: e.id, style: e.style ?? {}, unit: e.unit ?? 'px', isRoot: false } : root ? { id: ROOT_ID, style: root.style ?? {}, isRoot: true } : null;
  }

  // One layout field committed: a partial style for the element, the root, or a list of ids (several selected); one
  // history entry, a refusal in the notice.
  setStyle(id, partial) {
    if (Array.isArray(id)) this.#apply(this.#editor.setElementsStyle(this.screenId, id.filter((x) => this.#element(x)), partial));
    else if (id === ROOT_ID || this.#element(id)) this.#apply(this.#editor.setElementStyle(this.screenId, id, partial));
    this.#ui.changed();
  }

  // The Unit field committed on one element or a list of ids: width and height convert from the measured boxes, one entry.
  setUnit(id, unit) {
    const root = this.screen?.root;
    const items = (Array.isArray(id) ? id : [id]).filter((x) => this.#element(x))
      .map((x) => ({ id: x, measure: { box: this.#boxes[x], parent: parentContent(root, this.#boxes, x) } }));
    if (items.length === 1) this.#apply(this.#editor.setElementUnit(this.screenId, items[0].id, unit, items[0].measure));
    else if (items.length) this.#apply(this.#editor.setElementsUnit(this.screenId, items, unit));
    this.#ui.changed();
  }

  selectScreen(id) {
    this.#selection.select(id);
    this.selected = [];
    this.#ui.changed();
  }

  // Drops a selected element that is gone (undo, a new flow, a deleted screen).
  onModelChanged() {
    this.selected = this.selected.filter((id) => this.#element(id));
    this.#ui.changed();
  }

  // The canvas press, move and release (pointer.js): select by level, double press, move and resize. A middle press, or
  // a left one while Space is held, pans by `page`, the pointer in page pixels. A press `beside` the screen only pans;
  // with `shift` a press toggles the element under it in the selection.
  pointerDown(p, time, { button = 0, page = null, beside = false, shift = false } = {}) {
    const pan = button === 1 || (button === 0 && this.#space);
    if (pan || (button === 0 && !beside)) this.#pointer.down(p, time, { pan, page, shift });
  }
  pointerMove(p, page = null) { this.#pointer.move(p, page); }
  pointerUp() { this.#pointer.up(); }

  // Space pressed or released (never while typing; the page checks): the cursor shows a pan is ready.
  space(held) {
    if (this.#space === held) return;
    this.#space = held;
    this.#ui.changed();
  }

  // Arrow keys nudge an absolute selection (Shift for 10) or move a relative one among its siblings; Delete removes it.
  // Returns true when the key was used.
  key(key, { shift = false } = {}) {
    const screen = this.screen;
    if (!this.#element(this.selectedId)) return false;
    const command = arrowCommandAll(screen.root, this.#boxes, this.#top(), key, shift);
    if (command !== undefined) { this.#run(command); this.#ui.changed(); return true; }
    if (key === 'Delete' || key === 'Backspace') { this.removeSelection(); return true; }
    return false;
  }

  // A menu or key command on the selection (see element-commands.js); each edit is one history entry.
  command(name, arg) {
    const root = this.screen?.root;
    if (!root) return;
    const id = arg?.id ?? this.selectedId;
    const ids = arg?.id ? [arg.id] : this.#top();
    const res = this.#apply(elementCommand(this.#editor, { screenId: this.screenId, root, id, ids, element: this.#element(id), clipboard: this.#clipboard }, name, arg));
    if (res?.ids) this.selected = [...res.ids];
    this.#ui.changed();
  }

  removeSelection() {
    const ids = this.#top();
    if (!ids.length) return;
    const res = ids.length === 1 ? this.#editor.removeElement(this.screenId, ids[0]) : this.#editor.removeElements(this.screenId, ids);
    if (this.#apply(res)?.ok) this.selected = [];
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
    return COMPONENTS[type] ? this.#drops.put(at, (to) => this.#editor.addElement(this.screenId, type, to)) : null;
  }

  // Adds a pattern the same way: one subtree, one history entry named "Add pattern <name>"; selects its root.
  addPattern(patternId, at = null) {
    return PATTERNS[patternId] ? this.#drops.put(at, (to) => this.#editor.insertPattern(this.screenId, patternId, to)) : null;
  }

  // A palette piece is being dragged over the canvas at p: the insertion line shows where a drop would land.
  dragOver(p) { this.#drops.over(p); }
  dragLeave() { this.#drops.leave(); }

  // An element of the open screen by id, never the root; null when it is not there.
  #element(id) {
    const root = this.screen?.root;
    return id && root ? flatten(root).find((e) => e.id === id) ?? null : null;
  }

  // The selected elements, in the order picked.
  #elements() { return this.selected.map((id) => this.#element(id)).filter(Boolean); }

  // The selected ids in tree order, without any inside another selected element: what delete, copy and duplicate take.
  #top() {
    const root = this.screen?.root;
    if (!root) return [];
    const chosen = new Set(this.selected);
    return flatten(root).filter((e) => chosen.has(e.id) && !pathTo(root, e.id).slice(0, -1).some((a) => chosen.has(a.id))).map((e) => e.id);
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
