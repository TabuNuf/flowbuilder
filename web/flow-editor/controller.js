// The flow canvas's behaviour with no DOM: pointer gestures, selection, linking and deleting. Naming and adding live in
// node-edits.js, areas in area-gestures.js. The page feeds it pointer positions in canvas pixels; it changes the flow only
// through the Editor, so every change is recorded, and shows a refusal's reason through ui.notify. Selecting a screen tells
// `selection`, the screen the modes share. ui: {changed(), notify(text), edit(spec), menu(point, items, pick), drop(point, {items, reason}, pick)}.
import { toWorld, zoomAt, wheelFactor, fitView, panBy } from './viewport.js';
import { hitNode, hitHandle, hitResize, dragSize, handlePoint, topLeft, snapDelta } from './geometry.js';
import { hitLink, nextExit } from './links.js';
import { contextItems } from './actions.js';
import { DoublePress } from './double-press.js';
import { NodeEdits } from './node-edits.js';
import { AreaGestures } from './area-gestures.js';
import { SelectionSet } from './selection-set.js';
import { boxRect, touched, groupMove } from './group.js';
import { Removals } from './removal.js';

const THRESHOLD = 3; // pixels a press must travel before it is a drag

export class CanvasController {
  #editor;
  #selection;
  #ui;
  #getSize;
  #drag = null;
  #presses = new DoublePress(); // the double-click counter, shared with the areas
  #edits;
  #areas;
  #removals;
  #sel = new SelectionSet(); // nodes and areas, several at once; a link or one item is `selection`
  view;

  constructor({ editor, selection, ui, getSize, view = { x: 0, y: 0, k: 1 } }) {
    this.#editor = editor;
    this.#selection = selection;
    this.#ui = ui;
    this.#getSize = getSize;
    this.view = view;
    const apply = (result) => this.#apply(result);
    this.#edits = new NodeEdits({ editor, ui, view: () => this.view, getSize, apply, selectNode: (n) => this.#selectNode(n) });
    this.#areas = new AreaGestures({ editor, ui, view: () => this.view, select: (sel) => { this.selection = sel; }, apply, presses: this.#presses });
    this.#removals = new Removals({ editor, shared: selection, ui, apply, areas: this.#areas, clear: () => { this.selection = null; } });
    const shared = editor.state().flow.nodes.find((n) => n.id === selection.get());
    if (shared) this.selection = { kind: 'node', id: shared.id };
  }

