// A node's own fields: making one, its name, place and size, and the check of the nodes a file brings.
import { cleanNames } from './conditions.js';
import { checkSize } from './linkrules.js';

export const TYPES = ['screen', 'action', 'condition', 'note'];
const DEFAULT_NAMES = { screen: 'New screen', action: 'New action', condition: 'New condition', note: 'New note' };
const PREFIX = { screen: 's', action: 'a', condition: 'c', note: 'n' };
const NOTE_SIZE = { w: 200, h: 120 };

const refuse = (reason) => ({ ok: false, reason });

// A new node numbered `n`, or the refusal. A note's name is its text, line breaks kept, and it starts at NOTE_SIZE.
export function makeNode(type, n, { name, x = 0, y = 0, condition, sets } = {}) {
  if (!TYPES.includes(type)) return refuse(`Unknown node type: ${type}`);
  const label = name === undefined ? DEFAULT_NAMES[type] : String(name).trim();
  if (!label) return refuse('A node needs a name');
  const node = { id: `${PREFIX[type]}${n}`, type, name: label, x, y };
  if (type === 'condition') node.condition = String(condition ?? label).trim() || label;
  if (type === 'action' && sets) node.sets = cleanNames(sets);
  if (type === 'note') Object.assign(node, NOTE_SIZE);
  return { ok: true, node };
}

// A copy of `node` numbered `n`, shifted by dx, dy, with every other field kept.
export function copiedNode(node, n, dx, dy) {
  return { ...JSON.parse(JSON.stringify(node)), id: `${PREFIX[node.type]}${n}`, x: node.x + dx, y: node.y + dy };
}

export function applyName(node, name) {
  const label = String(name).trim();
  if (!label) return refuse('A node needs a name');
  node.name = label;
  return { ok: true };
}

export function applyMove(node, x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return refuse('A position needs two numbers');
  node.x = x;
  node.y = y;
  return { ok: true };
}

// A size the node's type allows (see checkSize); `x` and `y`, when given, are the new centre.
export function applyResize(node, w, h, x, y) {
  const small = checkSize(node.type, w, h);
  if (small) return refuse(small);
  if ((x !== undefined && !Number.isFinite(x)) || (y !== undefined && !Number.isFinite(y))) return refuse('A position needs two numbers');
  node.w = w;
  node.h = h;
  if (x !== undefined) node.x = x;
  if (y !== undefined) node.y = y;
  return { ok: true };
}

// Which condition a condition node tests.
export function applyCondition(node, name) {
  if (node?.type !== 'condition') return refuse('Only a condition node tests a condition');
  const label = String(name).trim();
  if (!label) return refuse('A condition needs a name');
  node.condition = label;
  return { ok: true };
}

// The conditions an action turns true when clicked in play; an empty list removes the field.
export function applySets(node, names) {
  if (node?.type !== 'action') return refuse('Only an action sets conditions');
  const sets = cleanNames(names);
  if (sets.length) node.sets = sets;
  else delete node.sets;
  return { ok: true };
}

// The ids of a file's nodes; throws on a node of no known type, without an id or name, or with a repeated id.
export function checkNodes(nodes) {
  const ids = new Set();
  for (const n of nodes) {
    if (!n || !TYPES.includes(n.type) || typeof n.id !== 'string' || typeof n.name !== 'string' || ids.has(n.id)) throw new Error('The flow has a bad node');
    ids.add(n.id);
  }
  return ids;
}
