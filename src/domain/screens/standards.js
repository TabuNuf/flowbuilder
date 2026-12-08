// The standard of each component type: the layout settings and colours every element of that type follows unless it sets its own.
// Saved with the screens; label, items and children are not part of it yet.
import { STYLE_KEYS, checkStyle, resolveStyle } from './layout.js';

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

export class Standards {
  #byType = {};
  #types;

  // `types` is the catalogue: each type's starting `style` is what a standard is compared against.
  constructor(types) { this.#types = types; }

  get(type) { return this.#byType[type]; }
  list() { return JSON.parse(JSON.stringify(this.#byType)); }

  set(type, style) {
    if (!Object.hasOwn(this.#types, type)) return refuse(`Unknown component type: ${type}`);
    const clean = checkStandard(style, this.#types[type].style);
    if (clean.ok) this.#byType[type] = clean.style;
    return clean.ok ? { ok: true } : clean;
  }

  clear(type) {
    if (!Object.hasOwn(this.#byType, type)) return refuse('No standard for this type');
    delete this.#byType[type];
    return { ok: true };
  }

  // The `standards` entry of the screens JSON; nothing when none is set.
  toJSON() { return Object.keys(this.#byType).length ? { standards: this.list() } : {}; }

  // Throws on an unknown type or a bad style.
  static fromJSON(data, types) {
    const set = new Standards(types);
    for (const [type, style] of Object.entries(data ?? {})) {
      if (!set.set(type, style).ok) throw new Error(`The standard for ${type} is not valid`);
    }
    return set;
  }
}
