// How each element type looks: a plain shape tree (tag, class, text, style, data, children) that tests can read without a DOM,
// and a thin step that turns it into elements. Colours come from CSS classes that use tokens only.
import { COMPONENTS } from '/domain/screens/index.js';

const part = (cls, text, children, extra) => ({ tag: 'div', cls, ...(text !== undefined && text !== '' ? { text } : {}), ...extra, children: children ?? [] });
// A part that Play reads back from a click: its item number.
const item = (cls, text, children, index) => part(cls, text, children, { data: { index } });
const on = (cls, yes) => (yes ? `${cls} wf-on` : cls);
const itemsOf = (e) => (Array.isArray(e.items) && e.items.length ? e.items : COMPONENTS[e.type]?.items ?? []);

const button = (e) => [part('wf-text', e.label)];

// Keyed by element type; the key set must match COMPONENTS (test/catalogue.test.js).
// `st` is the element's Play state, {checked, index, open, value, text}; absent, the component draws its resting look.
// The picked item (radio, tabs, dropdown) is st.index or 0; a toggle rests on, a checkbox off; a slider rests at 40.
export const RENDERERS = Object.freeze({
  label: (e) => [part('wf-text', e.label)],
  heading: (e) => [part('wf-text', e.label)],
  paragraph: (e) => [part('wf-text', e.label), part('wf-line wf-line-long'), part('wf-line')],
  button,
  positive: button,
  negative: button,
  toggle: (e, st = {}) => [part('wf-text', e.label), part(st.checked === false ? 'wf-pill wf-off' : 'wf-pill', '', [part('wf-knob')])],
  checkbox: (e, st = {}) => [part(on('wf-box', st.checked), st.checked ? '✓' : ''), part('wf-text', e.label)],
  radioGroup: (e, st = {}) => itemsOf(e).map((text, i) => item('wf-row', '', [part(on('wf-radio', i === (st.index ?? 0))), part('wf-text', text)], i)),
  dropdown: (e, st = {}) => [
    part('wf-text', itemsOf(e)[st.index ?? 0] ?? e.label), part('wf-chevron'),
    ...(st.open ? [part('wf-menu', '', itemsOf(e).map((text, i) => item(on('wf-row', i === (st.index ?? 0)), text, [], i)))] : []),
  ],
  textField: (e, st = {}) => [part(st.text ? 'wf-text wf-typed' : 'wf-text', st.text === undefined && !st.focus ? e.label : `${st.text ?? ''}${st.focus ? '|' : ''}`)],
  slider: (e, st = {}) => (st.value === undefined ? [part('wf-track', '', [part('wf-fill')]), part('wf-knob')] : [part('wf-track', '', [part('wf-fill', '', [], { style: { width: `${st.value}%` } })]), part('wf-knob', '', [], { style: { left: `${st.value}%` } })]),
  progressBar: () => [part('wf-track', '', [part('wf-fill')])],
  imagePlaceholder: (e) => [part('wf-cross'), part('wf-text', e.label)],
  icon: (e) => [part('wf-text', (e.label || '?').slice(0, 1).toUpperCase())],
  divider: () => [],
  list: (e) => itemsOf(e).map((text) => part('wf-row', text)),
  tabs: (e, st = {}) => itemsOf(e).map((text, i) => item(on('wf-tab', i === (st.index ?? 0)), text, [], i)),
  panel: (e) => [part('wf-caption', e.label)],
  visualElement: () => [], // a container with no drawing of its own
  listItem: (e) => [part('wf-thumb'), part('wf-text', e.label), part('wf-chevron')],
  card: (e) => [part('wf-cross'), part('wf-text', e.label)],
  backdrop: () => [], // a dimmed layer behind a popup
});

const UNITLESS = new Set(['flexGrow', 'flexShrink']);

// An element's stored style as CSS: the keys are CSS properties already; numbers are px, except grow and shrink.
// A line colour also goes to --wf-line, which the component's own strokes (wireframe.css) draw with.
export function cssOf(style = {}) {
  const css = Object.fromEntries(Object.entries(style).map(([k, v]) => [k, typeof v === 'number' && !UNITLESS.has(k) ? `${v}px` : String(v)]));
  if (style.borderColor) css['--wf-line'] = style.borderColor;
  return css;
}

// One element's box: its parts in a layer behind, then `children` (already described) in flow order.
function box(element, options = {}, style, children = []) {
  const { showLinkMark = false, editing = false } = options;
  const isGroup = element.type === 'visualElement';
  const st = options.state?.[element.id];
  const parts = isGroup ? [] : (RENDERERS[element.type] ?? RENDERERS.panel)(element, st);
  if (showLinkMark && element.actionId !== undefined) parts.push(part('wf-link-mark', '↗'));
  const cls = ['wf', `wf-${element.type}`];
  if (isGroup && editing) cls.push('wf-edit');
  if (element.actionId !== undefined) cls.push('wf-linked');
  if (st?.open) cls.push('wf-open');
  return {
    tag: 'div',
    cls: cls.join(' '),
    style,
    data: { id: element.id, type: element.type },
    children: [...(parts.length > 0 ? [part('wf-parts', '', parts)] : []), ...children],
  };
}

// The shape of one element on its own, at x, y, w, h (palette thumbnails and the flat editor canvas).
export function describeElement(element, options) {
  return box(element, options, { position: 'absolute', left: `${element.x}px`, top: `${element.y}px`, width: `${element.w}px`, height: `${element.h}px` });
}

// The shape of a screen tree: nested boxes carrying each element's flex style, for the browser to lay out.
// options: showLinkMark (a mark on linked elements), editing (visual element outlines show),
// state (Play's input state by element id, see RENDERERS).
export function describeScreen(root, options = {}) {
  // Offsets apply to an absolute element only.
  const styleOf = (node) => {
    if (node.style?.position === 'absolute') return cssOf(node.style);
    const { left, top, right, bottom, ...rest } = node.style ?? {};
    return cssOf(rest);
  };
  const walk = (node) => box(node, options, styleOf(node), (node.children ?? []).map(walk));
  const shape = walk(root);
  shape.cls = `${shape.cls} wf-root`;
  return shape;
}

export function toDom(doc, shape) {
  const el = doc.createElement(shape.tag);
  el.className = shape.cls;
  if (shape.text !== undefined) el.textContent = shape.text;
  for (const [k, v] of Object.entries(shape.style ?? {})) {
    if (k.startsWith('--')) el.style.setProperty(k, v);
    else el.style[k] = v;
  }
  if (shape.data) Object.assign(el.dataset, shape.data);
  for (const child of shape.children ?? []) el.append(toDom(doc, child));
  return el;
}

export function renderElement(doc, element, options) {
  return toDom(doc, describeElement(element, options));
}

export function renderScreen(doc, root, options) {
  return toDom(doc, describeScreen(root, options));
}
