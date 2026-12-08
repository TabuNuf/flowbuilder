// The screens, one per screen node of the flow, each a tree of elements under a root container laid out as UI Toolkit lays out.
// sync() keeps them in step with the flow without moving what the user placed.
import { COMPONENTS, CLICKABLE_TYPES, SIZE_PRESETS, DEFAULT_SIZE, PATTERNS } from './catalogue.js';
import { STYLE, STYLE_KEYS, ROOT_STYLE_KEYS, parseLength, checkStyle, styleDefault, resolveStyle } from './layout.js';
import { refuse, linked, setStyle, checkSize, setLabel, setItems, setType, setAction, setUnit } from './elements.js';
import { addShares, fillShares, swapShares, isRow, isShare } from './shares.js';
import { loadScreen } from './migrate.js';
import { reconcile } from './sync.js';
import { Standards } from './standards.js';
import { Resolver } from './resolve.js';
import { watchShares, resetOwn } from './restyle.js';
import { ROOT_ID, flatten, locate, findElement, insertAt, ownOf } from './tree.js';

export { COMPONENTS, CLICKABLE_TYPES, SIZE_PRESETS, DEFAULT_SIZE, PATTERNS };
export { STYLE, STYLE_KEYS, ROOT_STYLE_KEYS, parseLength, checkStyle, styleDefault, resolveStyle };
export { ROOT_ID, flatten, findElement };
export { isShare };

const copy = (value) => JSON.parse(JSON.stringify(value));
const emptyRoot = () => ({ id: ROOT_ID, type: 'screen', style: {}, children: [] });

// Every element stores only its own settings; the rest resolve from the catalogue and its type's standard (resolve.js).
export class ScreenSet {
  #seq = 0;
  #screens = {};
  #standards = new Standards(COMPONENTS);
  #r = new Resolver(this.#standards);

