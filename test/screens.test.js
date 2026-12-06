import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FlowGraph } from '../src/domain/flow/index.js';
import { ScreenSet, COMPONENTS, PATTERNS, SIZE_PRESETS, CLICKABLE_TYPES } from '../src/domain/screens/index.js';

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

test('a new screen node gets a 1920 x 1080 screen; removing the node removes the screen', () => {
  const { flow, screens, main } = setup();
  assert.deepEqual(screens.get(main), { size: { w: 1920, h: 1080 }, elements: [] });
  const other = flow.addNode('screen').id;
  screens.sync(flow);
  assert.deepEqual(screens.ids(), [main, other]);
  flow.removeNode(other);
  screens.sync(flow);
  assert.deepEqual(screens.ids(), [main]);
});

test('a new action gets a labelled button in the first free slot of a column', () => {
  const { flow, screens, main } = setup();
  const a = addAction(flow, main, 'Play now');
  const b = addAction(flow, main, 'Settings');
  screens.sync(flow);
  const [e1, e2] = screens.get(main).elements;
  assert.deepEqual([e1.type, e1.label, e1.actionId], ['button', 'Play now', a]);
  assert.deepEqual([e2.label, e2.actionId], ['Settings', b]);
  assert.equal(e1.x, e2.x);
  assert.ok(e2.y >= e1.y + e1.h, 'the second slot is below the first');
});

test('an action not yet linked to a screen makes no element', () => {
  const { flow, screens } = setup();
  flow.addNode('action', { name: 'Floating' });
  screens.sync(flow);
  assert.equal(screens.ids().length, 1);
  assert.equal(screens.get(screens.ids()[0]).elements.length, 0);
});

test('a rename relabels the element; a removal removes it; sync is idempotent', () => {
  const { flow, screens, main } = setup();
  const a = addAction(flow, main, 'Play now');
  screens.sync(flow);
  flow.renameNode(a, 'Start');
  screens.sync(flow);
  assert.equal(screens.get(main).elements[0].label, 'Start');
  const before = screens.toJSON();
  screens.sync(flow);
  assert.deepEqual(screens.toJSON(), before);
  flow.removeNode(a);
  screens.sync(flow);
  assert.deepEqual(screens.get(main).elements, []);
});

test('sync never moves or resizes an element, and a free slot skips what the user placed', () => {
  const { flow, screens, main } = setup();
  const a = addAction(flow, main, 'One');
  screens.sync(flow);
  const id = screens.get(main).elements[0].id;
  screens.moveElement(main, id, 500, 300);
  screens.resizeElement(main, id, 321, 77);
  const box = screens.addElement(main, 'panel', { x: 40, y: 40, w: 300, h: 100 }).id;
  const b = addAction(flow, main, 'Two');
  screens.sync(flow);
  const els = screens.get(main).elements;
  const one = els.find((e) => e.id === id);
  assert.deepEqual([one.x, one.y, one.w, one.h], [500, 300, 321, 77]);
  const two = els.find((e) => e.actionId === b);
  const panel = els.find((e) => e.id === box);
  const hit = two.x < panel.x + panel.w && panel.x < two.x + two.w && two.y < panel.y + panel.h && panel.y < two.y + two.h;
  assert.equal(hit, false, 'the new button avoids the panel');
  assert.ok(a);
});

test('a full canvas puts the next button below everything, never on top of another', () => {
  const { flow, screens, main } = setup();
  screens.setSize(main, 390, 844);
  for (let i = 0; i < 20; i++) addAction(flow, main, `A${i}`);
  screens.sync(flow);
  const els = screens.get(main).elements;
  assert.equal(els.length, 20);
  assert.equal(new Set(els.map((e) => `${e.x},${e.y}`)).size, 20);
  assert.ok(els.slice(12).every((e) => e.y + e.h > 844 - 50), 'the overflow sits below the last slot');
});

test('a wide canvas fills a second column when the first is full', () => {
  const { flow, screens, main } = setup();
  screens.setSize(main, 1280, 720);
  for (let i = 0; i < 12; i++) addAction(flow, main, `A${i}`);
  screens.sync(flow);
  const xs = new Set(screens.get(main).elements.map((e) => e.x));
  assert.equal(xs.size, 2);
});

test('an action linked to another screen moves its button to that screen', () => {
  const { flow, screens, main } = setup();
  const other = flow.addNode('screen', { name: 'Other' }).id;
  const a = addAction(flow, main, 'Go');
  screens.sync(flow);
  const link = flow.incoming(a)[0].id;
  flow.removeLink(link);
  flow.addLink(other, a);
  screens.sync(flow);
  assert.equal(screens.get(main).elements.length, 0);
  assert.equal(screens.get(other).elements[0].actionId, a);
});

