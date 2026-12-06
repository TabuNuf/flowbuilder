// What the properties panel shows, as plain data so a test can read it: the screen's own properties when the screen or
// nothing is selected, an element's alone otherwise. The DOM in panels.js draws whatever sections this lists.

import { COMPONENTS, CLICKABLE_TYPES } from '/domain/screens/index.js';

// The properties of one element with its measured box (canvas units, rounded): what the controller's properties() returns.
export function elementProps(e, box = { x: 0, y: 0, w: 0, h: 0 }) {
  const linked = e.actionId !== undefined;
  const types = (linked ? CLICKABLE_TYPES : Object.keys(COMPONENTS)).map((type) => ({ type, name: COMPONENTS[type].name }));
  const [x, y, w, h] = [box.x, box.y, box.w, box.h].map(Math.round);
  return { id: e.id, label: e.label, type: e.type, typeName: COMPONENTS[e.type]?.name ?? e.type, color: e.style?.backgroundColor ?? null, types, linked, items: e.items ?? null, x, y, w, h };
}

// `props` is the controller's properties() (null with no element selected); `type` there is the element's catalogue name.
export function propertiesModel({ screenId, props }) {
  if (!screenId) return { mode: 'none', heading: 'Properties', sections: [] };
  if (!props) return { mode: 'screen', heading: 'Screen', sections: ['size', 'layout'] };
  const sections = ['label', 'type'];
  if (props.items) sections.push('items');
  sections.push('layout');
  if (props.type === 'visualElement') sections.push('colour');
  sections.push('delete');
  return { mode: 'element', heading: props.typeName, sections };
}

// The colour field: what is stored (null for none), and what the picker shows, which is the paper colour while none is set.
export function colourField(stored, paperHex) {
  return { value: stored ?? null, shown: stored ?? paperHex, isNone: stored == null };
}

// A computed colour as the browser reports it (functional notation, three channels) to the hex form a colour input takes;
// null when it is not that shape.
export function rgbToHex(text) {
  const m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(String(text));
  if (!m) return null;
  return `#${[m[1], m[2], m[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('')}`;
}
