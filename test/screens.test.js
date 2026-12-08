import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OLD_FORM_FILE } from './helpers/old-screens.js';
import { FlowGraph } from '../src/domain/flow/index.js';
import {
  ScreenSet, COMPONENTS, PATTERNS, SIZE_PRESETS, CLICKABLE_TYPES,
  STYLE, STYLE_KEYS, ROOT_STYLE_KEYS, parseLength, checkStyle, styleDefault, resolveStyle, flatten, findElement,
} from '../src/domain/screens/index.js';

function setup() {
  const flow = new FlowGraph();
  const screens = new ScreenSet();
  const main = flow.addNode('screen', { name: 'Main menu' }).id;
  screens.sync(flow);
  return { flow, screens, main };
}

function addAction(flow, screenId, name) {
  const id = flow.addNode('action', { name }).id;
  assert.equal(flow.addLink(screenId, id).ok, true);
  return id;
}

const root = (screens, id) => screens.get(id).root;
const kids = (screens, id, parentId = 'root') => findElement(root(screens, id), parentId).children;
const el = (screens, screenId, id) => findElement(root(screens, screenId), id);

test('a new screen node gets a 1920 x 1080 screen with an empty root; removing the node removes the screen', () => {
  const { flow, screens, main } = setup();
  assert.deepEqual(screens.get(main), { size: { w: 1920, h: 1080 }, root: { id: 'root', type: 'screen', style: {}, own: [], children: [] } });
  const other = flow.addNode('screen').id;
  screens.sync(flow);
  assert.deepEqual(screens.ids(), [main, other]);
  flow.removeNode(other);
  screens.sync(flow);
  assert.deepEqual(screens.ids(), [main]);
});

test('a new action gets a labelled button, appended as the last relative child of the root at its catalogue size', () => {
  const { flow, screens, main } = setup();
  const a = addAction(flow, main, 'Play now');
  screens.sync(flow);
  const panel = screens.addElement(main, 'panel').id;
  const b = addAction(flow, main, 'Settings');
  screens.sync(flow);
  const [e1, p, e2] = kids(screens, main);
  assert.deepEqual([e1.type, e1.label, e1.actionId], ['button', 'Play now', a]);
  assert.equal(p.id, panel);
  assert.deepEqual([e2.label, e2.actionId], ['Settings', b]);
  assert.deepEqual(e2.style, { width: COMPONENTS.button.w, height: COMPONENTS.button.h });
  assert.equal('position' in e2.style, false, 'relative is the default and is not stored');
  assert.deepEqual(e2.children, []);
});

test('an action not yet linked to a screen makes no element', () => {
  const { flow, screens, main } = setup();
  flow.addNode('action', { name: 'Floating' });
  screens.sync(flow);
  assert.equal(screens.ids().length, 1);
  assert.deepEqual(kids(screens, main), []);
});

test('a rename relabels the element wherever it sits; a removal removes it and keeps its children; sync is idempotent', () => {
  const { flow, screens, main } = setup();
  const a = addAction(flow, main, 'Play now');
  screens.sync(flow);
  const panel = screens.addElement(main, 'panel').id;
  const button = kids(screens, main)[0].id;
  assert.equal(screens.placeElement(main, button, panel).ok, true);
  const inner = screens.addElement(main, 'icon', { parentId: button }).id;
  flow.renameNode(a, 'Start');
  screens.sync(flow);
  assert.equal(el(screens, main, button).label, 'Start');
  const before = screens.toJSON();
  screens.sync(flow);
  assert.deepEqual(screens.toJSON(), before);
  flow.removeNode(a);
  screens.sync(flow);
  assert.equal(el(screens, main, button), null);
  assert.deepEqual(kids(screens, main, panel).map((e) => e.id), [inner], 'the icon takes the button\'s place');
});

test('sync never moves or restyles an element the user changed', () => {
  const { flow, screens, main } = setup();
  addAction(flow, main, 'One');
  screens.sync(flow);
  const id = kids(screens, main)[0].id;
  const box = screens.addElement(main, 'panel', { index: 0 }).id;
  screens.resizeElement(main, id, 321, 77);
  screens.placeElement(main, id, box);
  addAction(flow, main, 'Two');
  screens.sync(flow);
  assert.deepEqual(el(screens, main, id).style, { width: 321, height: 77 });
  assert.deepEqual(kids(screens, main, box).map((e) => e.id), [id]);
  assert.equal(kids(screens, main).length, 2);
});

test('an action linked to another screen moves its button to that screen', () => {
  const { flow, screens, main } = setup();
  const other = flow.addNode('screen', { name: 'Other' }).id;
  const a = addAction(flow, main, 'Go');
  screens.sync(flow);
  flow.removeLink(flow.incoming(a)[0].id);
  flow.addLink(other, a);
  screens.sync(flow);
  assert.equal(kids(screens, main).length, 0);
  assert.equal(kids(screens, other)[0].actionId, a);
});

test('a linked element changes type only among the clickable ones and cannot be deleted', () => {
  const { flow, screens, main } = setup();
  addAction(flow, main, 'Go');
  screens.sync(flow);
  const id = kids(screens, main)[0].id;
  for (const type of CLICKABLE_TYPES) assert.equal(screens.setElementType(main, id, type).ok, true, type);
  assert.equal(el(screens, main, id).type, 'card');
  assert.equal(screens.setElementType(main, id, 'label').ok, false);
  assert.equal(screens.setElementLabel(main, id, 'x').ok, false);
  assert.equal(kids(screens, main).length, 1);
});

test('components can be added, relabelled, retyped and deleted; the root is not a component', () => {
  const { screens, main } = setup();
  const { id } = screens.addElement(main, 'list');
  const added = el(screens, main, id);
  assert.deepEqual(added.items, COMPONENTS.list.items);
  assert.deepEqual(added.style, { width: 320, height: 180 });
  assert.equal(screens.setElementLabel(main, id, 'Menu').ok, true);
  assert.equal(screens.setElementItems(main, id, ['a', 'b']).ok, true);
  assert.equal(screens.setElementType(main, id, 'label').ok, true);
  assert.equal('items' in el(screens, main, id), false);
  assert.equal(screens.setElementItems(main, id, ['a']).ok, false);
  assert.equal(screens.removeElement(main, id).ok, true);
  assert.equal(screens.removeElement(main, id).ok, false);
  assert.equal(screens.addElement(main, 'blob').ok, false);
  assert.equal(screens.addElement('nope', 'label').ok, false);
  for (const res of [screens.removeElement(main, 'root'), screens.setElementLabel(main, 'root', 'x'), screens.setElementType(main, 'root', 'panel'), screens.resizeElement(main, 'root', 100, 100), screens.placeElement(main, 'root', 'root')]) {
    assert.equal(res.ok, false);
  }
});

