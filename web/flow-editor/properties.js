// The properties of the selected node: a Name field for any node (a Text field, several lines, for a note), and for an action the conditions it sets to true
// when clicked in play. The model and the list arithmetic are pure; the DOM below is thin.
import { conditionEntries } from '/domain/flow/index.js';

const KIND = { screen: 'Screen', action: 'Action', condition: 'Condition', note: 'Note' };

// null unless a node is selected; otherwise its id, type and name, and for an action one checklist option per
// condition name (options is null for other nodes).
export function nodeProperties(flow, selection) {
  if (selection?.kind !== 'node') return null;
  const node = flow.nodes.find((n) => n.id === selection.id);
  if (!node) return null;
  if (node.type !== 'action') return { id: node.id, type: node.type, name: node.name, options: null };
  const sets = node.sets ?? [];
  const names = new Set([...conditionEntries(flow).map((c) => c.name), ...sets]);
  return { id: node.id, type: node.type, name: node.name, options: [...names].map((name) => ({ name, checked: sets.includes(name) })) };
}

// The conditions list shows only with nothing selected; any node, link, area or group shows its own fields instead.
export const showConditions = (count) => !(count > 0);

// "3 selected" while several nodes and areas are selected; hidden otherwise.
export function createSelectionCount(host) {
  const note = document.createElement('p');
  note.className = 'flow-selection-count';
  note.hidden = true;
  host.append(note);
  return { update(count) { note.hidden = !(count > 1); note.textContent = `${count} selected`; } };
}

// The new sets[] after one checkbox is switched.
export function nextSets(sets, name, checked) {
  const rest = (sets ?? []).filter((n) => n !== name);
  return checked ? [...rest, name] : rest;
}

// The Name field keeps what is typed while it has focus, and commits to the node it was focused on when Enter is
// pressed or the field is left, even if the selection moved in between. Escape puts the old name back.
export function createNodeProperties(host, { onRename, onToggle, isMod = () => false }) {
  const root = document.createElement('section');
  root.className = 'flow-properties';
  root.hidden = true;
  const heading = document.createElement('h3');
  heading.className = 'panel-heading';
  const field = document.createElement('label');
  field.className = 'panel-field';
  const caption = document.createElement('span');
  caption.className = 'panel-field-label';
  caption.textContent = 'Name';
  const line = document.createElement('input');
  line.type = 'text';
  const text = document.createElement('textarea'); // a note's text: Enter adds a line, Cmd-Enter or leaving commits
  text.rows = 5;
  field.append(caption, line, text);
  let input = line; // the control of the selected node's type
  const checklist = document.createElement('div');
  root.append(heading, field, checklist);
  host.append(root);

  let current = null;
  let editing = null; // { id, name } of the node the focused field renames
  let drawnList = '';

  for (const control of [line, text]) {
    control.addEventListener('focus', () => { editing = current && { id: current.id, name: current.name }; });
    control.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && (control === line || isMod(event))) control.blur();
      else if (event.key === 'Escape') { if (editing) control.value = editing.name; control.blur(); }
    });
    control.addEventListener('blur', () => {
      const target = editing;
      editing = null;
      if (target) onRename(target.id, control.value);
      control.value = current?.name ?? '';
      root.hidden = current === null;
    });
  }

  function drawChecklist(model) {
    const key = JSON.stringify(model.options && { id: model.id, options: model.options });
    if (key === drawnList) return;
    drawnList = key;
    if (!model.options) { checklist.replaceChildren(); return; }
    const legend = document.createElement('p');
    legend.className = 'panel-note';
    legend.textContent = 'Sets to true when clicked';
    const list = document.createElement('ul');
    list.className = 'dock-list cond-list';
    if (model.options.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'panel-empty';
      empty.textContent = 'Add a condition node to have a condition to set';
      list.append(empty);
    }
    for (const option of model.options) {
      const item = document.createElement('li');
      const label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = option.checked;
      box.addEventListener('change', () => onToggle(model.id, option.name, box.checked));
      const text = document.createElement('span');
      text.textContent = option.name;
      label.append(box, text);
      item.append(label);
      list.append(item);
    }
    checklist.replaceChildren(legend, list);
  }

  return {
    update(model) {
      current = model;
      root.hidden = model === null && !editing;
      if (!model) return;
      heading.textContent = `${KIND[model.type] ?? model.type}: ${model.name.split('\n')[0]}`;
      if (!editing) {
        input = model.type === 'note' ? text : line;
        line.hidden = input !== line;
        text.hidden = input !== text;
      }
      caption.textContent = model.type === 'note' ? 'Text' : 'Name';
      input.setAttribute('aria-label', `${model.type === 'note' ? 'Text' : 'Name'} of the ${model.type}`);
      if (!editing) input.value = model.name;
      drawChecklist(model);
    },
  };
}
