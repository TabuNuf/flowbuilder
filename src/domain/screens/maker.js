// Makes the elements of a screen: new ones from the palette (with their type's standard content), pattern pieces and copies.
// Holds the id counter, so ids stay unique across screens.
import { COMPONENTS } from './catalogue.js';
import { STYLE_KEYS } from './layout.js';
import { ownOf } from './tree.js';

export class Maker {
  seq = 0;
  #standards;

  constructor(standards) { this.#standards = standards; }

  // `fresh`: a new element from the palette, not a pattern piece or a copy. A fresh visual element with no standard
  // starts in %; the share rule (shares.js) gives it its size.
  make(type, label, items = COMPONENTS[type].items, fresh = false) {
    const percent = fresh && type === 'visualElement' && this.#standards.get(type) === undefined;
    return { id: `e${++this.seq}`, type, label, ...(items ? { items: [...items] } : {}), ...(percent ? { unit: '%' } : {}), style: {}, children: [] };
  }

  // A new element of `type`: the standard's label (an explicit `label` wins), items and a fresh copy of its children.
  fresh(type, label) {
    const std = this.#standards.get(type) ?? {};
    const element = this.make(type, label ?? std.label ?? COMPONENTS[type].label, std.items, true);
    element.children = (std.children ?? []).map((c) => this.clone(c));
    return element;
  }

  // A copy of a tree with new ids, a type that is plain (no action link) and the original's own settings.
  clone(tree) {
    const element = this.make(tree.type, tree.label ?? COMPONENTS[tree.type].label, tree.items ?? undefined);
    const { style, unit } = ownOf(tree);
    element.style = Object.fromEntries(STYLE_KEYS.filter((k) => style[k] !== undefined).map((k) => [k, style[k]]));
    if (unit === '%' || unit === 'px') element.unit = unit;
    element.children = (tree.children ?? []).map((c) => this.clone(c));
    return element;
  }
}
