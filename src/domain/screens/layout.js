// The layout settings of an element, named and valued as UI Toolkit names them, so the export maps one to one.
// Only values that differ from the default are stored; an element without a key has UI Toolkit's default.
import { cleanColour } from '../flow/index.js';

const deepFreeze = (value) => {
  if (value && typeof value === 'object') Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
};

// kind: 'enum' (one of values), 'length' (a number of px or 'n%', plus the keywords listed), 'number' (at least min).
// group: where the setting belongs in the panel; the screen root takes only container settings and padding.
const choice = (group, values, name) => ({ kind: 'enum', group, name, values, default: values[0] });
const length = (group, name, { keywords = ['auto'], fallback = keywords[0], negative = false } = {}) => ({ kind: 'length', group, name, keywords, negative, default: fallback });
const number = (group, name, fallback) => ({ kind: 'number', group, name, min: 0, default: fallback });
const offset = (name) => length('position', name, { negative: true });
const margin = (name) => length('spacing', name, { keywords: [], fallback: 0, negative: true });
const padding = (name) => length('spacing', name, { keywords: [], fallback: 0 });

export const STYLE = deepFreeze({
  position: choice('position', ['relative', 'absolute'], 'Position'),
  left: offset('Left'),
  top: offset('Top'),
  right: offset('Right'),
  bottom: offset('Bottom'),
  width: length('size', 'Width'),
  height: length('size', 'Height'),
  minWidth: length('size', 'Min width'),
  minHeight: length('size', 'Min height'),
  maxWidth: length('size', 'Max width', { keywords: ['none'] }),
  maxHeight: length('size', 'Max height', { keywords: ['none'] }),
  flexDirection: choice('container', ['column', 'row', 'column-reverse', 'row-reverse'], 'Direction'),
  flexWrap: choice('container', ['nowrap', 'wrap', 'wrap-reverse'], 'Wrap'),
  justifyContent: choice('container', ['flex-start', 'center', 'flex-end', 'space-between', 'space-around'], 'Justify content'),
  alignItems: choice('container', ['stretch', 'flex-start', 'center', 'flex-end'], 'Align items'),
  alignContent: choice('container', ['flex-start', 'center', 'flex-end', 'stretch'], 'Align content'),
  alignSelf: choice('item', ['auto', 'flex-start', 'center', 'flex-end', 'stretch'], 'Align self'),
  flexGrow: number('item', 'Grow', 0),
  flexShrink: number('item', 'Shrink', 1),
  flexBasis: length('item', 'Basis'),
  marginLeft: margin('Margin left'),
  marginTop: margin('Margin top'),
  marginRight: margin('Margin right'),
  marginBottom: margin('Margin bottom'),
  paddingLeft: padding('Padding left'),
  paddingTop: padding('Padding top'),
  paddingRight: padding('Padding right'),
  paddingBottom: padding('Padding bottom'),
  backgroundColor: { kind: 'color', group: 'appearance', name: 'Fill', default: undefined },
  borderColor: { kind: 'color', group: 'appearance', name: 'Line', default: undefined },
  color: { kind: 'color', group: 'appearance', name: 'Text', default: undefined },
});

export const STYLE_KEYS = Object.freeze(Object.keys(STYLE));

// The keys the screen root takes: it is the canvas, so it has no position, size or item settings of its own.
export const ROOT_STYLE_KEYS = Object.freeze(STYLE_KEYS.filter((k) => STYLE[k].group === 'container' || k.startsWith('padding')));

const ok = (value) => ({ ok: true, value });
const refuse = (reason) => ({ ok: false, reason });
const NUMBER = /^(-?\d+(?:\.\d+)?|-?\.\d+)$/;

// Reads a length: a keyword from `keywords`, a number (px), a numeric string with or without 'px', or 'n%'.
// Returns the stored form: the keyword, a number for px, or the string 'n%'.
export function parseLength(input, { keywords = ['auto'], negative = false } = {}) {
  const text = typeof input === 'string' ? input.trim().toLowerCase() : input;
  if (keywords.includes(text)) return ok(text);
  let n;
  let percent = false;
  if (typeof text === 'number') n = text;
  else if (typeof text === 'string') {
    percent = text.endsWith('%');
    const digits = percent ? text.slice(0, -1).trim() : text.replace(/px$/, '').trim();
    if (NUMBER.test(digits)) n = Number(digits);
  }
  const words = [...keywords, 'a number of px', 'a percentage like 50%'];
  if (!Number.isFinite(n)) return refuse(`A length is ${words.slice(0, -1).join(', ')} or ${words.at(-1)}`);
  if (n < 0 && !negative) return refuse('This length cannot be negative');
  if (Object.is(n, -0)) n = 0;
  return ok(percent ? `${n}%` : n);
}

// Checks one setting and returns the value to store; refuses an unknown key or a value the key does not take.
export function checkStyle(key, value) {
  const spec = Object.hasOwn(STYLE, key) ? STYLE[key] : null;
  if (!spec) return refuse(`Unknown layout setting: ${key}`);
  if (spec.kind === 'enum') {
    return spec.values.includes(value) ? ok(value) : refuse(`${spec.name} is one of ${spec.values.join(', ')}`);
  }
  if (spec.kind === 'color') {
    const colour = typeof value === 'string' ? cleanColour(value) : undefined;
    return colour ? ok(colour) : refuse(`${spec.name} colour is #rrggbb, #rrggbbaa or none`);
  }
  if (spec.kind === 'number') {
    const n = typeof value === 'string' && NUMBER.test(value.trim()) ? Number(value) : value;
    return typeof n === 'number' && Number.isFinite(n) && n >= spec.min ? ok(n) : refuse(`${spec.name} is a number of at least ${spec.min}`);
  }
  const res = parseLength(value, spec);
  return res.ok ? res : refuse(`${spec.name}: ${res.reason.charAt(0).toLowerCase()}${res.reason.slice(1)}`);
}

export const styleDefault = (key) => STYLE[key]?.default;

// Every setting of an element, its stored values over the defaults: what a renderer lays out from.
export function resolveStyle(style = {}) {
  return Object.fromEntries(STYLE_KEYS.map((k) => [k, Object.hasOwn(style, k) ? style[k] : STYLE[k].default]));
}
