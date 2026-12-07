// The flow model: screens, actions and conditions joined by links, notes linked to anything, with the link rules in one place.
// Every method that can be refused returns {ok: false, reason}; success returns {ok: true, ...}.
export { checkFlowFileName } from './filename.js';
export { next, startScreenId, screenArrows } from './navigate.js';
export { conditionEntries } from './conditions.js';
export { LINE_STYLES, WEIGHTS, MIN_SCREEN, MIN_ACTION, MIN_CONDITION, MIN_NOTE, linkText } from './linkrules.js';
export { MIN_AREA } from './areas.js';
import { ConditionValues } from './conditions.js';
import { actionScreenOf, checkLink } from './linkrules.js';
import { Areas } from './areas.js';
import { LinkList } from './links.js';
import { applyColours } from './colours.js';
export { cleanColour } from './colours.js';
import { TYPES, makeNode, copiedNode, applyName, applyMove, applyResize, applyCondition, applySets, checkNodes } from './nodes.js';

const refuse = (reason) => ({ ok: false, reason });
const copy = (value) => JSON.parse(JSON.stringify(value));

export class FlowGraph {
  #seq = 0;
  #nodes = [];
  #links = new LinkList();
  #bin = [];
  #conditions = new ConditionValues();
  #startScreenId = null;
  #areas = new Areas();

