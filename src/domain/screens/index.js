// The screens, one per screen node of the flow, each a tree of elements under a root container laid out as UI Toolkit lays out.
// sync() keeps them in step with the flow without moving what the user placed.
import { COMPONENTS, CLICKABLE_TYPES, SIZE_PRESETS, DEFAULT_SIZE, PATTERNS } from './catalogue.js';
import { STYLE, STYLE_KEYS, ROOT_STYLE_KEYS, parseLength, checkStyle, styleDefault, resolveStyle } from './layout.js';
import { refuse, linked, setStyle, checkSize, setLabel, setItems, setType, setAction, setUnit } from './elements.js';
import { addShares, fillShares, swapShares, isRow, isShare } from './shares.js';
import { loadScreen } from './migrate.js';
import { reconcile } from './sync.js';
import { TypeDefaults } from './defaults.js';
import { ROOT_ID, flatten, locate, findElement, insertAt } from './tree.js';

export { COMPONENTS, CLICKABLE_TYPES, SIZE_PRESETS, DEFAULT_SIZE, PATTERNS };
export { STYLE, STYLE_KEYS, ROOT_STYLE_KEYS, parseLength, checkStyle, styleDefault, resolveStyle };
export { ROOT_ID, flatten, findElement };
export { isShare };

const copy = (value) => JSON.parse(JSON.stringify(value));
const emptyRoot = () => ({ id: ROOT_ID, type: 'screen', style: {}, children: [] });

export class ScreenSet {
  #seq = 0;
  #screens = {};
  #defaults = new TypeDefaults();

