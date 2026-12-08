// What the properties panel shows, as plain data so a test can read it: the screen's own properties when the screen or
// nothing is selected, an element's alone otherwise. The DOM in panels.js draws whatever sections this lists.

import { COMPONENTS, CLICKABLE_TYPES, STYLE_KEYS } from '/domain/screens/index.js';

export { colourField, rgbToHex } from '../colour-field/index.js';

// The colour keys every element shows in the panel, in order: fill, line, text.
export const COLOUR_KEYS = Object.freeze(['backgroundColor', 'borderColor', 'color']);
const coloursOf = (style) => Object.fromEntries(COLOUR_KEYS.map((k) => [k, style?.[k] ?? null]));

// The keys an element sets itself; an element without an `own` list owns every key its style holds.
export const ownKeys = (e) => e.own ?? Object.keys(e.style ?? {});
// Which colours the element sets itself; the rest show greyed with the value the standard or catalogue gives.
const ownColours = (own) => Object.fromEntries(COLOUR_KEYS.map((k) => [k, own.includes(k)]));

// The properties of one element with its measured box (canvas units, rounded): what the controller's properties() returns.
export function elementProps(e, box = { x: 0, y: 0, w: 0, h: 0 }, leads = null) {
  const linked = e.actionId !== undefined;
  const types = (linked ? CLICKABLE_TYPES : Object.keys(COMPONENTS)).map((type) => ({ type, name: COMPONENTS[type].name }));
  const [x, y, w, h] = [box.x, box.y, box.w, box.h].map(Math.round);
  return { id: e.id, label: e.label, type: e.type, typeName: COMPONENTS[e.type]?.name ?? e.type, color: e.style?.backgroundColor ?? null, colours: coloursOf(e.style), own: ownKeys(e), ownColours: ownColours(ownKeys(e)), types, linked, items: e.items ?? null, leads, x, y, w, h };
}

// Several selected elements: the panel heads the count and shows the fields they share (a colour that differs shows none).
export function groupProps(elements) {
  return { group: true, ids: elements.map((e) => e.id), count: elements.length, typeName: `${elements.length} elements`, colours: coloursOf(sharedStyle(elements).style), ownColours: ownColours(sharedStyle(elements).own) };
}

// The style several elements share: a key every one holds with the same value (or none holds), and the keys whose
// values differ, which the panel shows blank. `own`: the keys any of them sets itself (a key greys only when none does).
export function sharedStyle(elements) {
  const style = {};
  const mixed = [];
  for (const key of STYLE_KEYS) {
    const values = elements.map((e) => (e.style && Object.hasOwn(e.style, key) ? JSON.stringify(e.style[key]) : undefined));
    if (values.some((v) => v !== values[0])) mixed.push(key);
    else if (values[0] !== undefined) style[key] = elements[0].style[key];
  }
  return { style, mixed, own: [...new Set(elements.flatMap(ownKeys))] };
}

// The unit several elements share ('px' or '%'); `mixed` when they differ.
export function sharedUnit(elements) {
  const units = new Set(elements.map((e) => e.unit ?? 'px'));
  return units.size === 1 ? { unit: [...units][0], mixedUnit: false } : { unit: null, mixedUnit: true };
}

// The "Leads to" list of a clickable element: none, then every other screen. An action that leads to a condition shows
// that condition, greyed, as the current choice; Flow changes it. Null for an element that is not clickable.
export function leadsTo(flow, screenId, e) {
  if (!CLICKABLE_TYPES.includes(e.type)) return null;
  const options = [{ id: null, name: 'None' }, ...flow.nodes.filter((n) => n.type === 'screen' && n.id !== screenId).map((n) => ({ id: n.id, name: n.name }))];
  const link = e.actionId === undefined ? null : flow.links.find((l) => l.from === e.actionId);
  const target = link ? flow.nodes.find((n) => n.id === link.to) : null;
  if (target?.type === 'condition') options.push({ id: target.id, name: `${target.name} (a condition, change it in Flow)`, disabled: true });
  return { current: target?.id ?? null, options };
}

// `props` is the controller's properties() (null with no element selected); `type` there is the element's catalogue name.
export function propertiesModel({ screenId, props }) {
  if (!screenId) return { mode: 'none', heading: 'Properties', sections: [] };
  if (!props) return { mode: 'screen', heading: 'Screen', sections: ['size', 'layout'] };
  if (props.group) return { mode: 'group', heading: props.typeName, sections: ['layout', 'colour', 'delete'] };
  const sections = ['label', 'type'];
  if (props.leads) sections.push('leads');
  if (props.items) sections.push('items');
  sections.push('layout', 'colour', 'delete');
  return { mode: 'element', heading: props.typeName, sections };
}
