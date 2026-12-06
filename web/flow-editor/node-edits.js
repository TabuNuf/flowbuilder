// The flow canvas's named edits: add, rename, condition, checklist and link settings, and adding from a dropped link.
// Each is one Editor command, so one undo step; a refusal shows its reason through ui.notify.
import { toWorld, toScreen } from './viewport.js';
import { halfExtents, freeSpot } from './geometry.js';
import { nextExit, linkLabel, linkMid } from './links.js';
import { nextSets } from './properties.js';
import { colourCommand } from './colour-panel.js';
import { allowedTargets, FlowGraph } from '/domain/flow/index.js';

const TYPES = ['screen', 'action', 'condition'];
const TITLES = { screen: 'Screen', action: 'Action', condition: 'Condition', note: 'Note' };

export class NodeEdits {
  #editor;
  #ui;
  #view;
  #getSize;
  #apply;
  #select;
  #selectNode;

  // view(): the current view; apply(result): shows a refusal, returns the result; select(item): one selected item; selectNode(node): selects it.
  constructor({ editor, ui, view, getSize, apply, select, selectNode }) {
    this.#editor = editor;
    this.#ui = ui;
    this.#view = view;
    this.#getSize = getSize;
    this.#apply = apply;
    this.#select = select;
    this.#selectNode = selectNode;
  }

  #node(id) { return this.#editor.state().flow.nodes.find((n) => n.id === id); }

