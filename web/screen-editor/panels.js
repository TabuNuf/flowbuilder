// The side panels of the screen editor: the screen list and the properties of the selection. Thin DOM over controller snapshots.
import { layoutModel, renderLayout } from './layout-panel.js';
import { propertiesModel } from './props-model.js';
import { colourRow } from '../colour-field/index.js';
import { createPanelFocus } from './panel-focus.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// A labelled control; `key` names it for the panel's focus (panel-focus.js).
function field(labelText, control, key) {
  if (key) control.dataset.field = key;
  const wrap = el('label', 'panel-field');
  wrap.append(el('span', 'panel-field-label', labelText), control);
  return wrap;
}

function select(options, value, onPick) {
  const box = el('select');
  for (const o of options) {
    const opt = el('option', '', o.name);
    opt.value = o.value;
    opt.selected = o.value === value;
    opt.disabled = o.disabled === true;
    box.append(opt);
  }
  box.addEventListener('change', () => onPick(box.value));
  return box;
}

export function createScreenList(host, { onPick }) {
  const list = el('ul', 'se-list');
  host.append(el('h3', 'panel-heading', 'Screens'), list);
  return {
    update({ screens, screenId }) {
      list.replaceChildren(...screens.map((s) => {
        const item = el('li');
        const b = el('button', '', s.name);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(s.id === screenId));
        b.addEventListener('click', () => onPick(s.id));
        item.append(b);
        return item;
      }));
      if (!screens.length) list.append(el('li', 'panel-empty', 'No screens yet. Add one in Flow mode.'));
    },
  };
}

const COLOURS = [
  { key: 'backgroundColor', name: 'Fill', rest: '--paper' },
  { key: 'borderColor', name: 'Line', rest: '--wire-stroke' },
  { key: 'color', name: 'Text', rest: '--text' },
];

// Fill, line and text colour: a colour input and a None button each, one setElementStyle per change. With none set the
// picker rests on the colour the component draws with. Several selected elements take one change together.
function colourControls(props, onStyle) {
  const target = props.ids ?? props.id;
  return COLOURS.map(({ key, name, rest }) => {
    const row = colourRow({ stored: props.colours?.[key], rest, key, onPick: (value) => onStyle(target, { [key]: value }) });
    // A colour the element does not set itself shows greyed with the value it gets; None has nothing to clear.
    if (props.ownColours && !props.ownColours[key]) {
      row.querySelector(`[data-field="colour:${key}"]`)?.classList.add('is-default');
      const none = row.querySelector(`[data-field="colour-none:${key}"]`);
      if (none) none.disabled = true;
    }
    return field(name, row);
  });
}

export function createProperties(host, { onSize, onLabel, onType, onItems, onStyle, onUnit, onDelete, onLeads }) {
  const box = el('div', 'se-props');
  host.append(box);
  const focus = createPanelFocus(box);
  return {
    update({ size, sizes, props, screenId, layout }) {
      const model = propertiesModel({ screenId, props });
      focus.before();
      box.replaceChildren(el('h3', 'panel-heading', model.heading));
      const layoutSection = () => layout && box.append(renderLayout(layoutModel(layout.style, { isRoot: layout.isRoot, mixed: layout.mixed, unit: layout.unit, mixedUnit: layout.mixedUnit, own: layout.own }), (partial) => ('unit' in partial ? onUnit(layout.id, partial.unit) : onStyle(layout.id, partial))));
      const draw = {
        size: () => {
          const current = sizes.find((s) => s.w === size.w && s.h === size.h)?.id;
          box.append(field('Canvas size', select(sizes.map((s) => ({ value: s.id, name: s.name })), current, onSize), 'size'));
        },
        label: () => {
          const label = el('input');
          label.type = 'text';
          label.value = props.label;
          label.disabled = props.linked;
          label.addEventListener('change', () => onLabel(props.id, label.value));
          box.append(field(props.linked ? 'Label (the action\u2019s name)' : 'Label', label, 'label'));
        },
        type: () => box.append(field('Type', select(props.types.map((t) => ({ value: t.type, name: t.name })), props.type, (type) => onType(props.id, type)), 'type')),
        leads: () => box.append(field('Leads to', select(props.leads.options.map((o) => ({ value: o.id ?? '', name: o.name, disabled: o.disabled })), props.leads.current ?? '', (v) => onLeads(props.id, v || null)), 'leads')),
        items: () => {
          const items = el('textarea');
          items.rows = 5;
          items.value = props.items.join('\n');
          items.addEventListener('change', () => onItems(props.id, items.value));
          box.append(field('Items, one per line', items, 'items'));
        },
        layout: layoutSection,
        colour: () => box.append(...colourControls(props, onStyle)),
        delete: () => {
          if (props.linked) box.append(el('p', 'panel-note', `\u2197 Deleting it also deletes the action ${props.label} from the flow.`));
          const del = el('button', 'se-delete', 'Delete');
          del.type = 'button';
        del.dataset.field = 'delete';
          del.addEventListener('click', () => onDelete());
          box.append(del);
        },
      };
      for (const section of model.sections) draw[section]();
      focus.after();
    },
  };
}

