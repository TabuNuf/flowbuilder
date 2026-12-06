// The flow canvas's named edits: add, rename, condition, checklist and link settings, and adding from a dropped link.
// Each is one Editor command, so one undo step; a refusal shows its reason through ui.notify.
import { toWorld, toScreen } from './viewport.js';
import { halfExtents, freeSpot } from './geometry.js';
import { nextExit } from './links.js';
import { nextSets } from './properties.js';
import { allowedTargets } from '/domain/flow/index.js';

const TYPES = ['screen', 'action', 'condition'];
const TITLES = { screen: 'Screen', action: 'Action', condition: 'Condition' };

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
    const spot = freeSpot(this.#editor.state().flow.nodes, Math.round(c.x), Math.round(c.y));
    const at = toScreen(view, spot.x, spot.y);
    this.#ui.edit({
      x: at.x, y: at.y, width: halfExtents({ type }).hw * 2 * view.k, initial: '',
      placeholder: `Name this ${type}`, label: `Name of the new ${type}`,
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
    const types = allowedTargets(flow, fromId);
    const reason = types.length ? '' : this.#reasonNone(fromId, exit);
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
    if (node) this.#edit(node, node.name, 'Node name', (text) => this.commitRename(id, text));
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
    this.#ui.edit({ x: at.x, y: at.y, width: halfExtents(node).hw * 2 * view.k, initial, label, commit });
  }
}