  ids() { return Object.keys(this.#screens); }
  get(screenId) { return this.#screens[screenId] ? copy(this.#screens[screenId]) : null; }

  // Brings the screens in line with the flow: a screen per screen node, a button per action leaving it.
  // A generated button whose action is gone leaves its children in its place.
  sync(flow) {
    reconcile(this.#screens, flow, () => ({ size: { ...DEFAULT_SIZE }, root: emptyRoot() }), (name) => this.#make('button', name, undefined, true));
  }

  // Puts back a layout that came out of the flow's bin; the next sync reconciles it with the flow.
  put(screenId, layout) {
    const loaded = loadScreen(layout, this.#seq, false);
    if (!loaded) return refuse('Not a screen layout');
    this.#seq = loaded.seq;
    this.#screens[screenId] = loaded.screen;
    return { ok: true };
  }

  setSize(screenId, w, h) {
    const screen = this.#screens[screenId];
    if (!screen) return refuse('No such screen');
    if (!SIZE_PRESETS.some((p) => p.w === w && p.h === h)) return refuse('Pick one of the canvas sizes');
    screen.size = { w, h };
    return { ok: true };
  }

  // A new component goes into `parentId` (the root by default) at `index` (last by default), relative, at its catalogue size.
  addElement(screenId, type, { parentId = ROOT_ID, index, label } = {}) {
    const def = COMPONENTS[type];
    if (!def) return refuse(`Unknown component type: ${type}`);
    const parent = this.#container(screenId, parentId);
    if (!parent.ok) return parent;
    const element = this.#make(type, label ?? def.label, undefined, true);
    const placed = insertAt(parent.element.children, element, index);
    if (placed.ok) addShares(parent.element, [element]);
    return placed.ok ? { ok: true, id: element.id } : placed;
  }

  // Inserts a pattern as one subtree into `parentId` at `index`; returns the root element's id.
  insertPattern(screenId, patternId, { parentId = ROOT_ID, index } = {}) {
    const pattern = PATTERNS[patternId];
    if (!pattern) return refuse(`Unknown pattern: ${patternId}`);
    const parent = this.#container(screenId, parentId);
    if (!parent.ok) return parent;
    const build = (n) => {
      const element = this.#make(n.type, n.label, n.items);
      element.style = Object.fromEntries(STYLE_KEYS.map((k) => [k, { ...element.style, ...n.style }[k]]).filter(([, v]) => v !== undefined));
      element.children = n.children.map(build);
      return element;
    };
    const seq = this.#seq;
    const root = build(pattern.root);
    const placed = insertAt(parent.element.children, root, index);
    if (!placed.ok) { this.#seq = seq; return placed; }
    return { ok: true, id: root.id };
  }

  // Puts copies of `subtrees` (plain trees from a copy) into `parentId` from `index` on, with new ids; a copy of a generated
  // element is a plain element of the same type. Returns the new root ids. Refuses the lot on a bad parent, index or subtree.
  pasteElements(screenId, subtrees, { parentId = ROOT_ID, index } = {}) {
    const parent = this.#container(screenId, parentId);
    if (!parent.ok) return parent;
    if (!Array.isArray(subtrees) || subtrees.length === 0 || !subtrees.every((t) => t && COMPONENTS[t.type])) return refuse('Nothing to paste');
    const seq = this.#seq;
    const children = parent.element.children;
    const before = children.length;
    const ids = [];
    for (const [i, tree] of subtrees.entries()) {
      const element = this.#clone(tree);
      const placed = insertAt(children, element, index === undefined ? undefined : index + i);
      if (!placed.ok) { children.splice(before); this.#seq = seq; return placed; }
      ids.push(element.id);
    }
    addShares(parent.element, children.filter((c) => ids.includes(c.id)));
    return { ok: true, ids };
  }

  // Each element, with its children, copied in place as its next sibling; returns the copies' ids in the order asked.
  duplicateElements(screenId, ids) {
    const screen = this.#screens[screenId];
    if (!screen) return refuse('No such screen');
    if (!Array.isArray(ids) || ids.length === 0 || ids.some((id) => id === ROOT_ID || !locate(screen.root, id))) return refuse('No such element');
    const seq = this.#seq;
    const made = new Map(); // parent -> its new copies
    const copies = ids.map((id) => {
      const { element, parent } = locate(screen.root, id);
      const twin = this.#clone(element);
      parent.children.splice(parent.children.indexOf(element) + 1, 0, twin);
      made.set(parent, [...(made.get(parent) ?? []), twin]);
      return twin.id;
    });
    made.forEach((joined, parent) => addShares(parent, joined, { cross: false }));
    return seq === this.#seq ? refuse('No such element') : { ok: true, ids: copies };
  }

  // Moves an element into `parentId`, ending at `index` among its new siblings (last when undefined); never into itself or its own subtree.
  placeElement(screenId, elementId, parentId, index) {
    const screen = this.#screens[screenId];
    const found = screen && elementId !== ROOT_ID ? locate(screen.root, elementId) : null;
    if (!found) return refuse('No such element');
    const target = this.#container(screenId, parentId);
    if (!target.ok) return target;
    if (locate(found.element, parentId)) return refuse('An element cannot go inside itself');
    const siblings = found.parent.children;
    const from = siblings.indexOf(found.element);
    siblings.splice(from, 1);
    const placed = insertAt(target.element.children, found.element, index);
    if (!placed.ok) siblings.splice(from, 0, found.element);
    else if (found.parent !== target.element) { if (isShare(found.element)) fillShares(found.parent); addShares(target.element, [found.element]); }
    return placed;
  }

  // The element's own fields change in elements.js; ScreenSet finds the element (the root takes style only).
  setElementStyle(screenId, elementId, partial) {
    const e = this.#find(screenId, elementId);
    if (!e) return refuse('No such element');
    const row = isRow(e);
    const res = setStyle(e, partial);
    if (res.ok && isRow(e) !== row) swapShares(e);
    return res;
  }

  // A corner handle's resize: width and height in px, or 'n%' strings.
  resizeElement(screenId, elementId, w, h) {
    const size = this.#edit(screenId, elementId, () => checkSize(w, h));
    return size.ok ? this.setElementStyle(screenId, elementId, { width: w, height: h }) : size;
  }

  // Switches an element between px and %, converting width and height from its measured box; `measure` is {box, parent}.
  setElementUnit(screenId, elementId, unit, measure) { return this.#edit(screenId, elementId, (e) => setUnit(e, unit, measure)); }

  setElementLabel(screenId, elementId, label) { return this.#edit(screenId, elementId, (e) => setLabel(e, label)); }
  setElementItems(screenId, elementId, items) { return this.#edit(screenId, elementId, (e) => setItems(e, items)); }
  setElementType(screenId, elementId, type) { return this.#edit(screenId, elementId, (e) => setType(e, type)); }

  // The layout settings new elements of each type start with: type to style.
  defaults() { return this.#defaults.list(); }

  // Stores `style` (all but position and offsets) as the default for `type`.
  // `style.unit` may be '%'.
  setTypeDefault(type, style) {
    return COMPONENTS[type] ? this.#defaults.set(type, style) : refuse(`Unknown component type: ${type}`);
  }

  clearTypeDefault(type) { return this.#defaults.clear(type); }

  // Removes the element with its children. Returns the ids of the actions of the generated elements among them (the
  // element itself included): the caller deletes those from the flow, as one step with this.
  removeElement(screenId, elementId) {
    const screen = this.#screens[screenId];
    const found = screen && elementId !== ROOT_ID ? locate(screen.root, elementId) : null;
    if (!found) return refuse('No such element');
    const actionIds = [found.element, ...flatten(found.element)].filter(linked).map((e) => e.actionId);
    found.parent.children.splice(found.parent.children.indexOf(found.element), 1);
    if (isShare(found.element)) fillShares(found.parent);
    return { ok: true, actionIds };
  }

  // Makes a plain clickable element the generated element of `actionId`, or with null makes a generated one plain.
  setElementAction(screenId, elementId, actionId) {
    const taken = this.ids().some((id) => flatten(this.#screens[id].root).some((x) => x.actionId === actionId));
    return this.#edit(screenId, elementId, (e) => setAction(e, actionId, taken));
  }

  toJSON() { return copy({ seq: this.#seq, screens: this.#screens, ...this.#defaults.toJSON() }); }

  // A screen in the old flat form is reflowed into the tree; one that is neither form is refused.
  static fromJSON(data) {
    const set = new ScreenSet();
    if (!data || typeof data.screens !== 'object' || data.screens === null) throw new Error('The file has no screens');
    set.#seq = Number(data.seq) || 0;
    set.#defaults = TypeDefaults.fromJSON(data.defaults, COMPONENTS);
    for (const [id, s] of Object.entries(data.screens)) {
      const loaded = loadScreen(s, set.#seq, true);
      if (!loaded) throw new Error(`Screen ${id} is not a screen layout`);
      set.#seq = loaded.seq;
      set.#screens[id] = loaded.screen;
    }
    return set;
  }

  // `withDefault`: a new element of its own, not a pattern piece or a copy, so it starts with the type's default.
  // A visual element with no default starts in %; the share rule (shares.js) gives it its size.
  #make(type, label, items = COMPONENTS[type].items, withDefault = false) {
    const { unit, ...own } = (withDefault ? this.#defaults.get(type) : undefined) ?? {};
    const style = { ...COMPONENTS[type].style, ...own };
    const fresh = withDefault && type === 'visualElement' && this.#defaults.get(type) === undefined;
    return { id: `e${++this.#seq}`, type, label, ...(items ? { items: [...items] } : {}), ...(unit === '%' || fresh ? { unit: '%' } : {}), style, children: [] };
  }

  // A copy of a tree with new ids, a type that is plain (no action link) and nothing else of the original's identity.
  #clone(tree) {
    const element = this.#make(tree.type, tree.label ?? COMPONENTS[tree.type].label, tree.items ?? undefined);
    element.style = copy(tree.style ?? {});
    if (tree.unit === '%') element.unit = '%'; else delete element.unit;
    element.children = (tree.children ?? []).map((c) => this.#clone(c));
    return element;
  }

  #find(screenId, elementId) {
    const screen = this.#screens[screenId];
    return screen ? findElement(screen.root, elementId) : null;
  }

  // An element that is a component, never the screen root.
  #component(screenId, elementId) {
    return elementId === ROOT_ID ? null : this.#find(screenId, elementId);
  }

  // Runs `change` on a component element, never the screen root; refuses when there is no such element.
  #edit(screenId, elementId, change) {
    const e = this.#component(screenId, elementId);
    return e ? change(e) : refuse('No such element');
  }

  #container(screenId, parentId) {
    if (!this.#screens[screenId]) return refuse('No such screen');
    const element = this.#find(screenId, parentId);
    return element ? { ok: true, element } : refuse('No such container');
  }
}