  ids() { return Object.keys(this.#screens); }

  // The screen as the page reads it: styles resolved, each element with `own`, the keys it sets itself.
  get(screenId) {
    const screen = this.#screens[screenId];
    return screen ? { size: { ...screen.size }, root: this.#r.view(screen.root) } : null;
  }

  // The screen as saved: own settings only, the form put() takes back.
  layout(screenId) { return this.#screens[screenId] ? copy(this.#screens[screenId]) : null; }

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
    this.#r.prune(loaded.screen.root);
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
    if (placed.ok) this.#settle(screenId, () => addShares(parent.element, [element], {}, this.#r));
    return placed.ok ? { ok: true, id: element.id } : placed;
  }

  // Inserts a pattern as one subtree into `parentId` at `index`; returns the root element's id.
  insertPattern(screenId, patternId, { parentId = ROOT_ID, index } = {}) {
    const pattern = PATTERNS[patternId];
    if (!pattern) return refuse(`Unknown pattern: ${patternId}`);
    const parent = this.#container(screenId, parentId);
    if (!parent.ok) return parent;
    // A piece keeps the pattern node's style as its own and follows its type's standard for the rest.
    const build = (n) => {
      const element = this.#make(n.type, n.label, n.items);
      element.style = Object.fromEntries(STYLE_KEYS.map((k) => [k, n.style[k]]).filter(([, v]) => v !== undefined));
      element.children = n.children.map(build);
      return element;
    };
    const seq = this.#seq;
    const root = this.#r.prune(build(pattern.root));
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
    this.#settle(screenId, () => addShares(parent.element, children.filter((c) => ids.includes(c.id)), {}, this.#r));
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
    this.#settle(screenId, () => made.forEach((joined, parent) => addShares(parent, joined, { cross: false }, this.#r)));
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
    else if (found.parent !== target.element) {
      this.#settle(screenId, () => { if (isShare(found.element, this.#r)) fillShares(found.parent, this.#r); addShares(target.element, [found.element], {}, this.#r); });
    }
    return placed;
  }

  // The element's own fields change in elements.js; ScreenSet finds the element (the root takes style only).
  setElementStyle(screenId, elementId, partial) {
    const e = this.#find(screenId, elementId);
    if (!e) return refuse('No such element');
    const row = isRow(e, this.#r);
    const res = setStyle(e, partial, this.#r.base(e.type));
    if (res.ok) this.#settle(screenId, () => { if (isRow(e, this.#r) !== row) swapShares(e, this.#r); });
    return res;
  }

  // A corner handle's resize: width and height in px, or 'n%' strings.
  resizeElement(screenId, elementId, w, h) {
    const size = this.#edit(screenId, elementId, () => checkSize(w, h));
    return size.ok ? this.setElementStyle(screenId, elementId, { width: w, height: h }) : size;
  }

  // Switches an element between px and %, converting width and height from its measured box; `measure` is {box, parent}.
  setElementUnit(screenId, elementId, unit, measure) {
    const res = this.#edit(screenId, elementId, (e) => setUnit(e, unit, measure, resolveStyle(this.#r.style(e))));
    if (res.ok) this.#settle(screenId);
    return res;
  }

  setElementLabel(screenId, elementId, label) { return this.#edit(screenId, elementId, (e) => setLabel(e, label)); }
  setElementItems(screenId, elementId, items) { return this.#edit(screenId, elementId, (e) => setItems(e, items)); }
  setElementType(screenId, elementId, type) {
    const res = this.#edit(screenId, elementId, (e) => setType(e, type));
    if (res.ok) this.#settle(screenId);
    return res;
  }

  // Each type's standard: type to style.
  standards() { return this.#standards.list(); }

  // Makes `style` (all but position and offsets; `unit` may be '%') the standard for `type`; every element of it restyles.
  setStandard(type, style) { return this.#restandard(type, () => this.#standards.set(type, style)); }

  clearStandard(type) { return this.#restandard(type, () => this.#standards.clear(type)); }

  // Clears every own setting of the elements but position and offsets, so they follow the standard. A % share keeps its size.
  resetToStandard(screenId, ids) {
    const screen = this.#screens[screenId];
    if (!screen) return refuse('No such screen');
    const targets = (Array.isArray(ids) ? ids : []).map((id) => (id === ROOT_ID ? null : findElement(screen.root, id)));
    if (targets.length === 0 || targets.includes(null)) return refuse('No such element');
    this.#settle(screenId, () => resetOwn(screen.root, targets, this.#r));
    return { ok: true };
  }

  // Removes the element with its children. Returns the ids of the actions of the generated elements among them (the
  // element itself included): the caller deletes those from the flow, as one step with this.
  removeElement(screenId, elementId) {
    const screen = this.#screens[screenId];
    const found = screen && elementId !== ROOT_ID ? locate(screen.root, elementId) : null;
    if (!found) return refuse('No such element');
    const actionIds = [found.element, ...flatten(found.element)].filter(linked).map((e) => e.actionId);
    found.parent.children.splice(found.parent.children.indexOf(found.element), 1);
    if (isShare(found.element, this.#r)) this.#settle(screenId, () => fillShares(found.parent, this.#r));
    return { ok: true, actionIds };
  }

  // Makes a plain clickable element the generated element of `actionId`, or with null makes a generated one plain.
  setElementAction(screenId, elementId, actionId) {
    const taken = this.ids().some((id) => flatten(this.#screens[id].root).some((x) => x.actionId === actionId));
    return this.#edit(screenId, elementId, (e) => setAction(e, actionId, taken));
  }

  // Own settings only, plus `standards` when one is set.
  toJSON() { return copy({ seq: this.#seq, screens: this.#screens, ...this.#standards.toJSON() }); }

  // A screen in the old flat form is reflowed into the tree; one that is neither form is refused. An older file's `defaults`
  // load as standards, and own settings equal to the inherited ones are dropped.
  static fromJSON(data) {
    const set = new ScreenSet();
    if (!data || typeof data.screens !== 'object' || data.screens === null) throw new Error('The file has no screens');
    set.#seq = Number(data.seq) || 0;
    set.#standards = Standards.fromJSON(data.standards ?? data.defaults, COMPONENTS);
    set.#r = new Resolver(set.#standards);
    for (const [id, s] of Object.entries(data.screens)) {
      const loaded = loadScreen(s, set.#seq, true);
      if (!loaded) throw new Error(`Screen ${id} is not a screen layout`);
      set.#seq = loaded.seq;
      set.#screens[id] = loaded.screen;
      set.#r.prune(loaded.screen.root);
    }
    return set;
  }

  // Changes a standard and restyles every element of its type, keeping the share rule; one step for the caller.
  #restandard(type, change) {
    if (!COMPONENTS[type]) return refuse(`Unknown component type: ${type}`);
    const settles = Object.values(this.#screens).map((s) => watchShares(s.root, flatten(s.root).filter((e) => e.type === type), this.#r));
    const res = change();
    if (!res.ok) return res;
    settles.forEach((settle) => settle());
    for (const id of this.ids()) this.#settle(id);
    return res;
  }

  // Runs the share rule's `step` (if any), then drops the screen's own settings that equal the inherited ones.
  #settle(screenId, step) {
    step?.();
    this.#r.prune(this.#screens[screenId].root);
  }

  // `fresh`: a new element from the palette, not a pattern piece or a copy. A fresh visual element with no standard
  // starts in %; the share rule (shares.js) gives it its size.
  #make(type, label, items = COMPONENTS[type].items, fresh = false) {
    const percent = fresh && type === 'visualElement' && this.#standards.get(type) === undefined;
    return { id: `e${++this.#seq}`, type, label, ...(items ? { items: [...items] } : {}), ...(percent ? { unit: '%' } : {}), style: {}, children: [] };
  }

  // A copy of a tree with new ids, a type that is plain (no action link) and the original's own settings.
  #clone(tree) {
    const element = this.#make(tree.type, tree.label ?? COMPONENTS[tree.type].label, tree.items ?? undefined);
    const { style, unit } = ownOf(tree);
    element.style = Object.fromEntries(STYLE_KEYS.filter((k) => style[k] !== undefined).map((k) => [k, style[k]]));
    if (unit === '%' || unit === 'px') element.unit = unit;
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
