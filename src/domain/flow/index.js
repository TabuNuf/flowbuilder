// The flow model: screens, actions and conditions joined by links, with the link rules in one place.
// Every method that can be refused returns {ok: false, reason}; success returns {ok: true, ...}.
export { checkFlowFileName } from './filename.js';
export { next, startScreenId } from './navigate.js';

const TYPES = ['screen', 'action', 'condition'];
const DEFAULT_NAMES = { screen: 'New screen', action: 'New action', condition: 'New condition' };
const PREFIX = { screen: 's', action: 'a', condition: 'c' };

const refuse = (reason) => ({ ok: false, reason });
const copy = (value) => JSON.parse(JSON.stringify(value));

function cleanNames(names) {
  const out = [];
  for (const raw of names) {
    const name = String(raw).trim();
    if (name && !out.includes(name)) out.push(name);
  }
  return out;
}

// Every condition name a condition node tests or an action sets.
function usedNames(nodes) {
  const used = new Set();
  for (const n of nodes) {
    if (n.type === 'condition') used.add(n.condition);
    for (const s of n.sets ?? []) used.add(s);
  }
  return [...used];
}

// The condition list for the page, from a flow's JSON: every name used, then the names kept in the file that no
// node uses any more (used: false), each with its value. Sorted by name.
export function conditionEntries(flow) {
  const used = new Set(usedNames(flow.nodes ?? []));
  const names = new Set([...used, ...Object.keys(flow.conditions ?? {})]);
  return [...names].sort((a, b) => a.localeCompare(b)).map((name) => ({ name, value: flow.conditions?.[name] === true, used: used.has(name) }));
}

export class FlowGraph {
  #seq = 0;
  #nodes = [];
  #links = [];
  #bin = [];
  #conditions = {};
  #startScreenId = null;

  get startScreenId() { return this.#startScreenId; }

  nodes() { return copy(this.#nodes); }
  links() { return copy(this.#links); }
  bin() { return copy(this.#bin); }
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
  actionScreenId(actionId) {
    const link = this.#links.find((l) => l.to === actionId && this.#find(l.from)?.type === 'screen');
    return link ? link.from : null;
  }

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

  #checkLink(from, to, exit) {
    const a = this.#find(from), b = this.#find(to);
    if (!a || !b) return refuse('A link needs two existing nodes');
    if (from === to) return refuse('A node cannot link to itself');
    if (a.type !== 'condition' && exit !== undefined) return refuse('Only a condition exit is true or false');
    if (a.type === 'screen') {
      if (b.type !== 'action') return refuse('A screen links only to its own actions');
      if (this.actionScreenId(to) !== null) return refuse('That action already leaves a screen');
    } else if (a.type === 'action') {
      if (b.type === 'action') return refuse('An action leads to a screen or a condition');
      if (this.#links.some((l) => l.from === from)) return refuse('An action leads to only one place');
    } else {
      if (b.type === 'condition') return refuse('A condition exit leads to a screen or an action');
      if (typeof exit !== 'boolean') return refuse('A condition exit is true or false');
      if (this.#links.some((l) => l.from === from && l.exit === exit)) return refuse(`The ${exit} exit is already used`);
    }
    return { ok: true };
  }
}
