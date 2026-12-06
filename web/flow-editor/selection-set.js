// What is selected in Flow: nothing, one node, area or link, or several nodes and areas. Items are {kind, id}.
// `single` is the lone item (the one the properties panel shows); with several it is null.
export class SelectionSet {
  #items = [];

  get items() { return this.#items; }
  get count() { return this.#items.length; }
  get single() { return this.#items.length === 1 ? this.#items[0] : null; }
  ids() { return new Set(this.#items.map((i) => i.id)); }
  has(id) { return this.#items.some((i) => i.id === id); }

  set(items) { this.#items = items.map((i) => ({ kind: i.kind, id: i.id })); }
  clear() { this.#items = []; }

  // Adds the item, or takes it out when it is in. A link never joins a group, so it is dropped.
  toggle(item) {
    const items = this.#items.filter((i) => i.kind !== 'link');
    const at = items.findIndex((i) => i.id === item.id);
    if (at >= 0) items.splice(at, 1);
    else items.push({ kind: item.kind, id: item.id });
    this.#items = items;
  }

  // Drops items that no longer exist; `exists(item)` says which do.
  prune(exists) { this.#items = this.#items.filter(exists); }
}
