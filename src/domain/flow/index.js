// The flow model: screens, actions and conditions joined by links, with the link rules in one place.
// Every method that can be refused returns {ok: false, reason}; success returns {ok: true, ...}.
export { checkFlowFileName } from './filename.js';
export { next, startScreenId } from './navigate.js';
export { conditionEntries } from './conditions.js';
export { LINE_STYLES, WEIGHTS, MIN_SCREEN } from './linkrules.js';
export { MIN_AREA } from './areas.js';
import { cleanNames, usedNames } from './conditions.js';
import { MIN_SCREEN, actionScreenOf, applyLinkStyle, checkLink } from './linkrules.js';
import { Areas } from './areas.js';

const TYPES = ['screen', 'action', 'condition'];
const DEFAULT_NAMES = { screen: 'New screen', action: 'New action', condition: 'New condition' };
const PREFIX = { screen: 's', action: 'a', condition: 'c' };

const refuse = (reason) => ({ ok: false, reason });
const copy = (value) => JSON.parse(JSON.stringify(value));

export class FlowGraph {
  #seq = 0;
  #nodes = [];
  #links = [];
  #bin = [];
  #conditions = {};
  #startScreenId = null;
  #areas = new Areas();

  get startScreenId() { return this.#startScreenId; }

  nodes() { return copy(this.#nodes); }
  links() { return copy(this.#links); }
  bin() { return copy(this.#bin); }
  areas() { return this.#areas.list(); }
  node(id) { const n = this.#find(id); return n ? copy(n) : null; }
  link(id) { const l = this.#links.find((x) => x.id === id); return l ? copy(l) : null; }
  outgoing(id) { return copy(this.#links.filter((l) => l.from === id)); }
  incoming(id) { return copy(this.#links.filter((l) => l.to === id)); }

  // The actions that leave a screen, in the order they were linked.
  screenActions(screenId) {
    const ids = this.#links.filter((l) => l.from === screenId).map((l) => l.to);
    return copy(ids.map((id) => this.#find(id)).filter((n) => n && n.type === 'action'));
  }

  // The screen an action sits on, or null while it is not linked from one.
  actionScreenId(actionId) { return actionScreenOf(this.#nodes, this.#links, actionId); }

  // Every condition name used by a condition node or an action, with its current value.
  conditionList() {
    return this.#usedConditions().sort((a, b) => a.localeCompare(b)).map((name) => ({ name, value: this.#conditions[name] === true }));
  }

  addNode(type, { name, x = 0, y = 0, condition, sets } = {}) {
    if (!TYPES.includes(type)) return refuse(`Unknown node type: ${type}`);
    const label = name === undefined ? DEFAULT_NAMES[type] : String(name).trim();
    if (!label) return refuse('A node needs a name');
    const node = { id: `${PREFIX[type]}${++this.#seq}`, type, name: label, x, y };
    if (type === 'condition') node.condition = String(condition ?? label).trim() || label;
    if (type === 'action' && sets) node.sets = cleanNames(sets);
    this.#nodes.push(node);
    if (type === 'screen' && this.#startScreenId === null) this.#startScreenId = node.id;
    this.#syncConditions();
    return { ok: true, id: node.id };
  }

  renameNode(id, name) {
    const node = this.#find(id);
    if (!node) return refuse('No such node');
    const label = String(name).trim();
    if (!label) return refuse('A node needs a name');
    node.name = label;
    return { ok: true };
  }

  moveNode(id, x, y) {
    const node = this.#find(id);
    if (!node) return refuse('No such node');
    if (!Number.isFinite(x) || !Number.isFinite(y)) return refuse('A position needs two numbers');
    node.x = x;
    node.y = y;
    return { ok: true };
  }

  // A screen's own size, at least MIN_SCREEN; actions and conditions keep their fixed size.
  // `x` and `y` (the new centre) are optional, so a resize that keeps a corner in place is one change.
  resizeNode(id, w, h, x, y) {
    const node = this.#find(id);
    if (!node) return refuse('No such node');
    if (node.type !== 'screen') return refuse('Only a screen can be resized');
    if (!Number.isFinite(w) || !Number.isFinite(h)) return refuse('A size needs two numbers');
    if (w < MIN_SCREEN.w || h < MIN_SCREEN.h) return refuse(`A screen is at least ${MIN_SCREEN.w} x ${MIN_SCREEN.h}`);
    if ((x !== undefined && !Number.isFinite(x)) || (y !== undefined && !Number.isFinite(y))) return refuse('A position needs two numbers');
    node.w = w;
    node.h = h;
    if (x !== undefined) node.x = x;
    if (y !== undefined) node.y = y;
    return { ok: true };
  }

  // Which condition a condition node tests.
  setNodeCondition(id, name) {
    const node = this.#find(id);
    if (!node || node.type !== 'condition') return refuse('Only a condition node tests a condition');
    const label = String(name).trim();
    if (!label) return refuse('A condition needs a name');
    node.condition = label;
    this.#syncConditions();
    return { ok: true };
  }

  // The conditions an action turns true when clicked in play.
  setActionSets(id, names) {
    const node = this.#find(id);
    if (!node || node.type !== 'action') return refuse('Only an action sets conditions');
    const sets = cleanNames(names);
    if (sets.length) node.sets = sets;
    else delete node.sets;
    this.#syncConditions();
    return { ok: true };
  }

  setCondition(name, value) {
    if (typeof value !== 'boolean') return refuse('A condition is true or false');
    if (!this.#usedConditions().includes(name)) return refuse('No node uses that condition');
    this.#conditions[name] = value;
    return { ok: true };
  }

  // Forgets a condition name that no node uses any more, with its value.
  removeCondition(name) {
    if (this.#usedConditions().includes(name)) return refuse('A node still uses that condition');
    if (!(name in this.#conditions)) return refuse('No such condition');
    delete this.#conditions[name];
    return { ok: true };
  }

  setStartScreen(id) {
    if (this.#find(id)?.type !== 'screen') return refuse('The start must be a screen');
    this.#startScreenId = id;
    return { ok: true };
  }

  addLink(from, to, exit) {
    const checked = this.#checkLink(from, to, exit);
    if (!checked.ok) return checked;
    const link = { id: `l${++this.#seq}`, from, to };
    if (exit !== undefined) link.exit = exit;
    this.#links.push(link);
    return { ok: true, id: link.id };
  }

  // Direction, line and weight of a link; see applyLinkStyle.
  setLinkStyle(id, style) {
    const link = this.#links.find((l) => l.id === id);
    return link ? applyLinkStyle(link, style) : refuse('No such link');
  }

  // Reverses a link in place (same id and style); refused, and left as it was, when the reversed link breaks a rule.
  flipLink(id) {
    const at = this.#links.findIndex((l) => l.id === id);
    if (at < 0) return refuse('No such link');
    const link = this.#links[at];
    const others = this.#links.filter((l) => l !== link);
    const checked = checkLink(this.#nodes, others, link.to, link.from, undefined);
    if (!checked.ok) return checked;
    const { exit, ...rest } = link;
    this.#links[at] = { ...rest, from: link.to, to: link.from };
    return { ok: true };
  }

  // Adds a node at x, y and links it from `fromId` in one step; nothing is added when the link is refused.
  addLinkedNode(fromId, type, x, y, exit) {
    if (!TYPES.includes(type)) return refuse(`Unknown node type: ${type}`);
    const checked = checkLink([...this.#nodes, { id: '', type }], this.#links, fromId, '', exit);
    if (!checked.ok) return checked;
    const added = this.addNode(type, { x, y });
    return { ok: true, id: added.id, linkId: this.addLink(fromId, added.id, exit).id };
  }

  addArea(props) { return this.#areas.add(`r${++this.#seq}`, props); }
  renameArea(id, name) { return this.#areas.rename(id, name); }
  resizeArea(id, w, h) { return this.#areas.resize(id, w, h); }
  removeArea(id) { return this.#areas.remove(id); }

  // Moves an area and every node whose centre is inside it before the move.
  moveArea(id, dx, dy) { return this.#areas.move(id, dx, dy, this.#nodes); }

  removeLink(id) {
    const at = this.#links.findIndex((l) => l.id === id);
    if (at < 0) return refuse('No such link');
    this.#links.splice(at, 1);
    return { ok: true };
  }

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
      links: copy(this.#links.filter((l) => ids.includes(l.from) || ids.includes(l.to))),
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
    let dropped = 0;
    for (const l of entry.links) {
      if (!this.#find(l.from) || !this.#find(l.to) || !this.#checkLink(l.from, l.to, l.exit).ok) { dropped++; continue; }
      this.#links.push(l);
    }
    this.#syncConditions();
    return { ok: true, screenId: entry.screen.id, layout: entry.layout, droppedLinks: dropped };
  }

  toJSON() {
    return copy({
      version: 1,
      seq: this.#seq,
      startScreenId: this.#startScreenId,
      nodes: this.#nodes,
      links: this.#links,
      conditions: this.#conditions,
      bin: this.#bin,
      ...(this.#areas.list().length ? { areas: this.#areas.list() } : {}),
    });
  }

  static fromJSON(data) {
    if (!data || typeof data !== 'object' || data.version !== 1) throw new Error('Not a Flow Builder flow (version 1 expected)');
    const nodes = data.nodes, links = data.links, bin = data.bin ?? [];
    if (!Array.isArray(nodes) || !Array.isArray(links) || !Array.isArray(bin)) throw new Error('The flow needs nodes, links and a bin');
    const ids = new Set();
    for (const n of nodes) {
      if (!n || !TYPES.includes(n.type) || typeof n.id !== 'string' || typeof n.name !== 'string' || ids.has(n.id)) throw new Error('The flow has a bad node');
      ids.add(n.id);
    }
    for (const l of links) {
      if (!l || typeof l.id !== 'string' || !ids.has(l.from) || !ids.has(l.to)) throw new Error('The flow has a link to a missing node');
    }
    const start = data.startScreenId ?? null;
    if (start !== null && !nodes.some((n) => n.id === start && n.type === 'screen')) throw new Error('The start screen is not a screen of the flow');
    const graph = new FlowGraph();
    graph.#seq = Number(data.seq) || 0;
    graph.#nodes = copy(nodes);
    graph.#links = copy(links);
    graph.#bin = copy(bin);
    graph.#conditions = copy(data.conditions ?? {});
    graph.#startScreenId = start;
    if (data.areas !== undefined) graph.#areas = Areas.fromJSON(data.areas);
    graph.#syncConditions();
    return graph;
  }

  #find(id) { return this.#nodes.find((n) => n.id === id); }

  #drop(ids) {
    this.#nodes = this.#nodes.filter((n) => !ids.includes(n.id));
    this.#links = this.#links.filter((l) => !ids.includes(l.from) && !ids.includes(l.to));
  }

  #usedConditions() { return usedNames(this.#nodes); }

  // A value stays in the file until changed, so names are added here and never pruned.
  #syncConditions() {
    for (const name of this.#usedConditions()) if (!(name in this.#conditions)) this.#conditions[name] = false;
  }

  #checkLink(from, to, exit) { return checkLink(this.#nodes, this.#links, from, to, exit); }
}

// The node types the link rules allow as a new target of `fromId`, from a flow's JSON or a FlowGraph.
// A condition is tried with its first free exit.
export function allowedTargets(flow, fromId) {
  const json = flow instanceof FlowGraph ? flow.toJSON() : flow;
  const from = json.nodes.find((n) => n.id === fromId);
  if (!from) return [];
  const exit = from.type === 'condition' ? [true, false].find((e) => !json.links.some((l) => l.from === fromId && l.exit === e)) : undefined;
  if (from.type === 'condition' && exit === undefined) return [];
  return TYPES.filter((type) => FlowGraph.fromJSON(json).addLinkedNode(fromId, type, 0, 0, exit).ok);
}
