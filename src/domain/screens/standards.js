// The standard of each component type: the layout settings and colours every element of that type follows unless it sets its own.
// Saved with the screens as one flat entry: the style keys, `unit` when '%', and for new elements `label`, `items`, `children`
// (plain subtrees: own settings, no ids, no action link). An entry with style only, the older form, stays valid.
import { STYLE_KEYS, checkStyle, resolveStyle } from './layout.js';
import { ownOf } from './tree.js';

const NOT_STANDARD = ['position', 'left', 'top', 'right', 'bottom'];
const refuse = (reason) => ({ ok: false, reason });

// A style without position and offsets, with the unit when it is '%'; a setting equal to the catalogue's is dropped, a bad one refuses the lot.
function checkStandard(style, catalogue) {
  if (!style || typeof style !== 'object') return refuse('A standard is a set of layout settings');
  const base = resolveStyle(catalogue);
  const out = {};
  for (const key of STYLE_KEYS) {
    if (!Object.hasOwn(style, key) || NOT_STANDARD.includes(key) || style[key] === undefined) continue;
    const res = checkStyle(key, style[key]);
    if (!res.ok) return res;
    if (res.value !== base[key]) out[key] = res.value;
  }
  if (style.unit === '%') out.unit = '%';
  return { ok: true, style: out };
}

const isList = (items) => Array.isArray(items) && items.every((i) => typeof i === 'string');

// A subtree as a standard keeps it: type, label, items, own style and unit, children; a bad node refuses the lot.
function plainTree(node, types) {
  if (!node || typeof node !== 'object' || !Object.hasOwn(types, node.type) || (node.items !== undefined && !isList(node.items))) return null;
  const { style, unit } = ownOf(node);
  const own = {};
  for (const key of STYLE_KEYS) {
    if (style[key] === undefined) continue;
    const res = checkStyle(key, style[key]);
    if (!res.ok) return null;
    own[key] = res.value;
  }
  const children = (node.children ?? []).map((c) => plainTree(c, types));
  if (children.includes(null)) return null;
  return {
    type: node.type, label: String(node.label ?? types[node.type].label), ...(node.items ? { items: [...node.items] } : {}),
    style: own, ...(unit === '%' || unit === 'px' ? { unit } : {}), children,
  };
}

// The starting content of a standard: label and items when they differ from the catalogue's, and the children.
function checkContent(element, type, types) {
  const out = {};
  if (element.label !== undefined && String(element.label) !== types[type].label) out.label = String(element.label);
  if (element.items !== undefined) {
    if (!isList(element.items)) return refuse('Items are a list of text');
    if (JSON.stringify(element.items) !== JSON.stringify(types[type].items)) out.items = [...element.items];
  }
  if (element.children?.length) {
    const children = element.children.map((c) => plainTree(c, types));
    if (children.includes(null)) return refuse('A child of a standard is a component with valid settings');
    out.children = children;
  }
  return { ok: true, content: out };
}

export class Standards {
  #byType = {};
  #types;

  // `types` is the catalogue: each type's starting `style` is what a standard is compared against.
  constructor(types) { this.#types = types; }

  get(type) { return this.#byType[type]; }
  list() { return JSON.parse(JSON.stringify(this.#byType)); }

  // `element`: {style, unit?, label?, items?, children?}, an element as the page reads it (a style is taken as given, children by own settings).
  set(type, element) {
    if (!Object.hasOwn(this.#types, type)) return refuse(`Unknown component type: ${type}`);
    if (!element || typeof element !== 'object') return refuse('A standard is an element');
    const clean = checkStandard({ ...element.style, unit: element.unit }, this.#types[type].style);
    if (!clean.ok) return clean;
    const content = checkContent(element, type, this.#types);
    if (!content.ok) return content;
    this.#byType[type] = { ...clean.style, ...content.content };
    return { ok: true };
  }

  clear(type) {
    if (!Object.hasOwn(this.#byType, type)) return refuse('No standard for this type');
    delete this.#byType[type];
    return { ok: true };
  }

  // The `standards` entry of the screens JSON; nothing when none is set.
  toJSON() { return Object.keys(this.#byType).length ? { standards: this.list() } : {}; }

  // Reads the saved flat entries, the older style-only ones too. Throws on an unknown type or a bad entry.
  static fromJSON(data, types) {
    const set = new Standards(types);
    for (const [type, entry] of Object.entries(data ?? {})) {
      const { label, items, children, unit, ...style } = entry && typeof entry === 'object' ? entry : {};
      if (!set.set(type, { style, unit, label, items, children }).ok) throw new Error(`The standard for ${type} is not valid`);
    }
    return set;
  }
  // The valid entries of saved standards by type; a bad entry or an unknown type is dropped and the rest kept.
  static clean(data, types) {
    const out = {};
    if (!data || typeof data !== 'object' || Array.isArray(data)) return out;
    for (const [type, entry] of Object.entries(data)) {
      try {
        Object.assign(out, Standards.fromJSON({ [type]: entry }, types).list());
      } catch { /* a bad entry is dropped */ }
    }
    return out;
  }
}
