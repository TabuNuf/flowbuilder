// The flow canvas's behaviour with no DOM: pointer gestures, selection, linking and deleting. Naming and adding live in
// node-edits.js, areas in area-gestures.js, the drags it starts in node-gestures.js. The page feeds it pointer positions in canvas pixels; it changes the flow only
// through the Editor, so every change is recorded, and shows a refusal's reason through ui.notify. Selecting a screen tells
// `selection`, the screen the modes share. ui: {changed(), notify(text), edit(spec), menu(point, items, pick), drop(point, {items, reason}, pick)}.
import { toWorld, zoomAt, fitView } from './viewport.js';
import { wheelFactor, panBy } from '../viewport/index.js';
import { hitNode, hitHandle, hitResize } from './geometry.js';
import { hitLink } from './links.js';
import { contextItems } from './actions.js';
import { DoublePress } from './double-press.js';
import { NodeEdits } from './node-edits.js';
import { AreaGestures } from './area-gestures.js';
import { SelectionSet } from './selection-set.js';
import { LinkGestures } from './link-gestures.js';
import { buildSnapshot } from './snapshot.js';
import { Removals } from './removal.js';
import { NodeGestures } from './node-gestures.js';
import { shownFlow } from './hide-actions.js';

export class CanvasController {
  #editor;
  #selection;
  #ui;
  #getSize;
  #gestures;
  #presses = new DoublePress(); // the double-click counter, shared with the areas
  #edits;
  #areas;
  #links;
  #removals;
  #sel = new SelectionSet(); // nodes and areas, several at once; a link or one item is `selection`
  view;
  switches; // the session's toolbar switches: {hideActions, animate}

  constructor({ editor, selection, ui, getSize, view = { x: 0, y: 0, k: 1 }, switches = { hideActions: false, animate: true } }) {
    this.switches = switches;
    this.#editor = editor;
    this.#selection = selection;
    this.#ui = ui;
    this.#getSize = getSize;
    this.view = view;
    const apply = (result) => this.#apply(result);
    const select = (item) => { this.selection = item; };
    this.#edits = new NodeEdits({ editor, ui, view: () => this.view, getSize, apply, select, selectNode: (n) => this.#selectNode(n) });
    this.#areas = new AreaGestures({ editor, ui, view: () => this.view, select: (sel) => { this.selection = sel; }, apply, presses: this.#presses });
    this.#links = new LinkGestures({ editor, ui, view: () => this.view, apply, presses: this.#presses });
    this.#gestures = new NodeGestures({ editor, view: () => this.view, setView: (v) => { this.view = v; }, sel: this.#sel, apply, edits: this.#edits, presses: this.#presses, select, syncShared: () => this.#syncShared() });
    this.#removals = new Removals({ editor, shared: selection, ui, apply, areas: this.#areas, clear: () => { this.selection = null; } });
    const shared = editor.state().flow.nodes.find((n) => n.id === selection.get());
    if (shared) this.selection = { kind: 'node', id: shared.id };
  }