  // The toolbar: ask for a name where the node will land (the view centre), then add it.
  startAdd(type) {
    const { w, h } = this.#getSize();
    const view = this.#view();
    const c = toWorld(view, w / 2, h / 2);
    const { hw, hh } = halfExtents({ type });
    const spot = freeSpot(this.#editor.state().flow.nodes, Math.round(c.x), Math.round(c.y), { hw, hh });
    const at = toScreen(view, spot.x, spot.y);
    this.#ui.edit({
      x: at.x, y: at.y, width: hw * 2 * view.k, height: type === 'note' ? hh * 2 * view.k : 0, multiline: type === 'note', initial: '',
      placeholder: type === 'note' ? 'Write the note' : `Name this ${type}`, label: `${type === 'note' ? 'Text' : 'Name'} of the new ${type}`,
      commit: (text) => this.commitAdd(type, text, spot),
    });
  }

  // An empty name keeps the domain's default name for the type.
  commitAdd(type, text, spot) {
    const name = text.trim();
    const res = this.#apply(this.#editor.addNode(type, { x: spot.x, y: spot.y, ...(name ? { name } : {}) }));
    if (res?.ok) this.#selectNode({ id: res.id, type });
    this.#ui.changed();
  }

  // A link dropped on empty canvas at world point `at`: the popup lists the types the rules allow, or the reason none is.
  startDrop(fromId, at) {
    const flow = this.#editor.state().flow;
    const from = flow.nodes.find((n) => n.id === fromId);
    if (!from) return;
    const exit = nextExit(from, flow.links);
    const base = allowedTargets(flow, fromId);
    const types = [...base];
    // A note follows no link rule; ask the domain whether this node may link to one (a dry run on a copy).
    if (FlowGraph.fromJSON(flow).addLinkedNode(fromId, 'note', 0, 0, exit).ok) types.push('note');
    const reason = base.length ? '' : this.#reasonNone(fromId, exit);
    const items = types.map((type) => ({ id: type, label: TITLES[type] }));
    const screen = toScreen(this.#view(), at.x, at.y);
    this.#ui.drop(screen, { items, reason }, (type) => this.pickDrop(fromId, type, at, exit));
  }

  // The refusal of a dry try; the Editor records nothing for a refused command.
  #reasonNone(fromId, exit) {
    for (const type of TYPES) {
      const res = this.#editor.addLinkedNode(fromId, type, 0, 0, exit);
      if (res.ok === false) return res.reason;
    }
    return 'No node can be linked from here';
  }

  // Adds the picked type at the drop point, linked, then opens its name in place.
  pickDrop(fromId, type, at, exit) {
    const res = this.#apply(this.#editor.addLinkedNode(fromId, type, Math.round(at.x), Math.round(at.y), exit));
    if (!res?.ok) return;
    this.#selectNode({ id: res.id, type });
    this.#ui.changed();
    this.startRename(res.id);
  }

  startRename(id) {
    const node = this.#node(id);
    if (node) this.#edit(node, node.name, node.type === 'note' ? 'Note text' : 'Node name', (text) => this.commitRename(id, text));
  }

  // A condition node that tests its own name keeps doing so when renamed, in one history entry.
  commitRename(id, text) {
    const name = text.trim();
    const node = this.#node(id);
    if (!node || !name || name === node.name) return;
    if (node.type === 'condition' && node.condition === node.name) {
      this.#apply(this.#editor.renameConditionNode(id, name));
    } else {
      this.#apply(this.#editor.renameNode(id, name));
    }
  }

  startEditCondition(id) {
    const node = this.#node(id);
    if (node?.type === 'condition') this.#edit(node, node.condition, 'Condition name', (text) => this.commitCondition(id, text));
  }

  commitCondition(id, text) {
    const name = text.trim();
    const node = this.#node(id);
    if (node && name && name !== node.condition) this.#apply(this.#editor.setNodeCondition(id, name));
  }

  // One box of the action's checklist: the conditions it sets to true when clicked in play.
  toggleSet(actionId, name, checked) {
    const node = this.#node(actionId);
    if (node?.type !== 'action') return;
    this.#apply(this.#editor.setActionSets(actionId, nextSets(node.sets, name, checked)));
    this.#ui.changed();
  }

  // One setting of a link, or a flip, as one history entry.
  setLinkStyle(id, patch) {
    this.#apply(this.#editor.setLinkStyle(id, patch));
    this.#ui.changed();
  }

  // One Fill or Line colour (null for none) of a node, area or link as one history entry.
  setColour(kind, id, key, value) {
    const [method, ...args] = colourCommand(kind, id, key, value);
    this.#apply(this.#editor[method](...args));
    this.#ui.changed();
  }

  // A double press on a link: the label box opens at the line's middle; the commit is one setLinkStyle, an empty label clearing it.
  startLabel(id) {
    const flow = this.#editor.state().flow;
    const link = flow.links.find((l) => l.id === id);
    const from = flow.nodes.find((n) => n.id === link?.from);
    const to = flow.nodes.find((n) => n.id === link?.to);
    if (!from || !to) return;
    const at = toScreen(this.#view(), ...Object.values(linkMid(from, to, link, flow.links)));
    this.#ui.edit({
      x: at.x, y: at.y, width: 140, initial: linkLabel(link), label: 'Link label', placeholder: 'Label',
      commit: (text) => { if (text.trim() !== linkLabel(link)) this.setLinkStyle(id, { label: text.trim() }); },
    });
  }

  flipLink(id) {
    this.#apply(this.#editor.flipLink(id));
    this.#ui.changed();
  }

  // Swaps true and false on a condition's exits, as one history entry (links are removed and made again); the swapped link stays selected.
  swapExits(linkId) {
    const flow = this.#editor.state().flow;
    const link = flow.links.find((l) => l.id === linkId);
    if (flow.nodes.find((n) => n.id === link?.from)?.type !== 'condition') return;
    const res = this.#apply(this.#editor.swapExits(linkId));
    if (res?.ok) this.#select({ kind: 'link', id: res.picked });
    this.#ui.changed();
  }

  #edit(node, initial, label, commit) {
    const view = this.#view();
    const at = toScreen(view, node.x, node.y);
    const { hw, hh } = halfExtents(node);
    const note = node.type === 'note';
    this.#ui.edit({ x: at.x, y: at.y, width: hw * 2 * view.k, height: note ? hh * 2 * view.k : 0, multiline: note, initial, label, commit });
  }
}
