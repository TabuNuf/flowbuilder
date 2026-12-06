// The flow canvas's behaviour with no DOM: pointer gestures, selection, linking and deleting. Naming and adding live in
// node-edits.js, areas in area-gestures.js. The page feeds it pointer positions in canvas pixels; it changes the flow only
// through the Editor, so every change is recorded, and shows a refusal's reason through ui.notify. Selecting a screen tells
// `selection`, the screen the modes share. ui: {changed(), notify(text), edit(spec), menu(point, items, pick), drop(point, {items, reason}, pick)}.
import { toWorld, zoomAt, wheelFactor, fitView } from './viewport.js';
import { hitNode, hitHandle, hitResize, dragSize, handlePoint } from './geometry.js';
import { hitLink, nextExit } from './links.js';
import { contextItems } from './actions.js';
import { DoublePress } from './double-press.js';
import { NodeEdits } from './node-edits.js';
import { AreaGestures } from './area-gestures.js';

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
  view;
  selection = null;

  constructor({ editor, selection, ui, getSize, view = { x: 0, y: 0, k: 1 } }) {
    this.#editor = editor;
    this.#selection = selection;
    this.#ui = ui;
    this.#getSize = getSize;
    this.view = view;
    const apply = (result) => this.#apply(result);
    this.#edits = new NodeEdits({ editor, ui, view: () => this.view, getSize, apply, selectNode: (n) => this.#selectNode(n) });
    this.#areas = new AreaGestures({ editor, ui, view: () => this.view, select: (sel) => { this.selection = sel; }, apply, presses: this.#presses });
    const shared = editor.state().flow.nodes.find((n) => n.id === selection.get());
    if (shared) this.selection = { kind: 'node', id: shared.id };
  }

  // What to draw: the flow with a node being dragged shown where it would land.
  snapshot() {
    const flow = this.#editor.state().flow;
    const d = this.#drag;
    const moved = flow.nodes.map((n) => {
      if (d?.kind === 'node' && d.moved && d.id === n.id) return { ...n, ...d.pos };
      if (d?.kind === 'resize' && d.moved && d.id === n.id) return { ...n, ...d.size };
      return n;
    });
    const { areas, nodes } = this.#areas.preview(flow.areas ?? [], moved);
    const draft = d?.kind === 'link' && d.moved ? { from: handlePoint(nodes.find((n) => n.id === d.from)), to: d.cursor, target: d.target } : null;
    return { nodes, areas, links: flow.links, startScreenId: flow.startScreenId, selection: this.selection, view: this.view, draft, drawing: this.#areas.armed };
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
    if (this.selection && !has(this.selection.id)) this.selection = null;
  }

  // `time` is the event's timestamp in ms; without it a press never counts toward a double-click.
  pointerDown(p, time) {
    const w = toWorld(this.view, p.x, p.y);
    const flow = this.#editor.state().flow;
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
    } else if (top && this.#presses.second(top.id, p, time)) {
      this.#selectNode(top);
      this.#drag = { kind: 'rename', id: top.id };
    } else if (top) {
      this.#selectNode(top);
      this.#drag = { kind: 'node', id: top.id, start: p, origin: { x: top.x, y: top.y }, pos: { x: top.x, y: top.y }, moved: false };
    } else {
      const link = hitLink(flow.nodes, flow.links, w.x, w.y, this.view.k);
      if (!link && this.#areas.pressTitle(p, w, time)) {
        this.#ui.changed();
        return;
      }
      this.selection = link ? { kind: 'link', id: link.id } : null;
      this.#drag = link ? null : { kind: 'pan', start: p, view: { ...this.view } };
    }
    const d = this.#drag;
    if (d?.kind === 'node') this.#presses.note(d.id, p, time);
    else this.#presses.clear();
    this.#ui.changed();
  }

  pointerMove(p) {
    if (this.#areas.move(p)) return;
    const d = this.#drag;
    if (!d) return;
    const dx = p.x - d.start.x;
    const dy = p.y - d.start.y;
    if (d.kind === 'pan') {
      this.view = { ...d.view, x: d.view.x + dx, y: d.view.y + dy };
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
      d.pos = { x: Math.round(d.origin.x + dx / this.view.k), y: Math.round(d.origin.y + dy / this.view.k) };
    }
    this.#ui.changed();
  }

  pointerUp(p) {
    if (this.#areas.release()) return;
    const d = this.#drag;
    this.#drag = null;
    if (d?.kind === 'node' && d.moved) {
      this.#presses.clear(); // a drag is not the first half of a double-click
      this.#apply(this.#editor.moveNode(d.id, d.pos.x, d.pos.y));
    }
    if (d?.kind === 'resize' && d.moved && d.size) this.#apply(this.#editor.resizeNode(d.id, d.size.w, d.size.h, d.size.x, d.size.y));
    if (d?.kind === 'link' && d.moved) {
      const at = p ? toWorld(this.view, p.x, p.y) : d.cursor;
      const target = hitNode(this.#editor.state().flow.nodes, at.x, at.y);
      if (target) this.#connect(d.from, target.id);
      else if (p) this.#edits.startDrop(d.from, at);
    }
    this.#ui.changed();
    // On the release, not the press: the press's own focus change would close the box at once.
    if (d?.kind === 'rename') this.startRename(d.id);
  }

  wheel(p, deltaY) {
    this.view = zoomAt(this.view, p.x, p.y, wheelFactor(deltaY));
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
    else if (action === 'delete') this.#remove(target);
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
    if (this.selection) this.#remove(this.selection);
  }

  #remove(target) {
    if (target.kind === 'area') {
      if (this.#areas.remove(target.id)?.ok) this.selection = null;
      this.#ui.changed();
    } else if (target.kind === 'link') {
      if (this.#apply(this.#editor.removeLink(target.id))?.ok) this.selection = null;
      this.#ui.changed();
    } else {
      this.removeNode(target.id);
    }
  }

  removeNode(id) {
    const node = this.#editor.state().flow.nodes.find((n) => n.id === id);
    if (!node) return;
    const res = this.#apply(this.#editor.removeNode(id));
    if (res?.ok) {
      this.selection = null;
      if (this.#selection.get() === id) this.#selection.select(null);
      if (node.type === 'screen') this.#ui.notify(`"${node.name}" is in the bin`);
    }
    this.#ui.changed();
  }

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
