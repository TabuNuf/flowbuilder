// The side panels of the screen editor: the screen list and the properties of the selection. Thin DOM over controller snapshots.
import { layoutModel, renderLayout } from './layout-panel.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function field(labelText, control) {
  const wrap = el('label', 'se-field');
  wrap.append(el('span', 'se-field-label', labelText), control);
  return wrap;
}

function select(options, value, onPick) {
  const box = el('select');
  for (const o of options) {
    const opt = el('option', '', o.name);
    opt.value = o.value;
    opt.selected = o.value === value;
    box.append(opt);
  }
  box.addEventListener('change', () => onPick(box.value));
  return box;
}

export function createScreenList(host, { onPick }) {
  const list = el('ul', 'se-list');
  host.append(el('h3', 'se-heading', 'Screens'), list);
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
      if (!screens.length) list.append(el('li', 'se-empty', 'No screens yet. Add one in Flow mode.'));
    },
  };
}

export function createProperties(host, { onSize, onLabel, onType, onItems, onStyle, onDelete }) {
  const box = el('div', 'se-props');
  host.append(box);
  return {
    update({ size, sizes, props, screenId, layout }) {
      box.replaceChildren(el('h3', 'se-heading', 'Properties'));
      if (!screenId) return;
      const current = sizes.find((s) => s.w === size.w && s.h === size.h)?.id;
      box.append(field('Canvas size', select(sizes.map((s) => ({ value: s.id, name: s.name })), current, onSize)));
      const layoutSection = () => layout && box.append(renderLayout(layoutModel(layout.style, { isRoot: layout.isRoot }), (partial) => onStyle(layout.id, partial)));
      if (!props) { box.append(el('p', 'se-empty', 'Select an element, or set the screen below.')); layoutSection(); return; }
      if (props.group) {
        box.append(el('p', 'se-note', `A group of ${props.group} pieces. Dragging moves them together. Double-click a piece to edit it alone.`));
        const del = el('button', 'se-delete', 'Delete group');
        del.type = 'button';
        del.addEventListener('click', () => onDelete());
        box.append(del);
        return;
      }

      const label = el('input');
      label.type = 'text';
      label.value = props.label;
      label.disabled = props.linked;
      label.addEventListener('change', () => onLabel(props.id, label.value));
      box.append(field(props.linked ? 'Label (the action’s name)' : 'Label', label));
      box.append(field('Type', select(props.types.map((t) => ({ value: t.type, name: t.name })), props.type, (type) => onType(props.id, type))));
      if (props.items) {
        const items = el('textarea');
        items.rows = 5;
        items.value = props.items.join('\n');
        items.addEventListener('change', () => onItems(props.id, items.value));
        box.append(field('Items, one per line', items));
      }
      layoutSection();
      if (props.linked) box.append(el('p', 'se-note', '↗ Linked to an action. Delete the action in Flow mode to remove it.'));
      const del = el('button', 'se-delete', 'Delete');
      del.type = 'button';
      del.disabled = props.linked;
      del.addEventListener('click', () => onDelete());
      box.append(del);
    },
  };
}

// A short message at the bottom of the stage; it fades after a few seconds.
export function createNotice(host) {
  const note = el('div', 'se-notice');
  note.hidden = true;
  host.append(note);
  let timer = null;
  return function notify(text) {
    note.textContent = text;
    note.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { note.hidden = true; }, 3500);
  };
}