test('a linked element changes type only among the clickable ones and cannot be deleted', () => {
  const { flow, screens, main } = setup();
  addAction(flow, main, 'Go');
  screens.sync(flow);
  const id = screens.get(main).elements[0].id;
  for (const type of CLICKABLE_TYPES) assert.equal(screens.setElementType(main, id, type).ok, true, type);
  assert.equal(screens.get(main).elements[0].type, 'card');
  assert.equal(screens.setElementType(main, id, 'label').ok, false);
  assert.equal(screens.get(main).elements[0].type, 'card');
  assert.match(screens.removeElement(main, id).reason, /Delete the action/);
  assert.equal(screens.setElementLabel(main, id, 'x').ok, false);
  assert.equal(screens.get(main).elements.length, 1);
});

test('loose components can be added, moved, resized, relabelled, retyped and deleted', () => {
  const { screens, main } = setup();
  const { id } = screens.addElement(main, 'list');
  assert.deepEqual(screens.get(main).elements[0].items, COMPONENTS.list.items);
  assert.equal(screens.moveElement(main, id, 5, 6).ok, true);
  assert.equal(screens.resizeElement(main, id, 2, 50).ok, false);
  assert.equal(screens.setElementLabel(main, id, 'Menu').ok, true);
  assert.equal(screens.setElementItems(main, id, ['a', 'b']).ok, true);
  assert.equal(screens.setElementType(main, id, 'label').ok, true);
  assert.equal('items' in screens.get(main).elements[0], false);
  assert.equal(screens.setElementItems(main, id, ['a']).ok, false);
  assert.equal(screens.removeElement(main, id).ok, true);
  assert.equal(screens.removeElement(main, id).ok, false);
  assert.equal(screens.addElement(main, 'blob').ok, false);
  assert.equal(screens.addElement('nope', 'label').ok, false);
});

test('the catalogue has the components, patterns and sizes of the design', () => {
  const palette = Object.entries(COMPONENTS).filter(([, c]) => c.palette).map(([t]) => t);
  assert.deepEqual(palette, ['label', 'heading', 'paragraph', 'button', 'positive', 'negative', 'toggle', 'checkbox', 'radioGroup', 'dropdown', 'textField', 'slider', 'progressBar', 'imagePlaceholder', 'icon', 'divider', 'list', 'tabs', 'panel']);
  assert.deepEqual(Object.keys(PATTERNS), ['popup', 'confirmDialog', 'headerBar', 'tabBar', 'settingsRow', 'listWithItems', 'cardGrid', 'toast']);
  assert.deepEqual(SIZE_PRESETS.map((p) => [p.w, p.h]), [[1920, 1080], [1280, 720], [390, 844]]);
  for (const c of Object.values(COMPONENTS)) assert.ok(c.w > 0 && c.h > 0 && typeof c.label === 'string');
  for (const p of Object.values(PATTERNS)) for (const part of p.parts) assert.ok(COMPONENTS[part.type]);
  assert.throws(() => { COMPONENTS.label.w = 1; });
});

test('inserting a pattern adds its components at the position', () => {
  const { screens, main } = setup();
  const res = screens.insertPattern(main, 'confirmDialog', 100, 200);
  assert.equal(res.ok, true);
  const els = screens.get(main).elements;
  assert.equal(els.length, PATTERNS.confirmDialog.parts.length);
  assert.deepEqual([els[0].type, els[0].x, els[0].y], ['panel', 100, 200]);
  assert.equal(new Set(els.map((e) => e.id)).size, els.length);
  assert.equal(screens.insertPattern(main, 'nope').ok, false);
  assert.equal(screens.insertPattern(main, 'tabBar').ok, true);
  assert.deepEqual(screens.get(main).elements.at(-1).items, COMPONENTS.tabs.items);
});

test('canvas size takes a preset only and leaves elements alone', () => {
  const { screens, main } = setup();
  screens.addElement(main, 'label', { x: 1500, y: 900 });
  assert.equal(screens.setSize(main, 1280, 720).ok, true);
  assert.deepEqual(screens.get(main).size, { w: 1280, h: 720 });
  assert.equal(screens.get(main).elements[0].x, 1500);
  assert.equal(screens.setSize(main, 100, 100).ok, false);
});

test('a binned layout can be put back and survives sync; JSON round trip', () => {
  const { flow, screens, main } = setup();
  addAction(flow, main, 'Go');
  const keep = flow.addNode('screen').id;
  screens.sync(flow);
  screens.addElement(main, 'heading', { label: 'Title' });
  const { binId } = flow.removeNode(main, screens.get(main));
  screens.sync(flow);
  assert.equal(screens.get(main), null);
  const res = flow.restore(binId);
  assert.equal(screens.put(res.screenId, res.layout).ok, true);
  screens.sync(flow);
  assert.equal(screens.get(main).elements.length, 2);
  assert.equal(screens.put(main, { nope: 1 }).ok, false);

  const json = JSON.parse(JSON.stringify(screens.toJSON()));
  const back = ScreenSet.fromJSON(json);
  assert.deepEqual(back.toJSON(), screens.toJSON());
  back.sync(flow);
  assert.deepEqual(back.toJSON(), screens.toJSON());
  assert.equal(back.addElement(keep, 'label').id, screens.addElement(keep, 'label').id);
  assert.throws(() => ScreenSet.fromJSON({}));
});
