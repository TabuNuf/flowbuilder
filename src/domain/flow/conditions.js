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
