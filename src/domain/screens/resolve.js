// How an element's settings resolve: UI Toolkit's default, the catalogue's style, its type's standard, its own.
// An element stores only its own settings; the Resolver reads the rest and drops an own value equal to what it would inherit.
import { COMPONENTS } from './catalogue.js';
import { STYLE_KEYS, resolveStyle } from './layout.js';

const ordered = (style) => Object.fromEntries(STYLE_KEYS.filter((k) => style[k] !== undefined).map((k) => [k, style[k]]));

export class Resolver {
  #standards;

  constructor(standards) { this.#standards = standards; }

  // What an element of `type` has before its own settings: the stored-form style and the unit ('px' or '%').
  inherited(type) {
    const { unit, ...style } = this.#standards.get(type) ?? {};
    return { style: ordered({ ...(COMPONENTS[type]?.style ?? {}), ...style }), unit: unit ?? 'px' };
  }

  // Every setting an element of `type` inherits, UI Toolkit's defaults filled in: what an own value is compared against.
  base(type) { return resolveStyle(this.inherited(type).style); }

  style(e) { return ordered({ ...this.inherited(e.type).style, ...e.style }); }
  unit(e) { return e.unit ?? this.inherited(e.type).unit; }

  // Drops the own settings equal to the inherited ones, through the children.
  prune(node) {
    const base = this.base(node.type);
    node.style = ordered(Object.fromEntries(Object.entries(node.style).filter(([k, v]) => v !== base[k])));
    if (node.unit === this.inherited(node.type).unit) delete node.unit;
    node.children.forEach((c) => this.prune(c));
    return node;
  }

  // A copy of the tree as the page reads it: each style resolved, `unit` '%' or absent, and `own` naming the keys the element sets itself.
  // `byType` keeps each type's inherited settings for the one walk.
  view(node, byType = new Map()) {
    const { unit, style, children, items, ...rest } = node;
    if (!byType.has(node.type)) byType.set(node.type, this.inherited(node.type));
    const inherited = byType.get(node.type);
    const own = [...Object.keys(style), ...(unit !== undefined ? ['unit'] : [])];
    const resolved = (unit ?? inherited.unit) === '%' ? { unit: '%' } : {};
    return { ...rest, ...(items ? { items: [...items] } : {}), ...resolved, style: ordered({ ...inherited.style, ...style }), own, children: children.map((c) => this.view(c, byType)) };
  }
}
