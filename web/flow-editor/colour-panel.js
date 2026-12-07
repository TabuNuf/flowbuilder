// The Fill and Line colours of the selected node or area, and the Line colour of a selected link. The model is pure;
// the picker rows come from the shared web/colour-field module. One Editor command per change.
import { colourRow } from '../colour-field/index.js';

// The token each picker rests on while no colour is set: what the object draws with by default.
const REST = {
  node: { fill: '--paper', line: '--marker' },
  note: { fill: '--flow-note', line: '--marker' },
  area: { fill: '--marker-wash', line: '--marker-soft' },
  link: { line: '--marker' },
};

// null unless a node, area or link is selected; otherwise {kind, id, fields: [{key, name, stored, rest}]}.
export function colourModel(flow, selection) {
  if (!selection) return null;
  const list = { node: flow.nodes, area: flow.areas ?? [], link: flow.links }[selection.kind];
  const item = list?.find((x) => x.id === selection.id);
  if (!item) return null;
  const rest = REST[selection.kind === 'node' && item.type === 'note' ? 'note' : selection.kind];
  const stored = (key) => (selection.kind === 'link' ? item.color : item[key]) ?? null;
  const names = { fill: 'Fill', line: 'Line' };
  return { kind: selection.kind, id: item.id, fields: Object.keys(rest).map((key) => ({ key, name: names[key], stored: stored(key), rest: rest[key] })) };
}

// The Editor command a change becomes: [method, id, argument].
export function colourCommand(kind, id, key, value) {
  if (kind === 'link') return ['setLinkStyle', id, { color: value }];
  return [kind === 'area' ? 'setAreaColors' : 'setNodeColors', id, { [key]: value }];
}

export function createColourPanel(host, { onColour }) {
  const root = document.createElement('section');
  root.className = 'flow-properties flow-colours';
  root.hidden = true;
  host.append(root);
  let drawn = '';
  return {
    update(model) {
      root.hidden = model === null;
      const key = JSON.stringify(model);
      if (!model || key === drawn) return;
      drawn = key;
      const rows = model.fields.map((f) => {
        const label = document.createElement('label');
        label.className = 'cf-field';
        const caption = document.createElement('span');
        caption.className = 'cf-field-label';
        caption.textContent = f.name;
        label.append(caption, colourRow({ stored: f.stored, rest: f.rest, key: f.key, onPick: (value) => onColour(model.kind, model.id, f.key, value) }));
        return label;
      });
      root.replaceChildren(...rows);
    },
  };
}
