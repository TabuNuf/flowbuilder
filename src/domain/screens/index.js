// The screens, one per screen node of the flow, each a tree of elements under a root container laid out as UI Toolkit lays out.
// sync() keeps them in step with the flow without moving what the user placed.
import { COMPONENTS, CLICKABLE_TYPES, SIZE_PRESETS, DEFAULT_SIZE, PATTERNS } from './catalogue.js';
import { STYLE, STYLE_KEYS, ROOT_STYLE_KEYS, parseLength, checkStyle, styleDefault, resolveStyle } from './layout.js';
import { migrateScreen, isOldScreen } from './migrate.js';
import { TypeDefaults } from './defaults.js';
import { ROOT_ID, flatten, locate, findElement, isScreenTree, normalise, dropRelativeOffsets } from './tree.js';

export { COMPONENTS, CLICKABLE_TYPES, SIZE_PRESETS, DEFAULT_SIZE, PATTERNS };
export { STYLE, STYLE_KEYS, ROOT_STYLE_KEYS, parseLength, checkStyle, styleDefault, resolveStyle };
export { ROOT_ID, flatten, findElement };

const MIN_SIZE = 8;
const OFFSETS = ['left', 'top', 'right', 'bottom'];

const refuse = (reason) => ({ ok: false, reason });
const copy = (value) => JSON.parse(JSON.stringify(value));
const emptyRoot = () => ({ id: ROOT_ID, type: 'screen', style: {}, children: [] });
const linked = (e) => e.actionId !== undefined;

// Puts `element` among `children` at `index`; undefined means last. Refuses an index outside 0..length.
function insertAt(children, element, index) {
  const at = index === undefined ? children.length : index;
  if (!Number.isInteger(at) || at < 0 || at > children.length) return refuse(`An index is a whole number from 0 to ${children.length}`);
  children.splice(at, 0, element);
  return { ok: true };
}

export class ScreenSet {
  #seq = 0;
  #screens = {};
  #defaults = new TypeDefaults();

