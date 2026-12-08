// The edits of one element's own fields (layout settings, label, items, type, action link), each given the element ScreenSet found.
// A refused edit changes nothing and returns {ok: false, reason}.
import { COMPONENTS, CLICKABLE_TYPES } from './catalogue.js';
import { STYLE, STYLE_KEYS, ROOT_STYLE_KEYS, checkStyle, resolveStyle } from './layout.js';
import { ROOT_ID } from './tree.js';

const MIN_SIZE = 8;
const OFFSETS = ['left', 'top', 'right', 'bottom'];

export const refuse = (reason) => ({ ok: false, reason });
export const linked = (e) => e.actionId !== undefined;

// Changes some of the element's own layout settings at once: null clears one, a value equal to `base` (every setting the
// element inherits, resolved) is not stored. One bad value refuses them all.
export function setStyle(e, partial, base = resolveStyle()) {
  if (!partial || typeof partial !== 'object') return refuse('A layout change is a set of settings');
  const next = { ...e.style };
  for (const [key, value] of Object.entries(partial)) {
    if (e.id === ROOT_ID && Object.hasOwn(STYLE, key) && !ROOT_STYLE_KEYS.includes(key)) return refuse(`The screen root has no ${STYLE[key].name.toLowerCase()} setting`);
    if (value === null && Object.hasOwn(STYLE, key)) { delete next[key]; continue; }
    const res = checkStyle(key, value);
    if (!res.ok) return res;
    if (res.value === base[key]) delete next[key];
    else next[key] = res.value;
  }
  // A relative element sits in the flow, so changing to it drops any offsets.
  if ('position' in partial && (next.position ?? base.position) !== 'absolute') for (const k of OFFSETS) delete next[k];
  e.style = Object.fromEntries(STYLE_KEYS.filter((k) => Object.hasOwn(next, k)).map((k) => [k, next[k]]));
  return { ok: true };
}

// A corner handle's size, width and height: px numbers, or 'n%' strings for an element in %.
export function checkSize(w, h) {
  const good = (v) => (typeof v === 'string' ? /^\d+(\.\d+)?%$/.test(v) && parseFloat(v) > 0 : Number.isFinite(v) && v >= MIN_SIZE);
  if (!good(w) || !good(h)) return refuse(`A size is at least ${MIN_SIZE} wide and high`);
  return { ok: true };
}

const UNITS = ['px', '%'];
const round = (n, places) => Math.round(n * 10 ** places) / 10 ** places;

// Switches the unit width and height are written in and converts them from the element's measured `box` {w, h}
// against its parent's content box `parent` {w, h}; auto stays auto. `style` is the element's resolved style; the results are
// written as its own, and ScreenSet drops what equals the inherited values.
export function setUnit(e, unit, { box, parent } = {}, style = e.style) {
  if (!UNITS.includes(unit)) return refuse('A unit is px or %');
  const sizes = [['width', 'w'], ['height', 'h']];
  const convert = sizes.filter(([key]) => style[key] !== undefined && style[key] !== 'auto');
  const good = (n) => Number.isFinite(n) && n > 0;
  if (convert.some(([, axis]) => !good(box?.[axis]) || (unit === '%' && !good(parent?.[axis])))) return refuse('The element has no measured size to convert from');
  const own = { ...e.style };
  for (const [key, axis] of convert) own[key] = unit === '%' ? `${round(box[axis] / parent[axis] * 100, 2)}%` : Math.round(box[axis]);
  e.style = Object.fromEntries(STYLE_KEYS.filter((k) => Object.hasOwn(own, k)).map((k) => [k, own[k]]));
  e.unit = unit;
  return { ok: true };
}

// A generated element is named by its action, so its label changes through the action.
export function setLabel(e, label) {
  if (linked(e)) return refuse('Rename the action to relabel this element');
  e.label = String(label);
  return { ok: true };
}

export function setItems(e, items) {
  if (!e.items) return refuse('This component has no items');
  e.items = items.map(String);
  return { ok: true };
}

export function setType(e, type) {
  if (!COMPONENTS[type]) return refuse(`Unknown component type: ${type}`);
  if (linked(e) && !CLICKABLE_TYPES.includes(type)) return refuse('A generated element stays clickable');
  e.type = type;
  if (COMPONENTS[type].items) e.items ??= [...COMPONENTS[type].items];
  else delete e.items;
  return { ok: true };
}

// Links a plain clickable element to `actionId`, or with null makes a generated one plain. `taken`: another element has that action.
export function setAction(e, actionId, taken) {
  if (actionId === null) { delete e.actionId; return { ok: true }; }
  if (linked(e)) return refuse('This element already has an action');
  if (!CLICKABLE_TYPES.includes(e.type)) return refuse('Only a clickable element can lead somewhere');
  if (taken) return refuse('That action has an element already');
  e.actionId = actionId;
  return { ok: true };
}
