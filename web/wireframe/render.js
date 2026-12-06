// How each element type looks: a plain shape tree (tag, class, text, children) that tests can read without a DOM,
// and a thin step that turns it into elements. Colours come from CSS classes that use tokens only.
import { COMPONENTS } from '/domain/screens/index.js';

const part = (cls, text, children) => ({ tag: 'div', cls, ...(text !== undefined && text !== '' ? { text } : {}), children: children ?? [] });
const itemsOf = (e) => (Array.isArray(e.items) && e.items.length ? e.items : COMPONENTS[e.type]?.items ?? []);

const button = (e) => [part('wf-text', e.label)];

// Keyed by element type; the key set must match COMPONENTS (test/catalogue.test.js).
export const RENDERERS = {
  label: (e) => [part('wf-text', e.label)],
  heading: (e) => [part('wf-text', e.label)],
  paragraph: (e) => [part('wf-text', e.label), part('wf-line wf-line-long'), part('wf-line')],
  button,
  positive: button,
  negative: button,
  toggle: (e) => [part('wf-text', e.label), part('wf-pill', '', [part('wf-knob')])],
  checkbox: (e) => [part('wf-box'), part('wf-text', e.label)],
  radioGroup: (e) => itemsOf(e).map((item, i) => part('wf-row', '', [part(i === 0 ? 'wf-radio wf-on' : 'wf-radio'), part('wf-text', item)])),
  dropdown: (e) => [part('wf-text', itemsOf(e)[0] ?? e.label), part('wf-chevron')],
  textField: (e) => [part('wf-text', e.label)],
  slider: () => [part('wf-track', '', [part('wf-fill')]), part('wf-knob')],
  progressBar: () => [part('wf-track', '', [part('wf-fill')])],
  imagePlaceholder: (e) => [part('wf-cross'), part('wf-text', e.label)],
  icon: (e) => [part('wf-text', (e.label || '?').slice(0, 1).toUpperCase())],
  divider: () => [],
  list: (e) => itemsOf(e).map((item) => part('wf-row', item)),
  tabs: (e) => itemsOf(e).map((item, i) => part(i === 0 ? 'wf-tab wf-on' : 'wf-tab', item)),
  panel: (e) => [part('wf-caption', e.label)],
  group: () => [], // a container with no drawing of its own
  listItem: (e) => [part('wf-thumb'), part('wf-text', e.label), part('wf-chevron')],
  card: (e) => [part('wf-cross'), part('wf-text', e.label)],
  backdrop: () => [], // a dimmed layer behind a popup
};

// The shape of one element: its box at x, y, w, h, the type's parts, and a link mark when an action drives it.
export function describeElement(element, { showLinkMark = false } = {}) {
  const parts = (RENDERERS[element.type] ?? RENDERERS.panel)(element);
  if (showLinkMark && element.actionId !== undefined) parts.push(part('wf-link-mark', '↗'));
  return {
    tag: 'div',
    cls: `wf wf-${element.type}`,
    style: { left: `${element.x}px`, top: `${element.y}px`, width: `${element.w}px`, height: `${element.h}px` },
    data: { id: element.id, type: element.type },
    children: parts,
  };
}

export function toDom(doc, shape) {
  const el = doc.createElement(shape.tag);
  el.className = shape.cls;
  if (shape.text !== undefined) el.textContent = shape.text;
  if (shape.style) Object.assign(el.style, shape.style);
  if (shape.data) Object.assign(el.dataset, shape.data);
  for (const child of shape.children ?? []) el.append(toDom(doc, child));
  return el;
}

export function renderElement(doc, element, options) {
  return toDom(doc, describeElement(element, options));
}