test('a nested tree: addElement takes a parent and an index; flatten lists it depth first', () => {
  const { screens, main } = setup();
  const panel = screens.addElement(main, 'panel').id;
  const title = screens.addElement(main, 'heading', { parentId: panel, label: 'Title' }).id;
  const ok = screens.addElement(main, 'button', { parentId: panel, label: 'OK' }).id;
  const icon = screens.addElement(main, 'icon', { parentId: ok }).id;
  const first = screens.addElement(main, 'label', { parentId: panel, index: 0 }).id;
  assert.deepEqual(kids(screens, main, panel).map((e) => e.id), [first, title, ok]);
  assert.deepEqual(flatten(root(screens, main)).map((e) => e.id), [panel, first, title, ok, icon]);
  assert.equal(screens.addElement(main, 'label', { parentId: 'nope' }).ok, false);
  assert.equal(screens.addElement(main, 'label', { parentId: panel, index: 9 }).ok, false);
  assert.equal(screens.addElement(main, 'label', { parentId: panel, index: -1 }).ok, false);
  assert.equal(flatten(root(screens, main)).length, 5, 'a refused add adds nothing');
});

test('placeElement reorders and reparents, ending at the index among its new siblings, never inside itself', () => {
  const { screens, main } = setup();
  const [a, b, c] = ['label', 'heading', 'panel'].map((t) => screens.addElement(main, t).id);
  const inner = screens.addElement(main, 'icon', { parentId: c }).id;
  assert.equal(screens.placeElement(main, a, 'root', 2).ok, true);
  assert.deepEqual(kids(screens, main).map((e) => e.id), [b, c, a]);
  assert.equal(screens.placeElement(main, a, 'root', 0).ok, true);
  assert.deepEqual(kids(screens, main).map((e) => e.id), [a, b, c]);
  assert.equal(screens.placeElement(main, b, c, 0).ok, true);
  assert.deepEqual(kids(screens, main, c).map((e) => e.id), [b, inner]);
  assert.equal(screens.placeElement(main, b, c).ok, true, 'no index puts it last');
  assert.deepEqual(kids(screens, main, c).map((e) => e.id), [inner, b]);
  const before = screens.toJSON();
  assert.match(screens.placeElement(main, c, inner).reason, /inside itself/);
  assert.match(screens.placeElement(main, c, c).reason, /inside itself/);
  assert.equal(screens.placeElement(main, a, c, 5).ok, false);
  assert.equal(screens.placeElement(main, a, 'nope').ok, false);
  assert.equal(screens.placeElement(main, 'nope', c).ok, false);
  assert.deepEqual(screens.toJSON(), before, 'a refused place changes nothing');
});

test('setElementStyle stores only values that differ from the inherited ones, clears with null, and refuses a bad value whole', () => {
  const { screens, main } = setup();
  const id = screens.addElement(main, 'panel').id;
  assert.equal(screens.setElementStyle(main, id, { position: 'absolute', left: '10px', top: '25%', flexDirection: 'row', flexGrow: 2 }).ok, true);
  assert.deepEqual(el(screens, main, id).style, { position: 'absolute', left: 10, top: '25%', width: 400, height: 300, flexDirection: 'row', flexGrow: 2 });
  assert.equal(screens.setElementStyle(main, id, { flexDirection: 'column', left: null, width: 'auto' }).ok, true);
  assert.deepEqual(el(screens, main, id).style, { position: 'absolute', top: '25%', width: 'auto', height: 300, flexGrow: 2 });
  assert.deepEqual(el(screens, main, id).own, ['position', 'top', 'width', 'flexGrow'], 'auto differs from the catalogue width, so it is stored; defaults and cleared keys are not');
  const before = screens.toJSON();
  for (const bad of [{ top: 5, flexWrap: 'sideways' }, { width: 'big' }, { width: -4 }, { paddingLeft: 'auto' }, { flexShrink: -1 }, { gap: 8 }, { gap: null }, null]) {
    assert.equal(screens.setElementStyle(main, id, bad).ok, false, JSON.stringify(bad));
  }
  assert.deepEqual(screens.toJSON(), before);
  assert.equal(screens.setElementStyle(main, id, { marginLeft: -8, maxWidth: 'none', minHeight: '10%' }).ok, true);
  assert.equal(el(screens, main, id).style.marginLeft, -8);
  assert.equal('maxWidth' in el(screens, main, id).style, false);
  assert.equal(screens.setElementStyle(main, 'nope', { flexGrow: 1 }).ok, false);
});

test('the screen root takes container settings and padding only', () => {
  const { screens, main } = setup();
  assert.equal(screens.setElementStyle(main, 'root', { justifyContent: 'center', paddingTop: 40 }).ok, true);
  assert.deepEqual(root(screens, main).style, { justifyContent: 'center', paddingTop: 40 });
  assert.match(screens.setElementStyle(main, 'root', { width: 100 }).reason, /root has no width/);
  assert.equal(screens.setElementStyle(main, 'root', { position: 'absolute' }).ok, false);
});

test('resizeElement sets width and height in px', () => {
  const { screens, main } = setup();
  const id = screens.addElement(main, 'label').id;
  screens.setElementStyle(main, id, { width: '50%' });
  assert.equal(screens.resizeElement(main, id, 240, 64).ok, true);
  assert.deepEqual(el(screens, main, id).style, { width: 240, height: 64 });
  assert.equal(screens.resizeElement(main, id, 2, 50).ok, false);
  assert.equal(screens.resizeElement(main, id, 50, NaN).ok, false);
});

