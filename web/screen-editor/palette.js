// The palette: every catalogue component in groups, to drag onto the canvas or click to add at its centre.
// The lists and the drag payload are plain functions for tests; createPalette is the thin DOM over them.
import { COMPONENTS, PATTERNS } from '/domain/screens/index.js';
import { createThumbnail } from './thumbnail.js';

export const DRAG_TYPE = 'application/x-flowbuilder-piece';

// Palette order and grouping; a test keeps it equal to the catalogue's palette components.
export const GROUPS = [
  { id: 'text', name: 'Text', types: ['label', 'heading', 'paragraph'] },
  { id: 'buttons', name: 'Buttons', types: ['button', 'positive', 'negative'] },
  { id: 'inputs', name: 'Inputs', types: ['toggle', 'checkbox', 'radioGroup', 'dropdown', 'textField', 'slider'] },
  { id: 'display', name: 'Display', types: ['progressBar', 'imagePlaceholder', 'icon', 'list'] },
  { id: 'layout', name: 'Layout', types: ['divider', 'tabs', 'panel'] },
];

// The groups with each type's display name from the catalogue.
export function paletteGroups() {
  return GROUPS.map((g) => ({ id: g.id, name: g.name, entries: g.types.map((type) => ({ type, name: COMPONENTS[type].name })) }));
}

// The pattern catalogue in its own order.
export function patternList() {
  return Object.entries(PATTERNS).map(([id, p]) => ({ id, name: p.name }));
}

export const dragPayload = (kind, id) => `${kind}:${id}`;

// The piece named by a drag payload, or null for anything else.
export function parsePayload(text) {
  const [kind, ...rest] = String(text ?? '').split(':');
  const id = rest.join(':');
  return (kind === 'component' || kind === 'pattern') && id ? { kind, id } : null;
}

function entry(label, payload, onClick, kind, id) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'se-piece';
  const name = document.createElement('span');
  name.textContent = label;
  b.append(createThumbnail(kind, id), name);
  b.draggable = true;
  b.addEventListener('click', onClick);
  b.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData(DRAG_TYPE, payload);
    e.dataTransfer.effectAllowed = 'copy';
  });
  return b;
}

export function createPalette(host, { onAddComponent, onAddPattern }) {
  const box = document.createElement('div');
  box.className = 'se-palette';
  for (const group of paletteGroups()) {
    const section = document.createElement('section');
    const heading = document.createElement('h3');
    heading.className = 'se-heading';
    heading.textContent = group.name;
    section.append(heading, ...group.entries.map((e) => entry(e.name, dragPayload('component', e.type), () => onAddComponent(e.type), 'component', e.type)));
    box.append(section);
  }
  const patterns = document.createElement('section');
  const heading = document.createElement('h3');
  heading.className = 'se-heading';
  heading.textContent = 'Patterns';
  patterns.append(heading, ...patternList().map((p) => entry(p.name, dragPayload('pattern', p.id), () => onAddPattern(p.id), 'pattern', p.id)));
  box.append(patterns);
  host.append(box);
}
