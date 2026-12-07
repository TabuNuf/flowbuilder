// The palette: every catalogue component in groups, to drag onto the canvas or click to add at its centre.
// The lists and the drag payload are plain functions for tests; createPalette is the thin DOM over them.
import { COMPONENTS, PATTERNS } from '/domain/screens/index.js';
import { createThumbnail } from './thumbnail.js';

export const DRAG_TYPE = 'application/x-flowbuilder-piece';

const deepFreeze = (value) => { for (const v of Object.values(value)) if (v && typeof v === 'object') deepFreeze(v); return Object.freeze(value); };

// Palette order and grouping; a test keeps it equal to the catalogue's palette components.
export const GROUPS = deepFreeze([
  { id: 'text', name: 'Text', types: ['label', 'heading', 'paragraph'] },
  { id: 'buttons', name: 'Buttons', types: ['button', 'positive', 'negative'] },
  { id: 'inputs', name: 'Inputs', types: ['toggle', 'checkbox', 'radioGroup', 'dropdown', 'textField', 'slider'] },
  { id: 'display', name: 'Display', types: ['progressBar', 'imagePlaceholder', 'icon', 'list'] },
  { id: 'layout', name: 'Layout', types: ['divider', 'tabs', 'panel', 'visualElement'] },
]);

// The groups with each type's display name from the catalogue.
export function paletteGroups() {
  return GROUPS.map((g) => ({ id: g.id, name: g.name, entries: g.types.map((type) => ({ type, name: COMPONENTS[type].name })) }));
}

// The pattern catalogue in its own order.
export function patternList() {
  return Object.entries(PATTERNS).map(([id, p]) => ({ id, name: p.name }));
}

// Which palette groups are folded. Made once by the screen editor, so it outlives a remount but is never saved in the flow.
export function createFoldState() {
  const folded = new Set();
  return {
    isOpen: (id) => !folded.has(id),
    toggle(id) {
      if (!folded.delete(id)) folded.add(id);
      return !folded.has(id);
    },
  };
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

// A group: a heading button with a chevron that folds the entries below it.
function group(id, title, entries, fold) {
  const section = document.createElement('section');
  const heading = document.createElement('h3');
  heading.className = 'panel-heading';
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'se-fold';
  const chevron = document.createElement('span');
  chevron.className = 'se-chevron';
  chevron.setAttribute('aria-hidden', 'true');
  const text = document.createElement('span');
  text.textContent = title;
  toggle.append(chevron, text);
  heading.append(toggle);
  const body = document.createElement('div');
  body.className = 'se-group-body';
  body.append(...entries);
  const show = (open) => {
    body.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    section.dataset.open = String(open);
  };
  toggle.addEventListener('click', () => show(fold.toggle(id)));
  show(fold.isOpen(id));
  section.append(heading, body);
  return section;
}

export function createPalette(host, { onAddComponent, onAddPattern, fold = createFoldState() }) {
  const box = document.createElement('div');
  box.className = 'se-palette';
  for (const g of paletteGroups()) {
    box.append(group(g.id, g.name, g.entries.map((e) => entry(e.name, dragPayload('component', e.type), () => onAddComponent(e.type), 'component', e.type)), fold));
  }
  box.append(group('patterns', 'Patterns', patternList().map((p) => entry(p.name, dragPayload('pattern', p.id), () => onAddPattern(p.id), 'pattern', p.id)), fold));
  host.append(box);
}
