// The layout settings section of the properties panel: a DOM-free model from an element's style and the domain's style
// table, and the thin DOM over it. Values equal to the default are not stored, so they show greyed.
import { STYLE, ROOT_STYLE_KEYS, resolveStyle } from '/domain/screens/index.js';

const GROUPS = [
  { id: 'position', name: 'Position' },
  { id: 'size', name: 'Size' },
  { id: 'container', name: 'Children' },
  { id: 'item', name: 'Item' },
  { id: 'spacing', name: 'Spacing' },
];

// Groups in panel order, each with its fields: {key, name, kind, value, isDefault, options?}. `style` is the resolved
// style; `own` lists the keys the element sets itself (default: every key of `style`). `value` is the text shown: the
// resolved value; `isDefault` (greyed) is true for a key the element does not own, whether the standard or the catalogue gave it. The offsets show only for an absolute element; the root takes container settings
// and padding only. A key in `mixed` (several elements whose values differ) shows blank, with `mixed: true`.
export function layoutModel(style = {}, { isRoot = false, mixed = [], unit = 'px', mixedUnit = false, own = Object.keys(style) } = {}) {
  const resolved = resolveStyle(style);
  const keys = Object.keys(STYLE).filter((k) => (!isRoot || ROOT_STYLE_KEYS.includes(k))
    && (STYLE[k].group !== 'position' || k === 'position' || resolved.position === 'absolute'));
  // The Unit setting is Flow Builder's own, not a style key: first in Size, blank when the selection's units differ.
  const unitField = { key: 'unit', name: 'Unit', kind: 'enum', value: mixedUnit ? '' : unit, isDefault: !own.includes('unit') && !mixedUnit, options: ['px', '%'], ...(mixedUnit ? { mixed: true } : {}) };
  return GROUPS.map((g) => ({
    id: g.id,
    name: g.name,
    fields: [...(g.id === 'size' && !isRoot ? [unitField] : []), ...keys.filter((k) => STYLE[k].group === g.id).map((key) => ({
      key,
      name: STYLE[key].name,
      kind: STYLE[key].kind,
      value: mixed.includes(key) ? '' : String(resolved[key]),
      isDefault: !mixed.includes(key) && !own.includes(key),
      ...(mixed.includes(key) ? { mixed: true } : {}),
      ...(STYLE[key].kind === 'enum' ? { options: [...STYLE[key].values] } : {}),
    }))],
  })).filter((g) => g.fields.length > 0);
}

// The setting a committed field makes: an empty field clears it back to the default (null); the domain reads the rest.
export const styleChange = (key, text) => (key === 'unit' ? { unit: text } : { [key]: String(text).trim() === '' ? null : text });

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// The section's DOM. onChange(partialStyle) runs when a field commits ({unit} for the Unit field) (Enter, leaving the field, or picking an option).
export function renderLayout(model, onChange) {
  const section = el('div', 'se-layout');
  for (const g of model) {
    const grid = el('div', 'se-grid');
    for (const f of g.fields) {
      const wrap = el('label', 'panel-field');
      wrap.append(el('span', 'panel-field-label', f.name));
      let control;
      if (f.kind === 'enum') {
        control = el('select');
        if (f.mixed) control.append(Object.assign(el('option', '', ''), { value: '', selected: true, disabled: true }));
        for (const o of f.options) {
          const opt = el('option', '', o);
          opt.value = o;
          opt.selected = o === f.value;
          control.append(opt);
        }
      } else {
        control = el('input');
        control.type = 'text';
        control.value = f.isDefault ? '' : f.value;
        control.placeholder = f.value;
      }
      control.dataset.field = `layout:${f.key}`;
      if (f.isDefault) control.classList.add('is-default');
      control.addEventListener('change', () => onChange(styleChange(f.key, control.value)));
      wrap.append(control);
      grid.append(wrap);
    }
    section.append(el('h4', 'se-subheading', g.name), grid);
  }
  return section;
}