  ids() { return Object.keys(this.#screens); }
  get(screenId) { return this.#screens[screenId] ? copy(this.#screens[screenId]) : null; }

  // Brings the screens in line with the flow: a screen per screen node, a button per action leaving it.
  // A generated button whose action is gone leaves its children in its place.
  sync(flow) {
    const screenNodes = flow.nodes().filter((n) => n.type === 'screen');
    for (const id of Object.keys(this.#screens)) {
      if (!screenNodes.some((n) => n.id === id)) delete this.#screens[id];
    }
    for (const node of screenNodes) {
      const screen = (this.#screens[node.id] ??= { size: { ...DEFAULT_SIZE }, root: emptyRoot() });
      const actions = flow.screenActions(node.id);
      for (const e of flatten(screen.root)) {
        if (!linked(e) || actions.some((a) => a.id === e.actionId)) continue;
        const { parent } = locate(screen.root, e.id);
        parent.children.splice(parent.children.indexOf(e), 1, ...e.children);
      }
      const elements = flatten(screen.root);
      for (const action of actions) {
        const found = elements.find((e) => e.actionId === action.id);
        if (found) { found.label = action.name; continue; }
        screen.root.children.push({ ...this.#make('button', action.name, undefined, true), actionId: action.id });
      }
    }
  }

  // Puts back a layout that came out of the flow's bin; the next sync reconciles it with the flow.
  put(screenId, layout) {
    if (layout && layout.size && isOldScreen(layout)) {
      const moved = migrateScreen(copy(layout), this.#seq);
      this.#seq = moved.seq;
      this.#screens[screenId] = moved.screen;
      return { ok: true };
    }
    if (!layout || !layout.size || !isScreenTree(layout.root)) return refuse('Not a screen layout');
    this.#screens[screenId] = { size: { ...layout.size }, root: normalise(copy(layout.root)) };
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
    return { ok: true, ids };
  }

  // Each element, with its children, copied in place as its next sibling; returns the copies' ids in the order asked.
  duplicateElements(screenId, ids) {
    const screen = this.#screens[screenId];
    if (!screen) return refuse('No such screen');
    if (!Array.isArray(ids) || ids.length === 0 || ids.some((id) => id === ROOT_ID || !locate(screen.root, id))) return refuse('No such element');
    const seq = this.#seq;
    const copies = ids.map((id) => {
      const { element, parent } = locate(screen.root, id);
      const made = this.#clone(element);
      parent.children.splice(parent.children.indexOf(element) + 1, 0, made);
      return made.id;
    });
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
    return placed;
  }

  // Changes some layout settings at once: null clears a key, a default value is not stored. One bad value refuses them all.
  setElementStyle(screenId, elementId, partial) {
    const e = this.#find(screenId, elementId);
    if (!e) return refuse('No such element');
    if (!partial || typeof partial !== 'object') return refuse('A layout change is a set of settings');
    const next = { ...e.style };
    for (const [key, value] of Object.entries(partial)) {
      if (e.id === ROOT_ID && Object.hasOwn(STYLE, key) && !ROOT_STYLE_KEYS.includes(key)) return refuse(`The screen root has no ${STYLE[key].name.toLowerCase()} setting`);
      if (value === null && Object.hasOwn(STYLE, key)) { delete next[key]; continue; }
      const res = checkStyle(key, value);
      if (!res.ok) return res;
      if (res.value === styleDefault(key)) delete next[key];
      else next[key] = res.value;
    }
    // A relative element sits in the flow, so changing to it drops any offsets.
    if ('position' in partial && next.position !== 'absolute') for (const k of OFFSETS) delete next[k];
    e.style = Object.fromEntries(STYLE_KEYS.filter((k) => Object.hasOwn(next, k)).map((k) => [k, next[k]]));
    return { ok: true };
  }

  // A corner handle's resize: width and height in px.
  resizeElement(screenId, elementId, w, h) {
    const e = this.#find(screenId, elementId);
    if (!e || e.id === ROOT_ID) return refuse('No such element');
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < MIN_SIZE || h < MIN_SIZE) return refuse(`A size is at least ${MIN_SIZE} wide and high`);
    return this.setElementStyle(screenId, elementId, { width: w, height: h });
  }

  // A generated element is named by its action, so its label changes through the action.
  setElementLabel(screenId, elementId, label) {
    const e = this.#component(screenId, elementId);
    if (!e) return refuse('No such element');
    if (linked(e)) return refuse('Rename the action to relabel this element');
    e.label = String(label);
    return { ok: true };
  }

  setElementItems(screenId, elementId, items) {
    const e = this.#component(screenId, elementId);
    if (!e) return refuse('No such element');
    if (!e.items) return refuse('This component has no items');
    e.items = items.map(String);
    return { ok: true };
  }

  setElementType(screenId, elementId, type) {
    const e = this.#component(screenId, elementId);
    if (!e) return refuse('No such element');
    if (!COMPONENTS[type]) return refuse(`Unknown component type: ${type}`);
    if (linked(e) && !CLICKABLE_TYPES.includes(type)) return refuse('A generated element stays clickable');
    e.type = type;
    if (COMPONENTS[type].items) e.items ??= [...COMPONENTS[type].items];
    else delete e.items;
    return { ok: true };
  }

  // The layout settings new elements of each type start with: type to style.
  defaults() { return this.#defaults.list(); }

  // Stores `style` (all but position and offsets) as the default for `type`.
  setTypeDefault(type, style) {
    return COMPONENTS[type] ? this.#defaults.set(type, style) : refuse(`Unknown component type: ${type}`);
  }

  clearTypeDefault(type) { return this.#defaults.clear(type); }

  // Removes the element with its children; refused while a generated element is among them.
  removeElement(screenId, elementId) {
    const screen = this.#screens[screenId];
    const found = screen && elementId !== ROOT_ID ? locate(screen.root, elementId) : null;
    if (!found) return refuse('No such element');
    if (linked(found.element)) return refuse('Delete the action to remove this element');
    const inside = flatten(found.element).find(linked);
    if (inside) return refuse(`Delete the action "${inside.label}" first: its element is inside this one`);
    found.parent.children.splice(found.parent.children.indexOf(found.element), 1);
    return { ok: true };
  }

  toJSON() { return copy({ seq: this.#seq, screens: this.#screens, ...this.#defaults.toJSON() }); }

  // A screen in the old flat form is reflowed into the tree; one that is neither form is refused.
  static fromJSON(data) {
    const set = new ScreenSet();
    if (!data || typeof data.screens !== 'object' || data.screens === null) throw new Error('The file has no screens');
    set.#seq = Number(data.seq) || 0;
    set.#defaults = TypeDefaults.fromJSON(data.defaults, COMPONENTS);
    for (const [id, s] of Object.entries(data.screens)) {
      if (s && s.size && isOldScreen(s)) {
        const moved = migrateScreen(copy(s), set.#seq);
        set.#seq = moved.seq;
        set.#screens[id] = moved.screen;
      } else if (s && s.size && isScreenTree(s.root)) {
        set.#screens[id] = { size: { ...s.size }, root: dropRelativeOffsets(normalise(copy(s.root))) };
      } else throw new Error(`Screen ${id} is not a screen layout`);
    }
    return set;
  }

  // `withDefault`: a new element of its own, not a pattern piece or a copy, so it starts with the type's default.
  #make(type, label, items = COMPONENTS[type].items, withDefault = false) {
    const style = { ...COMPONENTS[type].style, ...(withDefault ? this.#defaults.get(type) : {}) };
    return { id: `e${++this.#seq}`, type, label, ...(items ? { items: [...items] } : {}), style, children: [] };
  }

  // A copy of a tree with new ids, a type that is plain (no action link) and nothing else of the original's identity.
  #clone(tree) {
    const element = this.#make(tree.type, tree.label ?? COMPONENTS[tree.type].label, tree.items ?? undefined);
    element.style = copy(tree.style ?? {});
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

  #container(screenId, parentId) {
    if (!this.#screens[screenId]) return refuse('No such screen');
    const element = this.#find(screenId, parentId);
    return element ? { ok: true, element } : refuse('No such container');
  }
}
