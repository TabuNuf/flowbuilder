// Condition names: cleaning a list of them and finding the ones a flow uses.
export function cleanNames(names) {
  const out = [];
  for (const raw of names) {
    const name = String(raw).trim();
    if (name && !out.includes(name)) out.push(name);
  }
  return out;
}

// Every condition name a condition node tests or an action sets.
export function usedNames(nodes) {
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

// The true/false value of each condition name. A value stays in the file until changed, so names are added by
// sync and never pruned; nodes are passed in so this class holds no graph.
export class ConditionValues {
  #values = {};

  static fromJSON(values) {
    const c = new ConditionValues();
    c.#values = JSON.parse(JSON.stringify(values ?? {}));
    return c;
  }

  toJSON() { return { ...this.#values }; }

  list(nodes) {
    return usedNames(nodes).sort((a, b) => a.localeCompare(b)).map((name) => ({ name, value: this.#values[name] === true }));
  }

  set(nodes, name, value) {
    if (typeof value !== 'boolean') return { ok: false, reason: 'A condition is true or false' };
    if (!usedNames(nodes).includes(name)) return { ok: false, reason: 'No node uses that condition' };
    this.#values[name] = value;
    return { ok: true };
  }

  remove(nodes, name) {
    if (usedNames(nodes).includes(name)) return { ok: false, reason: 'A node still uses that condition' };
    if (!(name in this.#values)) return { ok: false, reason: 'No such condition' };
    delete this.#values[name];
    return { ok: true };
  }

  sync(nodes) {
    for (const name of usedNames(nodes)) if (!(name in this.#values)) this.#values[name] = false;
  }
}
