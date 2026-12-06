// Deleting from Flow with no DOM: one link, area or node, or a whole selection as one undo step.
export class Removals {
  #editor;
  #shared;
  #ui;
  #apply;
  #areas;
  #clear;

  // shared: the screen selection the modes share; areas: AreaGestures; clear(): empties the controller's selection.
  constructor({ editor, shared, ui, apply, areas, clear }) {
    this.#editor = editor;
    this.#shared = shared;
    this.#ui = ui;
    this.#apply = apply;
    this.#areas = areas;
    this.#clear = clear;
  }

  // `items` is the selection: [{kind, id}].
  remove(items) {
    if (items.length === 1) return this.#one(items[0]);
    const nodeIds = items.filter((i) => i.kind === 'node').map((i) => i.id);
    const areaIds = items.filter((i) => i.kind === 'area').map((i) => i.id);
    if (!nodeIds.length && !areaIds.length) return;
    const flow = this.#editor.state().flow;
    const screens = flow.nodes.filter((n) => nodeIds.includes(n.id) && n.type === 'screen');
    if (this.#apply(this.#editor.removeNodes(nodeIds, areaIds))?.ok) {
      this.#clear();
      if (nodeIds.includes(this.#shared.get())) this.#shared.select(null);
      if (screens.length) this.#ui.notify(`${screens.length} screens are in the bin`);
    }
    this.#ui.changed();
  }

  #one(target) {
    if (target.kind === 'area') {
      if (this.#areas.remove(target.id)?.ok) this.#clear();
      this.#ui.changed();
    } else if (target.kind === 'link') {
      if (this.#apply(this.#editor.removeLink(target.id))?.ok) this.#clear();
      this.#ui.changed();
    } else {
      this.removeNode(target.id);
    }
  }

  removeNode(id) {
    const node = this.#editor.state().flow.nodes.find((n) => n.id === id);
    if (!node) return;
    const res = this.#apply(this.#editor.removeNode(id));
    if (res?.ok) {
      this.#clear();
      if (this.#shared.get() === id) this.#shared.select(null);
      if (node.type === 'screen') this.#ui.notify(`"${node.name}" is in the bin`);
    }
    this.#ui.changed();
  }
}