  // The one selected item, or null when nothing or several are selected (the properties panel follows this).
  get selection() { return this.#sel.single; }
  set selection(item) { if (item) this.#sel.set([item]); else this.#sel.clear(); }

  // What to draw: the flow with a drag shown where it would land.
  snapshot() {
    return buildSnapshot({ flow: this.#editor.state().flow, drag: this.#gestures.drag, areas: this.#areas, links: this.#links, sel: this.#sel, selection: this.selection, view: this.view, switches: this.switches });
  }

  // Flips a toolbar switch (Hide actions, Animate links); it lasts for the session and only changes how the canvas draws.
  toggleSwitch(name) {
    this.switches = { ...this.switches, [name]: !this.switches[name] };
    // What Hide actions hides can no longer be selected.
    if (name === 'hideActions' && this.switches.hideActions) {
      const flow = this.#shown();
      const has = (id) => flow.nodes.some((n) => n.id === id) || flow.links.some((l) => l.id === id) || (flow.areas ?? []).some((a) => a.id === id);
      this.#sel.prune((i) => has(i.id));
    }
    this.#ui.changed();
  }

  // The flow as drawn and hit: without actions and conditions while Hide actions is on.
  #shown() { return shownFlow(this.#editor.state().flow, this.switches.hideActions); }

  fit() {
    const { w, h } = this.#getSize();
    this.view = fitView(this.#shown().nodes, w, h);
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
    const flow = this.#shown();
    if (mods.pan) return this.#begin({ kind: 'pan', start: p, view: { ...this.view } });
    // The area and link handles of the selection come before the nodes.
    const sel = this.selection;
    if (this.#areas.pressEarly(p, w, sel?.kind === 'area' ? sel.id : null) || this.#links.pressEarly(p, w, sel?.kind === 'link' ? sel.id : null, time)) {
      this.#ui.changed();
      return;
    }
    const top = hitNode(flow.nodes, w.x, w.y);
    const grip = this.switches.hideActions ? null : hitHandle(flow.nodes, w.x, w.y, this.view.k); // no link starts on the map of screens
    const picked = this.selection?.kind === 'node' ? flow.nodes.find((n) => n.id === this.selection.id) : null;
    if (picked && hitResize(picked, w.x, w.y, this.view.k)) return this.#begin({ kind: 'resize', id: picked.id, start: p, size: null, moved: false });
    // A handle wins unless another node is drawn over it.
    if (grip && (!top || flow.nodes.indexOf(top) <= flow.nodes.indexOf(grip))) {
      this.#selectNode(grip);
      this.#gestures.start({ kind: 'link', from: grip.id, start: p, cursor: w, target: null, moved: false });
    } else if (top && mods.shift) {
      this.#sel.toggle({ kind: 'node', id: top.id });
      this.#syncShared();
      this.#gestures.start(null);
    } else if (top && this.#presses.second(top.id, p, time)) {
      this.#selectNode(top);
      this.#gestures.start({ kind: 'rename', id: top.id });
    } else if (top) {
      if (!this.#sel.has(top.id) || this.#sel.count < 2) this.#selectNode(top);
      this.#gestures.start({ kind: 'node', id: top.id, items: [...this.#sel.items], start: p, delta: { dx: 0, dy: 0 }, moved: false });
    } else {
      const link = hitLink(flow.nodes, flow.links, w.x, w.y, this.view.k);
      const title = link ? null : this.#areas.titleAt(w);
      if (title && mods.shift) {
        this.#sel.toggle({ kind: 'area', id: title.id });
        this.#gestures.start(null);
      } else if (!link && this.#areas.pressTitle(p, w, time)) {
        this.#ui.changed();
        return;
      } else if (link) {
        this.selection = { kind: 'link', id: link.id };
        // The second press of a double press opens the label edit on the release.
        this.#gestures.start(this.#links.pressLine(p, w, link, time) ? { kind: 'label', id: link.id } : null);
        this.#ui.changed();
        return;
      } else {
        this.#gestures.startBox(p, w, mods.shift);
      }
    }
    const d = this.#gestures.drag;
    if (d?.kind === 'node') this.#presses.note(d.id, p, time);
    else this.#presses.clear();
    this.#ui.changed();
  }

  // mods.free (Alt held) turns the grid snap off.
  pointerMove(p, mods = {}) {
    if (this.#areas.move(p, mods.free) || this.#links.move(p)) return;
    if (this.#gestures.move(p, mods.free)) this.#ui.changed();
  }

  pointerUp(p) {
    if (this.#areas.release() || this.#links.release()) return;
    const d = this.#gestures.release(p);
    this.#ui.changed();
    // On the release, not the press: the press's own focus change would close the box at once.
    if (d?.kind === 'rename') this.startRename(d.id);
    else if (d?.kind === 'label') this.startLabel(d.id);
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
    this.#sel.set(this.#shown().nodes.map((n) => ({ kind: 'node', id: n.id })));
    this.#syncShared();
    this.#ui.changed();
  }

  // Cmd-D: copies the selected nodes and areas (one Editor command) and selects the copies; nothing selected does nothing.
  duplicateSelection() {
    const items = this.#sel.items;
    const ids = (kind) => items.filter((i) => i.kind === kind).map((i) => i.id);
    if (!ids('node').length && !ids('area').length) return;
    const result = this.#apply(this.#editor.duplicateNodes(ids('node'), ids('area')));
    if (result?.ok) {
      this.#sel.set([...result.ids.map((id) => ({ kind: 'node', id })), ...(result.areaIds ?? []).map((id) => ({ kind: 'area', id }))]);
      this.#syncShared();
    }
    this.#ui.changed();
  }

  contextMenu(p) {
    const w = toWorld(this.view, p.x, p.y);
    const flow = this.#shown();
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
  startLabel(id) { this.#edits.startLabel(id); }
  setLinkStyle(id, patch) { this.#edits.setLinkStyle(id, patch); }
  flipLink(id) { this.#edits.flipLink(id); }
  setColour(kind, id, key, value) { this.#edits.setColour(kind, id, key, value); }

  removeSelection() {
    if (this.#sel.count) this.#removals.remove(this.#sel.items);
  }

  clearSelection() {
    this.selection = null;
    this.#ui.changed();
  }

  removeNode(id) { this.#removals.removeNode(id); }

  swapExits(linkId) { this.#edits.swapExits(linkId); }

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

  // Starts a drag that never counts toward a double-click.
  #begin(drag) { this.#gestures.start(drag); this.#presses.clear(); this.#ui.changed(); }

  // Shows a refusal's reason; returns the result so callers can read ok and the new id.
  #apply(result) {
    if (result && result.ok === false) this.#ui.notify(result.reason);
    return result;
  }
}