test('removeElement removes the subtree and names the actions of the generated elements in it', () => {
  const { flow, screens, main } = setup();
  const panel = screens.addElement(main, 'panel').id;
  const inner = screens.addElement(main, 'panel', { parentId: panel }).id;
  screens.addElement(main, 'label', { parentId: inner });
  addAction(flow, main, 'Go');
  screens.sync(flow);
  const button = kids(screens, main).at(-1).id;
  screens.placeElement(main, button, inner);
  const action = el(screens, main, button).actionId;
  assert.deepEqual(screens.removeElement(main, panel), { ok: true, actionIds: [action] });
  assert.deepEqual(kids(screens, main).map((e) => e.id), []);
  assert.equal(flatten(root(screens, main)).length, 0);
  const again = screens.addElement(main, 'panel').id;
  assert.deepEqual(screens.removeElement(main, again), { ok: true, actionIds: [] });
});

test('the style table has UI Toolkit names and defaults', () => {
  assert.deepEqual(STYLE_KEYS, ['position', 'left', 'top', 'right', 'bottom', 'width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight',
    'flexDirection', 'flexWrap', 'justifyContent', 'alignItems', 'alignContent', 'alignSelf', 'flexGrow', 'flexShrink', 'flexBasis',
    'marginLeft', 'marginTop', 'marginRight', 'marginBottom', 'paddingLeft', 'paddingTop', 'paddingRight', 'paddingBottom', 'backgroundColor', 'borderColor', 'color']);
  const d = resolveStyle({});
  assert.deepEqual([d.position, d.flexDirection, d.alignItems, d.flexGrow, d.flexShrink, d.width, d.left, d.marginTop, d.maxWidth], ['relative', 'column', 'stretch', 0, 1, 'auto', 'auto', 0, 'none']);
  assert.equal(resolveStyle({ flexGrow: 3 }).flexGrow, 3);
  assert.equal(styleDefault('justifyContent'), 'flex-start');
  assert.deepEqual(STYLE.alignSelf.values, ['auto', 'flex-start', 'center', 'flex-end', 'stretch']);
  assert.ok(ROOT_STYLE_KEYS.includes('flexDirection') && !ROOT_STYLE_KEYS.includes('width'));
  assert.throws(() => { STYLE.width.default = 1; });
});

test('parseLength reads auto, px numbers and percentages, and says why a length is bad', () => {
  assert.deepEqual(parseLength('auto'), { ok: true, value: 'auto' });
  assert.deepEqual(parseLength(' AUTO '), { ok: true, value: 'auto' });
  assert.deepEqual(parseLength(12), { ok: true, value: 12 });
  assert.deepEqual(parseLength('12.5'), { ok: true, value: 12.5 });
  assert.deepEqual(parseLength('40px'), { ok: true, value: 40 });
  assert.deepEqual(parseLength('50%'), { ok: true, value: '50%' });
  assert.deepEqual(parseLength('-3', { negative: true }), { ok: true, value: -3 });
  for (const bad of ['', 'px', '1e3', 'abc', '5em', NaN, Infinity, null, '-3']) assert.equal(parseLength(bad).ok, false, String(bad));
  assert.match(parseLength('wide').reason, /auto, a number of px or a percentage/);
  assert.equal(parseLength('auto', { keywords: [] }).ok, false);
  assert.match(checkStyle('width', 'wide').reason, /^Width: /);
  assert.deepEqual(checkStyle('flexGrow', '2'), { ok: true, value: 2 });
});

test('the catalogue has the components, patterns and sizes of the design, each component with its starting style', () => {
  const palette = Object.entries(COMPONENTS).filter(([, c]) => c.palette).map(([t]) => t);
  assert.deepEqual(palette, ['label', 'heading', 'paragraph', 'button', 'positive', 'negative', 'toggle', 'checkbox', 'radioGroup', 'dropdown', 'textField', 'slider', 'progressBar', 'imagePlaceholder', 'icon', 'divider', 'list', 'tabs', 'panel', 'visualElement']);
  assert.deepEqual(Object.keys(PATTERNS), ['popup', 'confirmDialog', 'headerBar', 'tabBar', 'settingsRow', 'listWithItems', 'cardGrid', 'toast']);
  assert.deepEqual(SIZE_PRESETS.map((p) => [p.w, p.h]), [[1920, 1080], [1280, 720], [390, 844]]);
  for (const c of Object.values(COMPONENTS)) {
    assert.ok(c.w > 0 && c.h > 0 && typeof c.label === 'string');
    assert.deepEqual(c.style, { width: c.w, height: c.h });
  }
  const types = (n) => [n.type, ...n.children.flatMap(types)];
  for (const p of Object.values(PATTERNS)) for (const t of types(p.root)) assert.ok(COMPONENTS[t]);
  assert.deepEqual([COMPONENTS.visualElement.name, COMPONENTS.visualElement.w, COMPONENTS.visualElement.h], ['Visual element', 320, 200]);
  assert.throws(() => { COMPONENTS.label.w = 1; });
  assert.throws(() => { COMPONENTS.label.style.width = 1; });
});

test('every pattern inserts as one element with children, at the index, and returns the root id', () => {
  const { screens, main } = setup();
  const first = screens.addElement(main, 'label').id;
  const count = (n) => 1 + n.children.reduce((sum, c) => sum + count(c), 0);
  for (const [id, pattern] of Object.entries(PATTERNS)) {
    const res = screens.insertPattern(main, id, { index: 0 });
    assert.equal(res.ok, true, id);
    assert.equal(kids(screens, main)[0].id, res.id, id);
    const root = el(screens, main, res.id);
    assert.equal(root.type, pattern.root.type);
    assert.equal(flatten(root).length + 1, count(pattern.root), `${id} is one subtree`);
    assert.equal(kids(screens, main).at(-1).id, first);
    assert.equal(JSON.stringify(screens.toJSON()).includes('groupId'), false);
  }
  assert.equal(screens.insertPattern(main, 'nope').ok, false);
  assert.equal(screens.insertPattern(main, 'toast', { parentId: 'nope' }).ok, false);
  const before = JSON.stringify(screens.toJSON());
  assert.equal(screens.insertPattern(main, 'toast', { index: 99 }).ok, false);
  assert.equal(JSON.stringify(screens.toJSON()), before, 'a refused insert leaves no trace, not even a used id');
  const tab = screens.insertPattern(main, 'tabBar');
  assert.deepEqual(flatten(el(screens, main, tab.id)).at(-1).items, COMPONENTS.tabs.items);
});

