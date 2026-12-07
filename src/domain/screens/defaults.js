// The layout settings a new element of each type starts with, set from an element and saved with the screens.
import { STYLE_KEYS, checkStyle, styleDefault } from './layout.js';

const NOT_DEFAULTED = ['position', 'left', 'top', 'right', 'bottom'];
const refuse = (reason) => ({ ok: false, reason });

// A style without position and offsets, with the unit when it is '%'; a default-valued setting is dropped, a bad one refuses the lot.
function checkDefault(style) {
  if (!style || typeof style !== 'object') return refuse('A default is a set of layout settings');
  const out = {};
  for (const key of STYLE_KEYS) {
    if (!Object.hasOwn(style, key) || NOT_DEFAULTED.includes(key)) continue;
    const res = checkStyle(key, style[key]);
    if (!res.ok) return res;
    if (res.value !== styleDefault(key)) out[key] = res.value;
  }
  if (style.unit === '%') out.unit = '%';
  return { ok: true, style: out };
}

export class TypeDefaults {
  #byType = {};

  get(type) { return this.#byType[type]; }
  list() { return JSON.parse(JSON.stringify(this.#byType)); }

  set(type, style) {
    const clean = checkDefault(style);
    if (clean.ok) this.#byType[type] = clean.style;
    return clean.ok ? { ok: true } : clean;
  }

  clear(type) {
    if (!Object.hasOwn(this.#byType, type)) return refuse('No default for this type');
    delete this.#byType[type];
    return { ok: true };
  }

  // The `defaults` entry of the screens JSON; nothing when none is set.
  toJSON() { return Object.keys(this.#byType).length ? { defaults: this.list() } : {}; }

  // Throws on an unknown type or a bad style; `types` is the catalogue.
  static fromJSON(data, types) {
    const set = new TypeDefaults();
    for (const [type, style] of Object.entries(data ?? {})) {
      const res = Object.hasOwn(types, type) ? set.set(type, style) : refuse('Unknown type');
      if (!res.ok) throw new Error(`The default for ${type} is not valid`);
    }
    return set;
  }
}
