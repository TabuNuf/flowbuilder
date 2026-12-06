// The properties of the selected action: which conditions it sets to true when clicked in play. The model and the
// list arithmetic are pure; the DOM below is thin.
import { conditionEntries } from '/domain/flow/index.js';

// null unless an action node is selected; otherwise its name and one checklist option per condition name.
export function actionProperties(flow, selection) {
  if (selection?.kind !== 'node') return null;
  const node = flow.nodes.find((n) => n.id === selection.id);
  if (node?.type !== 'action') return null;
  const sets = node.sets ?? [];
  const names = new Set([...conditionEntries(flow).map((c) => c.name), ...sets]);
  return { id: node.id, name: node.name, options: [...names].map((name) => ({ name, checked: sets.includes(name) })) };
}

// The new sets[] after one checkbox is switched.
export function nextSets(sets, name, checked) {
  const rest = (sets ?? []).filter((n) => n !== name);
  return checked ? [...rest, name] : rest;
}

export function createActionProperties(host, { onToggle }) {
  const root = document.createElement('section');
  root.className = 'flow-properties';
  root.hidden = true;
  host.append(root);
  let drawn = '';
  return {
    update(model) {
      const key = JSON.stringify(model);
      if (key === drawn) return;
      drawn = key;
      root.hidden = model === null;
      if (!model) { root.replaceChildren(); return; }
      const heading = document.createElement('h3');
      heading.className = 'se-heading';
      heading.textContent = `Action: ${model.name}`;
      const legend = document.createElement('p');
      legend.className = 'se-note';
      legend.textContent = 'Sets to true when clicked';
      const list = document.createElement('ul');
      list.className = 'dock-list cond-list';
      if (model.options.length === 0) {
        const empty = document.createElement('li');
        empty.className = 'se-empty';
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
      root.replaceChildren(heading, legend, list);
    },
  };
}
