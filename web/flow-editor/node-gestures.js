// The drags the controller starts on nodes and empty canvas, with no DOM: pan, selection box, resize, a link from a handle
// and a node move. It follows each drag and ends it in one Editor command on release; the controller decides which starts.
import { toWorld } from './viewport.js';
import { hitNode, dragSize, topLeft, snapDelta, nearestAnchor } from './geometry.js';
import { nextExit } from './links.js';
import { boxRect, touched, groupMove } from './group.js';

const THRESHOLD = 3; // pixels a press must travel before it is a drag

export class NodeGestures {
  #editor;
  #view;
  #setView;
  #sel;
  #apply;
  #edits;
  #presses;
  #select;
  #syncShared;
  #drag = null;

  // view()/setView(v): the canvas view; sel: the SelectionSet; select(item): one selected item; syncShared(): the shared screen follows.
  constructor({ editor, view, setView, sel, apply, edits, presses, select, syncShared }) {
    this.#editor = editor;
    this.#view = view;
    this.#setView = setView;
    this.#sel = sel;
    this.#apply = apply;
    this.#edits = edits;
    this.#presses = presses;
    this.#select = select;
    this.#syncShared = syncShared;
  }

  // The drag in progress, or null; the snapshot draws it.
  get drag() { return this.#drag; }
  start(drag) { this.#drag = drag; }

  // A press on empty canvas: a drag draws the selection box; `keep` (Shift) keeps the selected nodes and areas.
  startBox(p, w, keep) {
    const base = keep ? this.#sel.items.filter((i) => i.kind !== 'link') : [];
    this.#sel.set(base);
    this.#drag = { kind: 'box', start: p, from: w, to: w, base, moved: false };
  }

  #flow() { return this.#editor.state().flow; }

  // Follows the pointer; true when the drawing changed. mods.free (Alt held) turns the grid snap off.
  move(p, free) {
    const d = this.#drag;
    if (!d || d.kind === 'rename' || d.kind === 'label') return false;
    const dx = p.x - d.start.x;
    const dy = p.y - d.start.y;
    if (d.kind === 'pan') {
      this.#setView({ ...d.view, x: d.view.x + dx, y: d.view.y + dy });
      return true;
    }
    if (!d.moved && Math.hypot(dx, dy) < THRESHOLD) return false;
    d.moved = true;
    const view = this.#view();
    const at = toWorld(view, p.x, p.y);
    if (d.kind === 'box') {
      d.to = at;
      const flow = this.#flow();
      const inside = touched(flow.nodes, flow.areas ?? [], boxRect(d.from, d.to));
      this.#sel.set([...d.base, ...inside.filter((i) => !d.base.some((b) => b.id === i.id))]);
    } else if (d.kind === 'resize') {
      const node = this.#flow().nodes.find((n) => n.id === d.id);
      if (node) d.size = dragSize(node, at.x, at.y);
    } else if (d.kind === 'link') {
      d.cursor = at;
      const over = hitNode(this.#flow().nodes, at.x, at.y);
      d.target = over?.id ?? null;
      d.anchor = over ? nearestAnchor(over, at.x, at.y, view.k) : null;
    } else {
      const node = this.#flow().nodes.find((n) => n.id === d.id);
      d.delta = snapDelta(topLeft(node), dx / view.k, dy / view.k, free);
    }
    return true;
  }

  // Ends the drag with its one command and returns it, so the controller can open a rename on release.
  release(p) {
    const d = this.#drag;
    this.#drag = null;
    if (d?.kind === 'node' && d.moved) {
      this.#presses.clear(); // a drag is not the first half of a double-click
      const { dx, dy } = d.delta;
      const flow = this.#flow();
      const { moves, areaMoves, linkMoves } = groupMove(flow.nodes, flow.areas ?? [], d.items, dx, dy, flow.links);
      if (dx || dy) this.#apply(this.#editor.moveNodes(moves, areaMoves, linkMoves));
    }
    if (d?.kind === 'box') this.#syncShared();
    if (d?.kind === 'resize' && d.moved && d.size) this.#apply(this.#editor.resizeNode(d.id, d.size.w, d.size.h, d.size.x, d.size.y));
    if (d?.kind === 'link' && d.moved) {
      const at = p ? toWorld(this.#view(), p.x, p.y) : d.cursor;
      const target = hitNode(this.#flow().nodes, at.x, at.y);
      if (target?.id === d.from) { /* released on its own node: nothing to link */ }
      else if (target) this.#connect(d.from, target.id, nearestAnchor(target, at.x, at.y, this.#view().k));
      else if (p) this.#edits.startDrop(d.from, at);
    }
    return d;
  }

  // Makes a link from a handle drag, taking the condition's next free exit and the anchor it was released on, and selects it.
  #connect(fromId, toId, anchor) {
    const flow = this.#flow();
    const from = flow.nodes.find((n) => n.id === fromId);
    const res = this.#apply(this.#editor.addLink(fromId, toId, nextExit(from, flow.links), anchor));
    if (res?.ok) this.#select({ kind: 'link', id: res.id });
  }
}