test('the popup is an absolute visual element filling the screen, with a backdrop filling it and a padded column panel', () => {
  const { screens, main } = setup();
  const { id } = screens.insertPattern(main, 'popup');
  const popup = el(screens, main, id);
  assert.deepEqual(popup.style, { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center' });
  const [backdrop, panel] = popup.children;
  assert.deepEqual([backdrop.type, backdrop.style], ['backdrop', { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' }]);
  assert.equal(panel.style.paddingLeft, 24);
  assert.deepEqual(panel.children.map((c) => c.type), ['heading', 'paragraph', 'button']);
  assert.equal(el(screens, main, id).style.flexDirection, undefined, 'column is the default');
  for (const [pid, dir] of [['settingsRow', 'row'], ['headerBar', 'row'], ['tabBar', 'row'], ['cardGrid', 'row']]) {
    const r = el(screens, main, screens.insertPattern(main, pid).id);
    assert.equal(r.style.flexDirection, dir, pid);
  }
  assert.equal(el(screens, main, screens.insertPattern(main, 'cardGrid').id).style.flexWrap, 'wrap');
});

test('canvas size takes a preset only and leaves elements alone', () => {
  const { screens, main } = setup();
  screens.addElement(main, 'label');
  const before = root(screens, main);
  assert.equal(screens.setSize(main, 1280, 720).ok, true);
  assert.deepEqual(screens.get(main).size, { w: 1280, h: 720 });
  assert.deepEqual(root(screens, main), before);
  assert.equal(screens.setSize(main, 100, 100).ok, false);
});

test('a binned layout can be put back and survives sync; a nested tree round-trips through JSON', () => {
  const { flow, screens, main } = setup();
  addAction(flow, main, 'Go');
  const keep = flow.addNode('screen').id;
  screens.sync(flow);
  const panel = screens.addElement(main, 'panel').id;
  screens.addElement(main, 'heading', { parentId: panel, label: 'Title' });
  screens.setElementStyle(main, panel, { position: 'absolute', right: '10%', flexDirection: 'row' });
  const { binId } = flow.removeNode(main, screens.layout(main));
  screens.sync(flow);
  assert.equal(screens.get(main), null);
  const res = flow.restore(binId);
  assert.equal(screens.put(res.screenId, res.layout).ok, true);
  screens.sync(flow);
  assert.equal(flatten(root(screens, main)).length, 3);
  assert.equal(screens.put(main, { nope: 1 }).ok, false);

  const json = JSON.parse(JSON.stringify(screens.toJSON()));
  const back = ScreenSet.fromJSON(json);
  assert.deepEqual(back.toJSON(), screens.toJSON());
  back.sync(flow);
  assert.deepEqual(back.toJSON(), screens.toJSON());
  assert.equal(back.addElement(keep, 'label').id, screens.addElement(keep, 'label').id);
  assert.throws(() => ScreenSet.fromJSON({}));
  assert.throws(() => ScreenSet.fromJSON({ screens: { s: { size: { w: 1, h: 1 } } } }));
  assert.throws(() => ScreenSet.fromJSON({ screens: { s: { size: { w: 1, h: 1 }, root: { id: 'x', type: 'screen' } } } }));
  const filled = ScreenSet.fromJSON({ screens: { s: { size: { w: 1, h: 1 }, root: { id: 'root', type: 'screen', children: [{ id: 'e1', type: 'label', label: 'A' }] } } } });
  assert.deepEqual(filled.layout('s').root.children[0], { id: 'e1', type: 'label', label: 'A', style: {}, children: [] }, 'missing style and children are filled in');
});

test('an old-form file is reflowed: root children by y then x, px sizes, one group per old groupId, ids continuing from seq', () => {
  const set = ScreenSet.fromJSON(structuredClone(OLD_FORM_FILE));
  const { size, root: r } = set.get('s1');
  assert.deepEqual(size, { w: 1280, h: 720 });
  assert.deepEqual(r.children.map((e) => e.id), ['e3', 'e9', 'e1']);
  assert.deepEqual(r.children[0], { id: 'e3', type: 'heading', label: 'Title', style: { width: 320, height: 44 }, own: [], children: [] }, 'a size equal to the catalogue is not kept as its own');
  const group = r.children[1];
  assert.equal(group.type, 'visualElement');
  assert.deepEqual(group.children.map((e) => e.id), ['e5', 'e4', 'e6'], 'y then x inside the group');
  assert.deepEqual(group.children[0].style, { width: 100, height: 50 });
  assert.equal(r.children[2].actionId, 'a1', 'a linked element keeps its action');
  const text = JSON.stringify(flatten(set.get("s1").root));
  assert.ok(!/"(x|y|w|h|groupId|elements)"/.test(text), 'old fields are gone');
  assert.equal(r.children.length, 3);
  assert.equal(set.addElement('s1', 'label').id, 'e10', 'new ids continue from seq');
  assert.equal(set.get('s2').root.children.length, 0);
  assert.deepEqual(ScreenSet.fromJSON(JSON.parse(JSON.stringify(set.toJSON()))).toJSON(), set.toJSON(), 'the new form loads unchanged');
});

test('a binned old-form layout is put back reflowed', () => {
  const set = new ScreenSet();
  assert.equal(set.put('s1', structuredClone(OLD_FORM_FILE.screens.s1)).ok, true);
  assert.deepEqual(set.get('s1').root.children.map((e) => e.type), ['heading', 'visualElement', 'button']);
  assert.equal(set.put('s1', { size: { w: 1, h: 1 } }).ok, false);
});

test('a saved group loads as a visual element, in fromJSON and put', () => {
  const tree = { id: 'root', type: 'screen', style: {}, children: [{ id: 'e1', type: 'group', label: 'Group', style: {}, children: [{ id: 'e2', type: 'group', style: {}, children: [] }] }] };
  const set = ScreenSet.fromJSON({ seq: 2, screens: { s1: { size: { w: 1920, h: 1080 }, root: JSON.parse(JSON.stringify(tree)) } } });
  assert.deepEqual(flatten(set.get('s1').root).map((e) => e.type), ['visualElement', 'visualElement']);
  set.put('s2', { size: { w: 1920, h: 1080 }, root: JSON.parse(JSON.stringify(tree)) });
  assert.equal(set.get('s2').root.children[0].type, 'visualElement');
});

test('borderColor and color are colours like backgroundColor: appearance, #rrggbb lower-cased, cleared by null, kept by standards', () => {
  for (const [key, name] of [['backgroundColor', 'Fill'], ['borderColor', 'Line'], ['color', 'Text']]) {
    assert.deepEqual([STYLE[key].kind, STYLE[key].group, STYLE[key].name], ['color', 'appearance', name]);
  }
  const screens = new ScreenSet();
  const flow = new FlowGraph();
  const main = flow.addNode('screen', { name: 'Main' }).id;
  screens.sync(flow);
  const id = screens.addElement(main, 'positive').id;
  assert.equal(screens.setElementStyle(main, id, { borderColor: '#AA0000', color: '#00BB00' }).ok, true);
  assert.deepEqual([el(screens, main, id).style.borderColor, el(screens, main, id).style.color], ['#aa0000', '#00bb00']);
  assert.match(screens.setElementStyle(main, id, { color: 'green' }).reason, /^Text colour/);
  assert.equal(screens.setStandard('positive', { style: { ...el(screens, main, id).style, backgroundColor: '#112233' } }).ok, true);
  assert.deepEqual(screens.standards().positive, { backgroundColor: '#112233', borderColor: '#aa0000', color: '#00bb00' });
  const fresh = screens.addElement(main, 'positive').id;
  assert.equal(el(screens, main, fresh).style.borderColor, '#aa0000', 'a new element of the type follows the colours');
  assert.deepEqual(el(screens, main, id).own, [], 'own colours equal to the standard are dropped');
  assert.equal(screens.setElementStyle(main, id, { borderColor: '#000000' }).ok, true);
  assert.equal(screens.setElementStyle(main, id, { borderColor: null }).ok, true);
  assert.equal(el(screens, main, id).style.borderColor, '#aa0000', 'null clears the own colour, so the standard shows');
});

test('backgroundColor takes #rrggbb (lower-cased), is refused otherwise and cleared by null', () => {
  const { screens, main } = setup();
  const id = screens.addElement(main, 'visualElement').id;
  assert.equal(screens.setElementStyle(main, id, { backgroundColor: '#AABBCC' }).ok, true);
  assert.equal(el(screens, main, id).style.backgroundColor, '#aabbcc');
  for (const bad of ['red', '#abc', '', 5, '#gggggg']) {
    const r = screens.setElementStyle(main, id, { backgroundColor: bad });
    assert.equal(r.ok, false, String(bad));
    assert.match(r.reason, /#rrggbb/);
  }
  assert.equal(el(screens, main, id).style.backgroundColor, '#aabbcc');
  assert.equal(screens.setElementStyle(main, id, { backgroundColor: null }).ok, true);
  assert.equal('backgroundColor' in el(screens, main, id).style, false);
  assert.equal(screens.setElementStyle(main, 'root', { backgroundColor: '#ffffff' }).ok, false, 'the screen root takes container settings only');
});

test('setting an element to relative clears its offsets; loading drops stored offsets on a relative element', () => {
  const { screens, main } = setup();
  const id = screens.addElement(main, 'button').id;
  assert.equal(screens.setElementStyle(main, id, { position: 'absolute', left: 10, top: 20, right: 3, bottom: 4 }).ok, true);
  assert.equal(el(screens, main, id).style.left, 10);
  assert.equal(screens.setElementStyle(main, id, { position: 'relative' }).ok, true);
  assert.deepEqual(['left', 'top', 'right', 'bottom'].filter((k) => k in el(screens, main, id).style), []);
  screens.setElementStyle(main, id, { position: 'absolute', left: 5 });
  screens.setElementStyle(main, id, { position: null });
  assert.equal('left' in el(screens, main, id).style, false);
  const data = screens.toJSON();
  findElement(data.screens[main].root, id).style = { left: 7, top: 8 };
  const loaded = ScreenSet.fromJSON(data);
  assert.deepEqual(findElement(loaded.layout(main).root, id).style, {});
});

test('pasteElements puts copies with new ids at an index, into another screen too; a generated element pastes plain', () => {
  const { flow, screens, main } = setup();
  const play = addAction(flow, main, 'Play');
  screens.sync(flow);
  const box = screens.addElement(main, 'panel').id;
  const inner = screens.addElement(main, 'label', { parentId: box, label: 'Hi' }).id;
  screens.setElementStyle(main, inner, { width: 50 });
  const copy = JSON.parse(JSON.stringify(el(screens, main, box)));
  const res = screens.pasteElements(main, [copy], { parentId: 'root', index: 1 });
  assert.equal(res.ok, true);
  const ids = kids(screens, main).map((e) => e.id);
  assert.equal(ids[1], res.ids[0]);
  assert.notEqual(res.ids[0], box);
  const pasted = el(screens, main, res.ids[0]);
  assert.equal(pasted.children[0].label, 'Hi');
  assert.notEqual(pasted.children[0].id, inner);
  assert.equal(pasted.children[0].style.width, 50);
  const other = flow.addNode('screen').id;
  screens.sync(flow);
  assert.equal(screens.pasteElements(other, [copy], {}).ok, true);
  assert.equal(kids(screens, other).length, 1);
  const generated = JSON.parse(JSON.stringify(kids(screens, main).find((e) => e.actionId === play)));
  const plain = screens.pasteElements(other, [generated], {});
  assert.equal(el(screens, other, plain.ids[0]).type, 'button');
  assert.equal('actionId' in el(screens, other, plain.ids[0]), false);
  const before = JSON.stringify(screens.toJSON());
  assert.equal(screens.pasteElements(main, [copy], { parentId: 'root', index: 99 }).ok, false);
  assert.equal(screens.pasteElements(main, [copy], { parentId: 'nope' }).ok, false);
  assert.equal(JSON.stringify(screens.toJSON()), before, 'a refusal changes nothing');
});

test('duplicateElements copies each element with its children as its next sibling; the root is refused', () => {
  const { flow, screens, main } = setup();
  const box = screens.addElement(main, 'panel').id;
  screens.addElement(main, 'label', { parentId: box });
  const last = screens.addElement(main, 'button').id;
  const res = screens.duplicateElements(main, [box]);
  assert.equal(res.ok, true);
  assert.deepEqual(kids(screens, main).map((e) => e.id).slice(0, 2), [box, res.ids[0]]);
  assert.equal(kids(screens, main).at(-1).id, last);
  assert.equal(el(screens, main, res.ids[0]).children.length, 1);
  assert.equal(screens.duplicateElements(main, ['root']).ok, false);
  assert.equal(screens.duplicateElements(main, ['nope']).ok, false);
});

test('a standard restyles placed, new and generated elements; own settings and pattern pieces keep theirs; it round-trips', () => {
  const { flow, screens, main } = setup();
  const placed = screens.addElement(main, 'button').id;
  const kept = screens.addElement(main, 'button').id;
  screens.setElementStyle(main, kept, { width: 150 });
  screens.insertPattern(main, 'confirmDialog');
  assert.equal(screens.setStandard('button', { style: { marginTop: 12, paddingLeft: 7, position: 'absolute', left: 5, width: 222, height: 48 } }).ok, true);
  assert.deepEqual(screens.standards().button, { width: 222, marginTop: 12, paddingLeft: 7 }, 'no position, offsets or catalogue values');
  assert.equal(el(screens, main, placed).style.width, 222, 'a placed element follows the standard');
  assert.equal(el(screens, main, placed).style.paddingLeft, 7);
  assert.deepEqual(el(screens, main, placed).own, []);
  assert.equal(el(screens, main, kept).style.width, 150, 'an own setting is kept');
  assert.equal(el(screens, main, kept).style.marginTop, 12, 'and the rest follows');
  assert.equal(el(screens, main, screens.addElement(main, 'button').id).style.width, 222);
  addAction(flow, main, 'Go');
  screens.sync(flow);
  assert.equal(kids(screens, main).at(-1).style.width, 222, 'a generated button follows it');
  const loaded = ScreenSet.fromJSON(JSON.parse(JSON.stringify(screens.toJSON())));
  assert.deepEqual(loaded.standards(), screens.standards());
  assert.equal(findElement(screens.layout(main).root, placed).style.width, undefined, 'the file holds own settings only');
  assert.equal(screens.setStandard('nonsense', { style: {} }).ok, false);
  assert.equal(screens.setStandard('button', { style: { width: 'wide' } }).ok, false);
  assert.equal(screens.clearStandard('button').ok, true);
  assert.equal(screens.clearStandard('button').ok, false);
  assert.equal('standards' in screens.toJSON(), false);
  assert.equal(el(screens, main, placed).style.width, COMPONENTS.button.style.width, 'back to the catalogue');
  assert.equal(el(screens, main, kept).style.width, 150);
});

test('a pattern piece keeps the pattern layout as its own and follows the standard for the rest', () => {
  const { screens, main } = setup();
  const dialog = screens.insertPattern(main, 'confirmDialog').id;
  const heading = kids(screens, main, dialog)[0];
  assert.deepEqual(heading.own, ['width', 'marginBottom']);
  assert.equal(screens.setStandard('heading', { style: { width: 100, color: '#123456' } }).ok, true);
  const after = kids(screens, main, dialog)[0];
  assert.deepEqual([after.style.width, after.style.color], [432, '#123456']);
});

test('a value equal to UI Toolkit default is stored when the standard differs; one equal to the standard is not', () => {
  const { screens, main } = setup();
  screens.setStandard('panel', { style: { paddingLeft: 10 } });
  const id = screens.addElement(main, 'panel').id;
  assert.equal(screens.setElementStyle(main, id, { paddingLeft: 0 }).ok, true);
  assert.deepEqual(el(screens, main, id).own, ['paddingLeft']);
  assert.equal(screens.setElementStyle(main, id, { paddingLeft: 10 }).ok, true);
  assert.deepEqual(el(screens, main, id).own, []);
});

test('resetToStandard clears own settings but position and offsets; the root and unknown ids are refused', () => {
  const { screens, main } = setup();
  screens.setStandard('button', { style: { width: 222 } });
  const id = screens.addElement(main, 'button').id;
  screens.setElementStyle(main, id, { position: 'absolute', left: 8, top: 16, width: 90, color: '#ff0000' });
  assert.equal(screens.resetToStandard(main, [id]).ok, true);
  assert.deepEqual(el(screens, main, id).own, ['position', 'left', 'top']);
  assert.equal(el(screens, main, id).style.width, 222);
  assert.equal(screens.resetToStandard(main, ['root']).ok, false);
  assert.equal(screens.resetToStandard(main, ['nope']).ok, false);
  assert.equal(screens.resetToStandard('nope', [id]).ok, false);
});

test('an old file: defaults load as standards, and own values equal to the inherited ones are dropped', () => {
  const { screens, main } = setup();
  const id = screens.addElement(main, 'button').id;
  const data = screens.toJSON();
  data.defaults = { button: { width: 222, paddingLeft: 7 } };
  findElement(data.screens[main].root, id).style = { width: 222, height: 48, paddingLeft: 9, marginTop: 0 };
  const loaded = ScreenSet.fromJSON(data);
  assert.deepEqual(loaded.standards(), { button: { width: 222, paddingLeft: 7 } });
  assert.deepEqual(findElement(loaded.layout(main).root, id).style, { paddingLeft: 9 });
  assert.equal('defaults' in loaded.toJSON(), false);
  assert.deepEqual(loaded.toJSON().standards, { button: { width: 222, paddingLeft: 7 } });
});

test('colours take #rrggbbaa: lower-cased, ff alpha stored as #rrggbb, malformed refused, kept as given for drawing', async () => {
  const { cleanColour } = await import('../src/domain/flow/index.js');
  const { applyColours } = await import('../src/domain/flow/colours.js');
  assert.equal(cleanColour('#AABBCC80'), '#aabbcc80');
  assert.equal(cleanColour('#AABBCCFF'), '#aabbcc');
  assert.equal(cleanColour('#aabbcc00'), '#aabbcc00');
  assert.equal(cleanColour(null), null);
  for (const bad of ['#aabbc', '#aabbcc8', '#aabbcc800', '#gggggggg', 5, 'red']) assert.equal(cleanColour(bad), undefined, String(bad));
  assert.match(applyColours({}, { fill: '#abcd' }).reason, /#rrggbb, #rrggbbaa or none/);
  const { screens, main } = setup();
  const id = screens.addElement(main, 'visualElement').id;
  assert.equal(screens.setElementStyle(main, id, { backgroundColor: '#11223380' }).ok, true);
  assert.equal(el(screens, main, id).style.backgroundColor, '#11223380');
  assert.equal(screens.setElementStyle(main, id, { backgroundColor: '#112233FF' }).ok, true);
  assert.equal(el(screens, main, id).style.backgroundColor, '#112233');
  assert.equal(screens.setElementStyle(main, id, { backgroundColor: '#1122' }).ok, false);
  const flow = new FlowGraph();
  const n = flow.addNode('screen', { name: 'A' }).id;
  assert.equal(flow.setNodeColors(n, { fill: '#aabbcc80' }).ok, true);
  assert.equal(flow.nodes().find((x) => x.id === n).fill, '#aabbcc80');
});

test('a unit is saved on the element, kept by copy, paste and duplicate, and dropped on load when it is not %', () => {
  const { screens, main } = setup();
  const id = screens.addElement(main, 'panel').id;
  assert.equal(el(screens, main, id).unit, undefined);
  screens.setElementStyle(main, id, { width: 200, height: 100 });
  assert.equal(screens.setElementUnit(main, id, '%', { box: { w: 200, h: 100 }, parent: { w: 800, h: 400 } }).ok, true);
  assert.equal(el(screens, main, id).unit, '%');
  const dup = screens.duplicateElements(main, [id]).ids[0];
  assert.equal(el(screens, main, dup).unit, '%');
  const pasted = screens.pasteElements(main, [el(screens, main, id)]).ids[0];
  assert.equal(el(screens, main, pasted).unit, '%');
  const json = JSON.parse(JSON.stringify(screens.toJSON()));
  json.screens[main].root.children[0].unit = 'em';
  json.screens[main].root.children[1].unit = 'px';
  const back = ScreenSet.fromJSON(json);
  assert.equal(el(back, main, id).unit, undefined);
  assert.equal(el(back, main, dup).unit, undefined);
  assert.equal(el(back, main, pasted).unit, '%');
});

test('switching the unit converts width and height from the box in one step; auto stays auto', () => {
  const { screens, main } = setup();
  const id = screens.addElement(main, 'panel').id;
  screens.setElementStyle(main, id, { width: 240, height: 'auto' });
  const measure = { box: { w: 240, h: 99.6 }, parent: { w: 720, h: 300 } };
  assert.equal(screens.setElementUnit(main, id, '%', measure).ok, true);
  assert.equal(el(screens, main, id).style.width, '33.33%');
  assert.equal(el(screens, main, id).style.height, 'auto');
  assert.equal(screens.setElementUnit(main, id, 'px', { box: { w: 360.4, h: 50 }, parent: measure.parent }).ok, true);
  assert.equal(el(screens, main, id).style.width, 360);
  assert.equal(el(screens, main, id).unit, undefined);
  assert.equal(screens.setElementUnit(main, id, 'em', measure).ok, false);
  assert.equal(screens.setElementUnit(main, id, '%', { box: { w: 0, h: 0 }, parent: measure.parent }).ok, false);
});

test('a new relative visual element is in %, other elements in px, and the unit resolves through the standard', () => {
  const { screens, main } = setup();
  const v = screens.addElement(main, 'visualElement').id;
  assert.equal(el(screens, main, v).unit, '%');
  assert.equal(el(screens, main, screens.addElement(main, 'button').id).unit, undefined);
  assert.equal(screens.setStandard('panel', { style: { width: 50 }, unit: '%' }).ok, true);
  const p = screens.addElement(main, 'panel').id;
  assert.equal(el(screens, main, p).unit, '%');
  assert.equal(el(screens, main, p).own.includes('unit'), false, 'the unit comes from the standard');
  assert.equal(screens.setElementUnit(main, p, 'px', { box: { w: 100, h: 50 }, parent: { w: 400, h: 400 } }).ok, true);
  assert.equal(el(screens, main, p).unit, undefined);
  assert.equal(findElement(screens.layout(main).root, p).unit, 'px', 'px over a standard in % is stored');
  assert.equal(screens.setStandard('visualElement', { style: { width: 90 } }).ok, true);
  const w = screens.addElement(main, 'visualElement').id;
  assert.equal(el(screens, main, w).unit, undefined);
  assert.equal(el(screens, main, v).unit, '%', 'an own unit is kept');
  assert.equal(ScreenSet.fromJSON(screens.toJSON()).standards().panel.unit, '%');
});

const shareOf = (screens, main, id, key = 'width') => el(screens, main, id).style[key];

test('percent children share the main axis: one at 100 %, two at 50 %, three at 33.33/33.33/33.34, the cross axis at 100 %', () => {
  const { screens, main } = setup();
  const box = screens.addElement(main, 'visualElement').id;
  screens.setElementStyle(main, box, { flexDirection: 'row' });
  const a = screens.addElement(main, 'visualElement', { parentId: box }).id;
  assert.deepEqual([shareOf(screens, main, a), shareOf(screens, main, a, 'height')], ['100%', '100%']);
  const b = screens.addElement(main, 'visualElement', { parentId: box }).id;
  assert.deepEqual([a, b].map((id) => shareOf(screens, main, id)), ['50%', '50%']);
  const c = screens.addElement(main, 'visualElement', { parentId: box }).id;
  assert.deepEqual([a, b, c].map((id) => shareOf(screens, main, id)), ['33.33%', '33.33%', '33.34%']);
  assert.equal(shareOf(screens, main, c, 'height'), '100%');
  const col = screens.addElement(main, 'visualElement').id;
  const x = screens.addElement(main, 'visualElement', { parentId: col }).id;
  screens.addElement(main, 'visualElement', { parentId: col });
  assert.equal(shareOf(screens, main, x, 'height'), '50%', 'a column shares its height');
});

test('deleting stretches the rest in proportion; a move out and in does the same; px siblings and absolute children are left alone', () => {
  const { screens, main } = setup();
  const box = screens.addElement(main, 'visualElement').id;
  screens.setElementStyle(main, box, { flexDirection: 'row' });
  const [a, b, c] = [1, 2, 3].map(() => screens.addElement(main, 'visualElement', { parentId: box }).id);
  const px = screens.addElement(main, 'button', { parentId: box }).id;
  screens.setElementStyle(main, px, { width: 120 });
  const abs = screens.addElement(main, 'visualElement', { parentId: box }).id;
  screens.setElementStyle(main, abs, { position: 'absolute', width: '10%' });
  screens.setElementStyle(main, a, { width: '20%' });
  screens.setElementStyle(main, b, { width: '30%' });
  screens.setElementStyle(main, c, { width: '50%' });
  assert.equal(screens.removeElement(main, c).ok, true);
  assert.deepEqual([a, b].map((id) => shareOf(screens, main, id)), ['40%', '60%']);
  assert.equal(shareOf(screens, main, px), 120);
  assert.equal(shareOf(screens, main, abs), '10%');
  const other = screens.addElement(main, 'visualElement').id;
  assert.equal(screens.placeElement(main, b, other).ok, true);
  assert.equal(shareOf(screens, main, a), '100%');
  assert.deepEqual([shareOf(screens, main, b), shareOf(screens, main, b, 'height')], ['100%', '100%']);
  assert.equal(screens.removeElement(main, px).ok, true);
  assert.equal(shareOf(screens, main, a), '100%', 'a px sibling going changes no share');
  screens.placeElement(main, a, box, 0);
  screens.duplicateElements(main, [a]);
  assert.equal(kids(screens, main, box).filter((k) => k.unit === '%').length, 3);
});

test('a direction change between row and column swaps width and height of the percent children', () => {
  const { screens, main } = setup();
  const box = screens.addElement(main, 'visualElement').id;
  const [a, b] = [1, 2].map(() => screens.addElement(main, 'visualElement', { parentId: box }).id);
  screens.setElementStyle(main, b, { width: '80%' });
  assert.deepEqual([shareOf(screens, main, a, 'height'), shareOf(screens, main, a)], ['50%', '100%']);
  screens.setElementStyle(main, box, { flexDirection: 'row' });
  assert.deepEqual([shareOf(screens, main, a), shareOf(screens, main, a, 'height')], ['50%', '100%']);
  assert.equal(shareOf(screens, main, b, 'height'), '80%');
  screens.setElementStyle(main, box, { flexDirection: 'row-reverse' });
  assert.equal(shareOf(screens, main, b, 'height'), '80%', 'row to row-reverse swaps nothing');
});

test('a standard holds label, items and children: a palette element and a generated button start with them, placed ones keep theirs', () => {
  const { flow, screens, main } = setup();
  const placed = screens.addElement(main, 'button').id;
  const icon = { id: 'x1', type: 'icon', label: 'Star', style: { width: 24, height: 24 }, own: ['width'], actionId: 'a9', children: [] };
  const source = { type: 'button', label: 'Go', style: { width: 222 }, children: [icon] };
  assert.equal(screens.setStandard('button', source).ok, true);
  assert.equal(el(screens, main, placed).label, 'Button', 'a placed element keeps its label');
  assert.deepEqual(el(screens, main, placed).children, [], 'and gets no children');
  const added = el(screens, main, screens.addElement(main, 'button').id);
  assert.equal(added.label, 'Go');
  assert.equal(added.children.length, 1);
  assert.equal(added.children[0].type, 'icon');
  assert.equal(added.children[0].label, 'Star');
  assert.equal(added.children[0].actionId, undefined, 'no action link');
  assert.notEqual(added.children[0].id, 'x1', 'new ids');
  assert.deepEqual(added.children[0].own, ['width'], 'own settings only');
  assert.equal(el(screens, main, screens.addElement(main, 'button', { label: 'Mine' }).id).label, 'Mine', 'an explicit label wins');
  const second = kids(screens, main).at(-1);
  assert.notEqual(second.children[0].id, added.children[0].id, 'each copy has its own ids');
  addAction(flow, main, 'Start game');
  screens.sync(flow);
  const generated = kids(screens, main).at(-1);
  assert.equal(generated.label, 'Start game', 'a generated button keeps the action name');
  assert.equal(generated.children.length, 1);
  assert.equal(generated.children[0].type, 'icon');
  screens.setStandard('button', { style: {}, label: 'Other' });
  assert.equal(el(screens, main, added.id).label, 'Go', 'changing the standard leaves placed content alone');
  assert.equal(el(screens, main, added.id).children.length, 1);
  assert.equal(screens.insertPattern(main, 'confirmDialog').ok, true, 'patterns are unchanged');
});

test('a standard keeps its content in the file, and an old style-only standard still loads', () => {
  const { screens, main } = setup();
  screens.setStandard('list', { style: { width: 111 }, items: ['A', 'B'], label: 'Mine', children: [{ type: 'label', label: 'Inside', style: {}, children: [] }] });
  const saved = JSON.parse(JSON.stringify(screens.toJSON()));
  assert.equal(saved.standards.list.width, 111);
  assert.deepEqual(saved.standards.list.items, ['A', 'B']);
  assert.equal(saved.standards.list.children[0].label, 'Inside');
  const loaded = ScreenSet.fromJSON(saved);
  assert.deepEqual(loaded.standards(), screens.standards());
  const added = loaded.addElement(main, 'list');
  assert.equal(added.ok, true);
  assert.deepEqual(findElement(loaded.get(main).root, added.id).items, ['A', 'B']);
  const old = ScreenSet.fromJSON({ seq: 0, screens: {}, standards: { button: { width: 222 } } });
  assert.deepEqual(old.standards(), { button: { width: 222 } });
  assert.equal(screens.setStandard('list', { style: {}, items: 'no' }).ok, false);
  assert.equal(screens.setStandard('list', { style: {}, children: [{ type: 'nonsense' }] }).ok, false);
});