  get startScreenId() { return this.#startScreenId; }

  nodes() { return copy(this.#nodes); }
  links() { return this.#links.list(); }
  bin() { return copy(this.#bin); }
  areas() { return this.#areas.list(); }
  node(id) { const n = this.#find(id); return n ? copy(n) : null; }
  link(id) { return this.#links.get(id); }
  outgoing(id) { return this.#links.outgoing(id); }
  incoming(id) { return this.#links.incoming(id); }

  // The actions that leave a screen, in the order they were linked.
  screenActions(screenId) {
    const ids = this.#links.raw().filter((l) => l.from === screenId).map((l) => l.to);
    return copy(ids.map((id) => this.#find(id)).filter((n) => n && n.type === 'action'));
  }

  // The screen an action sits on, or null while it is not linked from one.
  actionScreenId(actionId) { return actionScreenOf(this.#nodes, this.#links.raw(), actionId); }

  // Every condition name used by a condition node or an action, with its current value.
  conditionList() {
    return this.#conditions.list(this.#nodes);
  }

  addNode(type, props) {
    const made = makeNode(type, this.#seq + 1, props);
    if (!made.ok) return made;
    const node = made.node;
    this.#seq++;
    this.#nodes.push(node);
    if (type === 'screen' && this.#startScreenId === null) this.#startScreenId = node.id;
    this.#syncConditions();
    return { ok: true, id: node.id };
  }

  // A copy of a node with a new id, shifted by dx, dy; its links are the caller's to copy.
  copyNode(id, dx, dy) {
    const node = this.#find(id);
    if (!node) return refuse('No such node');
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return refuse('A move needs two numbers');
    const made = copiedNode(node, ++this.#seq, dx, dy);
    this.#nodes.push(made);
    return { ok: true, id: made.id };
  }

  renameNode(id, name) { return this.#onNode(id, (node) => applyName(node, name)); }

  moveNode(id, x, y) { return this.#onNode(id, (node) => applyMove(node, x, y)); }

  // Any node's own size: a screen at least MIN_SCREEN, a condition at least MIN_CONDITION, an action a circle (w equals h) of at least MIN_ACTION.
  // `x` and `y` (the new centre) are optional, so a resize that keeps a corner in place is one change.
  resizeNode(id, w, h, x, y) { return this.#onNode(id, (node) => applyResize(node, w, h, x, y)); }

  // A node's fill and line colours (#rrggbb, null clears); see applyColours.
  setNodeColors(id, colours) { return this.#onNode(id, (node) => applyColours(node, colours)); }

  // Which condition a condition node tests.
  setNodeCondition(id, name) { return this.#withConditions(applyCondition(this.#find(id), name)); }

  // The conditions an action turns true when clicked in play.
  setActionSets(id, names) { return this.#withConditions(applySets(this.#find(id), names)); }

  setCondition(name, value) {
    return this.#conditions.set(this.#nodes, name, value);
  }

  // Forgets a condition name that no node uses any more, with its value.
  removeCondition(name) {
    return this.#conditions.remove(this.#nodes, name);
  }

  setStartScreen(id) {
    if (this.#find(id)?.type !== 'screen') return refuse('The start must be a screen');
    this.#startScreenId = id;
    return { ok: true };
  }

  addLink(from, to, exit) {
    const checked = this.#links.check(this.#nodes, from, to, exit);
    return checked.ok ? this.#links.add(`l${++this.#seq}`, this.#nodes, from, to, exit) : checked;
  }

  // The anchor (0 to 7, or null for free) a link's "from" or "to" end attaches to.
  setLinkAnchor(id, end, anchor) { return this.#links.setAnchor(id, end, anchor); }

  // Direction, line, weight, label, animate and colour of a link; see applyLinkStyle.
  setLinkStyle(id, style) { return this.#links.setStyle(id, style); }

  // The bend points of a link, [{x, y}] in world units; see applyLinkPoints.
  setLinkPoints(id, points) { return this.#links.setPoints(id, points); }

  // Reverses a link in place (same id and style); refused, and left as it was, when the reversed link breaks a rule.
  flipLink(id) { return this.#links.flip(id, this.#nodes); }

  // Moves one end ("from" or "to") of a link to another node under the link rules; the bend points and style stay.
  reconnectLink(id, end, nodeId) { return this.#links.reconnect(id, this.#nodes, end, nodeId); }

  // Adds a node at x, y and links it from `fromId` in one step; nothing is added when the link is refused.
  addLinkedNode(fromId, type, x, y, exit) {
    if (!TYPES.includes(type)) return refuse(`Unknown node type: ${type}`);
    const checked = checkLink([...this.#nodes, { id: '', type }], this.#links.raw(), fromId, '', exit);
    if (!checked.ok) return checked;
    const added = this.addNode(type, { x, y });
    return { ok: true, id: added.id, linkId: this.addLink(fromId, added.id, exit).id };
  }

  addArea(props) { return this.#areas.add(`r${++this.#seq}`, props); }
  renameArea(id, name) { return this.#areas.rename(id, name); }
  resizeArea(id, w, h) { return this.#areas.resize(id, w, h); }
  removeArea(id) { return this.#areas.remove(id); }
  setAreaColors(id, colours) { return this.#areas.setColours(id, colours); }
  copyArea(id, dx, dy) { return this.#areas.copy(id, `r${++this.#seq}`, dx, dy); }

  // Moves an area and every node whose centre is inside it before the move.
  moveArea(id, dx, dy) { return this.#areas.move(id, dx, dy, this.#nodes); }

  // Moves an area alone: its nodes are moved by the caller (a selection that holds both).
  shiftArea(id, dx, dy) { return this.#areas.move(id, dx, dy, []); }

  removeLink(id) { return this.#links.remove(id); }

  // Removes a node and its links. A screen goes to the bin with its actions and the layout passed in.
  removeNode(id, layout = null) {
    const node = this.#find(id);
    if (!node) return refuse('No such node');
    if (node.type !== 'screen') {
      this.#drop([id]);
      this.#syncConditions();
      return { ok: true };
    }
    const actionIds = this.screenActions(id).map((a) => a.id);
    const ids = [id, ...actionIds];
    const entry = {
      id: `b${++this.#seq}`,
      screen: copy(node),
      actions: actionIds.map((a) => copy(this.#find(a))),
      links: this.#links.touching(ids),
      layout: layout === null ? null : copy(layout),
    };
    this.#drop(ids);
    this.#bin.push(entry);
    if (this.#startScreenId === id) this.#startScreenId = this.#nodes.find((n) => n.type === 'screen')?.id ?? null;
    this.#syncConditions();
    return { ok: true, binId: entry.id };
  }

  // Puts a binned screen and its actions back; links to nodes that are gone, or that now break a rule, are dropped.
  restore(binId) {
    const at = this.#bin.findIndex((b) => b.id === binId);
    if (at < 0) return refuse('Nothing in the bin with that id');
    const [entry] = this.#bin.splice(at, 1);
    this.#nodes.push(entry.screen, ...entry.actions);
    if (this.#startScreenId === null) this.#startScreenId = entry.screen.id;
    const dropped = this.#links.restore(entry.links, this.#nodes);
    this.#syncConditions();
    return { ok: true, screenId: entry.screen.id, layout: entry.layout, droppedLinks: dropped };
  }

  toJSON() {
    return copy({
      version: 1,
      seq: this.#seq,
      startScreenId: this.#startScreenId,
      nodes: this.#nodes,
      links: this.#links.raw(),
      conditions: this.#conditions.toJSON(),
      bin: this.#bin,
      ...(this.#areas.list().length ? { areas: this.#areas.list() } : {}),
    });
  }

  static fromJSON(data) {
    if (!data || typeof data !== 'object' || data.version !== 1) throw new Error('Not a Flow Builder flow (version 1 expected)');
    const nodes = data.nodes, links = data.links, bin = data.bin ?? [];
    if (!Array.isArray(nodes) || !Array.isArray(links) || !Array.isArray(bin)) throw new Error('The flow needs nodes, links and a bin');
    const linkList = LinkList.fromJSON(links, checkNodes(nodes));
    const start = data.startScreenId ?? null;
    if (start !== null && !nodes.some((n) => n.id === start && n.type === 'screen')) throw new Error('The start screen is not a screen of the flow');
    const graph = new FlowGraph();
    graph.#seq = Number(data.seq) || 0;
    graph.#nodes = copy(nodes);
    graph.#links = linkList;
    graph.#bin = copy(bin);
    graph.#conditions = ConditionValues.fromJSON(data.conditions);
    graph.#startScreenId = start;
    if (data.areas !== undefined) graph.#areas = Areas.fromJSON(data.areas);
    graph.#syncConditions();
    return graph;
  }

  #find(id) { return this.#nodes.find((n) => n.id === id); }

  // Runs `fn(node)` on the live node, or refuses when there is none.
  #onNode(id, fn) { const node = this.#find(id); return node ? fn(node) : refuse('No such node'); }

  #drop(ids) {
    this.#nodes = this.#nodes.filter((n) => !ids.includes(n.id));
    this.#links.drop(ids);
  }

  #syncConditions() { this.#conditions.sync(this.#nodes); }

  // Brings the condition values in step after a change that succeeded.
  #withConditions(res) { if (res.ok) this.#syncConditions(); return res; }
}

// The node types the link rules allow as a new target of `fromId`, from a flow's JSON or a FlowGraph.
// A condition is tried with its first free exit. A note is never listed: it follows no rule and links to anything.
export function allowedTargets(flow, fromId) {
  const json = flow instanceof FlowGraph ? flow.toJSON() : flow;
  const from = json.nodes.find((n) => n.id === fromId);
  if (!from) return [];
  const exit = from.type === 'condition' ? [true, false].find((e) => !json.links.some((l) => l.from === fromId && l.exit === e)) : undefined;
  if (from.type === 'condition' && exit === undefined) return [];
  return TYPES.filter((type) => type !== 'note' && FlowGraph.fromJSON(json).addLinkedNode(fromId, type, 0, 0, exit).ok);
}