  // The one selected item, or null when nothing or several are selected (the properties panel follows this).
  get selection() { return this.#sel.single; }
  set selection(item) { if (item) this.#sel.set([item]); else this.#sel.clear(); }

  // What to draw: the flow with a drag shown where it would land.
  snapshot() {
    const flow = this.#editor.state().flow;
    const d = this.#drag;
    const group = d?.kind === 'node' && d.moved ? groupMove(flow.nodes, flow.areas ?? [], d.items, d.delta.dx, d.delta.dy) : null;
    const to = new Map((group?.moves ?? []).map((m) => [m.id, m]));
    const shifted = new Map((group?.areaMoves ?? []).map((m) => [m.id, m]));
    const moved = flow.nodes.map((n) => {
      if (to.has(n.id)) return { ...n, x: to.get(n.id).x, y: to.get(n.id).y };
      if (d?.kind === 'resize' && d.moved && d.id === n.id) return { ...n, ...d.size };
      return n;
    });
    const placed = (flow.areas ?? []).map((a) => (shifted.has(a.id) ? { ...a, x: a.x + shifted.get(a.id).dx, y: a.y + shifted.get(a.id).dy } : a));
    const { areas, nodes } = this.#areas.preview(placed, moved);
    const draft = d?.kind === 'link' && d.moved ? { from: handlePoint(nodes.find((n) => n.id === d.from)), to: d.cursor, target: d.target } : null;
    const box = d?.kind === 'box' && d.moved ? boxRect(d.from, d.to) : null;
    return { nodes, areas, links: flow.links, startScreenId: flow.startScreenId, selection: this.selection, selectedIds: this.#sel.ids(), count: this.#sel.count, box, view: this.view, draft, drawing: this.#areas.armed };
  }

  fit() {
    const { w, h } = this.#getSize();
    this.view = fitView(this.#editor.state().flow.nodes, w, h);
    this.#ui.changed();
  }

  // Drops a selection whose node is gone (undo, a new flow).
  onModelChanged() {
    const flow = this.#editor.state().flow;
    const has = (id) => flow.nodes.some((n) => n.id === id) || flow.links.some((l) => l.id === id) || (flow.areas ?? []).some((a) => a.id === id);
    this.#sel.prune((i) => has(i.id));
  }

  // `time` is the event's timestamp in ms; without it a press never counts toward a double-click.
  pointerDown(p, time, mods = {}) {
    const w = toWorld(this.view, p.x, p.y);
    const flow = this.#editor.state().flow;
    if (mods.pan) {
      this.#drag = { kind: 'pan', start: p, view: { ...this.view } };
      this.#presses.clear();
      this.#ui.changed();
      return;
    }
    if (this.#areas.pressEarly(p, w, this.selection?.kind === 'area' ? this.selection.id : null)) {
      this.#ui.changed();
      return;
    }
    const top = hitNode(flow.nodes, w.x, w.y);
    const grip = hitHandle(flow.nodes, w.x, w.y, this.view.k);
    const picked = this.selection?.kind === 'node' ? flow.nodes.find((n) => n.id === this.selection.id) : null;
    if (picked && hitResize(picked, w.x, w.y, this.view.k)) {
      this.#drag = { kind: 'resize', id: picked.id, start: p, size: null, moved: false };
      this.#presses.clear();
      this.#ui.changed();
      return;
    }
    // A handle wins unless another node is drawn over it.
    if (grip && (!top || flow.nodes.indexOf(top) <= flow.nodes.indexOf(grip))) {
      this.#selectNode(grip);
      this.#drag = { kind: 'link', from: grip.id, start: p, cursor: w, target: null, moved: false };
    } else if (top && mods.shift) {
      this.#sel.toggle({ kind: 'node', id: top.id });
      this.#syncShared();
      this.#drag = null;
    } else if (top && this.#presses.second(top.id, p, time)) {
      this.#selectNode(top);
      this.#drag = { kind: 'rename', id: top.id };
    } else if (top) {
      if (!this.#sel.has(top.id) || this.#sel.count < 2) this.#selectNode(top);
      this.#drag = { kind: 'node', id: top.id, items: [...this.#sel.items], start: p, delta: { dx: 0, dy: 0 }, moved: false };
    } else {
      const link = hitLink(flow.nodes, flow.links, w.x, w.y, this.view.k);
      const title = link ? null : this.#areas.titleAt(w);
      if (title && mods.shift) {
        this.#sel.toggle({ kind: 'area', id: title.id });
        this.#drag = null;
      } else if (!link && this.#areas.pressTitle(p, w, time)) {
        this.#ui.changed();
        return;
      } else if (link) {
        this.selection = { kind: 'link', id: link.id };
        this.#drag = null;
      } else {
        // Empty canvas: a drag draws the selection box; Shift keeps what is selected.
        const base = mods.shift ? this.#sel.items.filter((i) => i.kind !== 'link') : [];
        this.#sel.set(base);
        this.#drag = { kind: 'box', start: p, from: w, to: w, base, moved: false };
      }
    }
    const d = this.#drag;
    if (d?.kind === 'node') this.#presses.note(d.id, p, time);
    else this.#presses.clear();
    this.#ui.changed();
  }

  // mods.free (Alt held) turns the grid snap off.
  pointerMove(p, mods = {}) {
    if (this.#areas.move(p, mods.free)) return;
    const d = this.#drag;
    if (!d) return;
    const dx = p.x - d.start.x;
    const dy = p.y - d.start.y;
    if (d.kind === 'pan') {
      this.view = { ...d.view, x: d.view.x + dx, y: d.view.y + dy };
    } else if (d.kind === 'box') {
      if (!d.moved && Math.hypot(dx, dy) < THRESHOLD) return;
      d.moved = true;
      d.to = toWorld(this.view, p.x, p.y);
      const flow = this.#editor.state().flow;
      const inside = touched(flow.nodes, flow.areas ?? [], boxRect(d.from, d.to));
      this.#sel.set([...d.base, ...inside.filter((i) => !d.base.some((b) => b.id === i.id))]);
    } else if (d.kind === 'resize') {
      if (!d.moved && Math.hypot(dx, dy) < THRESHOLD) return;
      d.moved = true;
      const node = this.#editor.state().flow.nodes.find((n) => n.id === d.id);
      const at = toWorld(this.view, p.x, p.y);
      if (node) d.size = dragSize(node, at.x, at.y);
    } else if (d.kind === 'link') {
      if (!d.moved && Math.hypot(dx, dy) < THRESHOLD) return;
      d.moved = true;
      d.cursor = toWorld(this.view, p.x, p.y);
      d.target = hitNode(this.#editor.state().flow.nodes, d.cursor.x, d.cursor.y)?.id ?? null;
    } else {
      if (!d.moved && Math.hypot(dx, dy) < THRESHOLD) return;
      d.moved = true;
      const node = this.#editor.state().flow.nodes.find((n) => n.id === d.id);
      d.delta = snapDelta(topLeft(node), dx / this.view.k, dy / this.view.k, mods.free);
    }
    this.#ui.changed();
  }

  pointerUp(p) {
    if (this.#areas.release()) return;
    const d = this.#drag;
    this.#drag = null;
    if (d?.kind === 'node' && d.moved) {
      this.#presses.clear(); // a drag is not the first half of a double-click
      const { dx, dy } = d.delta;
      const flow = this.#editor.state().flow;
      const { moves, areaMoves } = groupMove(flow.nodes, flow.areas ?? [], d.items, dx, dy);
      if (dx || dy) this.#apply(this.#editor.moveNodes(moves, areaMoves));
    }
    if (d?.kind === 'box') this.#syncShared();
    if (d?.kind === 'resize' && d.moved && d.size) this.#apply(this.#editor.resizeNode(d.id, d.size.w, d.size.h, d.size.x, d.size.y));
    if (d?.kind === 'link' && d.moved) {
      const at = p ? toWorld(this.view, p.x, p.y) : d.cursor;
      const target = hitNode(this.#editor.state().flow.nodes, at.x, at.y);
      if (target?.id === d.from) { /* released on its own node: nothing to link */ }
      else if (target) this.#connect(d.from, target.id);
      else if (p) this.#edits.startDrop(d.from, at);
    }
    this.#ui.changed();
    // On the release, not the press: the press's own focus change would close the box at once.
    if (d?.kind === 'rename') this.startRename(d.id);
  }

  // The wheel pans; with `zoom` (Cmd or a pinch) it zooms around the pointer.
  wheel(p, deltaY, { zoom = false, deltaX = 0 } = {}) {
    this.view = zoom ? zoomAt(this.view, p.x, p.y, wheelFactor(deltaY)) : panBy(this.view, -deltaX, -deltaY);
    this.#ui.changed();
  }

  // Cmd-= and Cmd--: a factor around the view centre; Cmd-0: 'fit'.
  zoomStep(step) {
    if (step === 'fit') return this.fit();
    const { w, h } = this.#getSize();
    this.view = zoomAt(this.view, w / 2, h / 2, step);
    this.#ui.changed();
  }

  selectAll() {
    this.#sel.set(this.#editor.state().flow.nodes.map((n) => ({ kind: 'node', id: n.id })));
    this.#syncShared();
    this.#ui.changed();
  }

  contextMenu(p) {
    const w = toWorld(this.view, p.x, p.y);
    const flow = this.#editor.state().flow;
    const node = hitNode(flow.nodes, w.x, w.y);
    const link = node ? null : hitLink(flow.nodes, flow.links, w.x, w.y, this.view.k);
    const area = node || link ? null : this.#areas.titleAt(w);
    if (!node && !link && !area) return;
    const target = node ? { kind: 'node', id: node.id } : link ? { kind: 'link', id: link.id } : { kind: 'area', id: area.id };
    if (node) this.#selectNode(node);
    else this.selection = target;
    this.#ui.changed();
    this.#ui.menu(p, contextItems(flow, target), (action) => this.runAction(action, target));
  }

  runAction(action, target) {
    if (action === 'start') this.#apply(this.#editor.setStartScreen(target.id));
    else if (action === 'rename') target.kind === 'area' ? this.#areas.startRename(target.id) : this.startRename(target.id);
    else if (action === 'condition') this.startEditCondition(target.id);
    else if (action === 'swap') this.swapExits(target.id);
    else if (action === 'delete') this.#removals.remove([target]);
  }

  startArea() { this.#areas.arm(); }
  startAdd(type) { this.#edits.startAdd(type); }
  commitAdd(type, text, spot) { this.#edits.commitAdd(type, text, spot); }
  startRename(id) { this.#edits.startRename(id); }
  commitRename(id, text) { this.#edits.commitRename(id, text); }
  startEditCondition(id) { this.#edits.startEditCondition(id); }
  commitCondition(id, text) { this.#edits.commitCondition(id, text); }
  toggleSet(actionId, name, checked) { this.#edits.toggleSet(actionId, name, checked); }
  setLinkStyle(id, patch) { this.#edits.setLinkStyle(id, patch); }
  flipLink(id) { this.#edits.flipLink(id); }

  removeSelection() {
    if (this.#sel.count) this.#removals.remove(this.#sel.items);
  }

  removeNode(id) { this.#removals.removeNode(id); }

  // Swaps true and false on a condition's exits, as one history entry (links are removed and made again).
  swapExits(linkId) {
    const flow = this.#editor.state().flow;
    const link = flow.links.find((l) => l.id === linkId);
    const cond = link && flow.nodes.find((n) => n.id === link.from);
    if (!cond || cond.type !== 'condition') return;
    const res = this.#apply(this.#editor.swapExits(linkId));
    if (res?.ok) this.selection = { kind: 'link', id: res.picked };
    this.#ui.changed();
  }

  // Makes a link from a handle drag, taking the condition's next free exit, and selects it.
  #connect(fromId, toId) {
    const flow = this.#editor.state().flow;
    const from = flow.nodes.find((n) => n.id === fromId);
    const res = this.#apply(this.#editor.addLink(fromId, toId, nextExit(from, flow.links)));
    if (res?.ok) this.selection = { kind: 'link', id: res.id };
  }

  // The screen the modes share follows a single selected screen; other selections leave it be.
  #syncShared() {
    const one = this.#sel.single;
    const node = one?.kind === 'node' && this.#editor.state().flow.nodes.find((n) => n.id === one.id);
    if (node?.type === 'screen') this.#selection.select(node.id);
  }

  #selectNode(node) {
    this.selection = { kind: 'node', id: node.id };
    if (node.type === 'screen') this.#selection.select(node.id);
  }

  // Shows a refusal's reason; returns the result so callers can read ok and the new id.
  #apply(result) {
    if (result && result.ok === false) this.#ui.notify(result.reason);
    return result;
  }
}
