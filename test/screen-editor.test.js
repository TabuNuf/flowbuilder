import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/web.js';
import { Editor } from '../src/domain/editor/index.js';
import { flatten } from '../src/domain/screens/index.js';
import { layoutBoxes } from './helpers/boxes.js';

const geo = await import('../web/screen-editor/geometry.js');
const { fitScale } = await import('../web/wireframe/index.js');
const hits = await import('../web/screen-editor/hits.js');
const { describeElement, toDom } = await import('../web/wireframe/index.js');
const { ScreenController } = await import('../web/screen-editor/controller.js');
const { createSelection } = await import('../web/selection/index.js');

test('snapping rounds to the 8 px grid and fitting never enlarges past 1', () => {
  assert.equal(geo.snap(11), 8);
  assert.equal(geo.snap(12), 16);
  assert.equal(geo.snap(-5), -8);
  assert.equal(fitScale({ w: 1920, h: 1080 }, { w: 960, h: 960 }), 0.5);
  assert.equal(fitScale({ w: 390, h: 844 }, { w: 2000, h: 2000 }), 1);
  assert.ok(fitScale({ w: 1920, h: 1080 }, { w: 0, h: 0 }) > 0);
});

// root > a (row: a1, a2 > a2x), b, and c absolute over a.
const tree = {
  id: 'root', style: {}, children: [
    { id: 'a', style: { flexDirection: 'row' }, children: [{ id: 'a1', style: {}, children: [] }, { id: 'a2', style: {}, children: [{ id: 'a2x', style: {}, children: [] }] }] },
    { id: 'b', style: {}, children: [] },
    { id: 'c', style: { position: 'absolute' }, children: [] },
  ],
};
const treeBoxes = {
  root: { x: 0, y: 0, w: 1000, h: 1000 },
  a: { x: 0, y: 0, w: 400, h: 100 }, a1: { x: 0, y: 0, w: 200, h: 100 }, a2: { x: 200, y: 0, w: 200, h: 100 }, a2x: { x: 210, y: 10, w: 50, h: 50 },
  b: { x: 0, y: 100, w: 400, h: 100 },
  c: { x: 350, y: 50, w: 100, h: 100 },
};

test("a press picks the outermost element below the selection's level, and a double press steps one level in", () => {
  const at = (x, y, sel) => hits.pickAt(tree, treeBoxes, { x, y }, sel);
  assert.equal(at(220, 20), 'a', 'nothing selected: a child of the root');
  assert.equal(at(5, 150), 'b');
  assert.equal(at(380, 80), 'c', 'an absolute element is on top of the flow');
  assert.equal(at(900, 900), null, 'empty canvas');
  assert.equal(at(220, 20, 'a1'), 'a2', 'with a1 selected, its siblings are the level');
  assert.equal(at(5, 150, 'a1'), 'b', 'no sibling there: the level above');
  assert.equal(at(100, 50, 'a2x'), 'a1', 'from a grandchild, the parent level has no hit, so the level above');
  assert.equal(hits.stepIn(tree, treeBoxes, { x: 220, y: 20 }, 'a'), 'a2');
  assert.equal(hits.stepIn(tree, treeBoxes, { x: 220, y: 20 }, 'a2'), 'a2x');
  assert.equal(hits.stepIn(tree, treeBoxes, { x: 300, y: 80 }, 'a2'), null, 'no child under the pointer');
  assert.deepEqual(hits.pathTo(tree, 'a2x').map((n) => n.id), ['root', 'a', 'a2', 'a2x']);
  assert.deepEqual(hits.hitOrder(tree.children).map((n) => n.id), ['c', 'b', 'a']);
});

test('a corner is grabbed within a few page pixels', () => {
  const r = { x: 0, y: 0, w: 100, h: 100 };
  assert.equal(geo.hitHandle(r, 101, 99, 1), 'se');
  assert.equal(geo.hitHandle(r, 2, 3, 1), 'nw');
  assert.equal(geo.hitHandle(r, 50, 50, 1), null);
  assert.equal(geo.hitHandle(r, 110, 110, 1), null);
  assert.equal(geo.hitHandle(r, 108, 108, 0.5), 'se', 'at half scale the reach is twice as many canvas units');
});

test('a corner drag sets width and height on the 8 px grid and keeps a minimum', () => {
  const size = { w: 200, h: 48 };
  assert.deepEqual(geo.resizeBox(size, 'se', 30, 10), { w: 232, h: 56 });
  assert.deepEqual(geo.resizeBox(size, 'nw', -24, -24), { w: 224, h: 72 }, 'west and north grow the other way');
  assert.deepEqual(geo.resizeBox(size, 'ne', 0, 100), { w: 200, h: 8 }, 'never below the minimum');
  assert.deepEqual(geo.resizeBox(size, 'sw', 500, 0), { w: 8, h: 48 });
});

test('a drop lands in the deepest element under the pointer, beside it near its edge, at an index along the direction', () => {
  const at = (x, y, dragged) => hits.dropTarget(tree, treeBoxes, { x, y }, dragged);
  assert.deepEqual(at(500, 500), { parentId: 'root', index: 3, line: { x: 0, y: 200, w: 1000, h: 0 } }, 'below the flow: last, after b');
  assert.equal(at(220, 50).parentId, 'a2', 'the middle of a2 drops into it');
  assert.deepEqual(at(100, 105), { parentId: 'root', index: 1, line: { x: 0, y: 100, w: 1000, h: 0 } }, 'the top edge of b drops before it');
  assert.deepEqual(at(100, 195), { parentId: 'root', index: 3, line: { x: 0, y: 200, w: 1000, h: 0 } }, 'the bottom edge, after it (past the flow: last of all)');
  assert.equal(at(100, 50).parentId, 'a1', 'the middle of a1, across its row parent, drops into it');
  assert.equal(at(100, 150, 'b').parentId, 'root', 'the dragged element is never the target');
  assert.equal(at(230, 30, 'a2').parentId, 'a', 'nor anything inside it');
  assert.equal(at(5000, 5000), null, 'off the canvas');
  const row = { id: 'root', style: { flexDirection: 'row' }, children: [{ id: 'p', style: {}, children: [] }, { id: 'q', style: {}, children: [] }] };
  const rowBoxes = { root: { x: 0, y: 0, w: 1000, h: 100 }, p: { x: 0, y: 0, w: 100, h: 100 }, q: { x: 100, y: 0, w: 100, h: 100 } };
  assert.deepEqual(hits.dropTarget(row, rowBoxes, { x: 190, y: 50 }, 'p'), { parentId: 'root', index: 1, line: { x: 200, y: 0, w: 0, h: 100 } }, 'a row compares x; the index counts without the dragged one');
  assert.deepEqual(hits.dropTarget(row, rowBoxes, { x: 400, y: 50 }), { parentId: 'root', index: 2, line: { x: 200, y: 0, w: 0, h: 100 } });
});

test('arrow keys step by 1, or 10 with Shift', () => {
  assert.deepEqual(geo.nudgeStep('ArrowLeft', false), { dx: -1, dy: 0 });
  assert.deepEqual(geo.nudgeStep('ArrowDown', true), { dx: 0, dy: 10 });
  assert.equal(geo.nudgeStep('a', false), null);
});

test('describeElement places the box and marks linked elements only when asked', () => {
  const e = { id: 'e1', type: 'button', label: 'Play', x: 40, y: 48, w: 200, h: 48, actionId: 'a1' };
  const shape = describeElement(e, { showLinkMark: true });
  assert.deepEqual(shape.style, { position: 'absolute', left: '40px', top: '48px', width: '200px', height: '48px' });
  assert.equal(shape.cls, 'wf wf-button wf-linked');
  const parts = (x) => x.children[0].children; // the parts layer
  assert.equal(parts(shape)[0].text, 'Play');
  assert.ok(parts(shape).some((c) => c.cls === 'wf-link-mark'));
  assert.ok(!parts(describeElement(e)).some((c) => c.cls === 'wf-link-mark'));
  assert.ok(!parts(describeElement({ ...e, actionId: undefined }, { showLinkMark: true })).some((c) => c.cls === 'wf-link-mark'));
});

test('toDom builds nested elements with class, text, style and data', () => {
  const made = [];
  const doc = { createElement: (tag) => { const n = { tag, className: '', style: {}, dataset: {}, kids: [], append(...k) { this.kids.push(...k); } }; made.push(n); return n; } };
  const dom = toDom(doc, describeElement({ id: 'e9', type: 'toggle', label: 'Sound', x: 1, y: 2, w: 3, h: 4 }));
  assert.equal(dom.className, 'wf wf-toggle');
  assert.equal(dom.dataset.id, 'e9');
  assert.equal(dom.style.width, '3px');
  const layer = dom.kids[0];
  assert.equal(layer.className, 'wf-parts');
  assert.equal(layer.kids[0].textContent, 'Sound');
  assert.equal(layer.kids[1].className, 'wf-pill');
});

// The page's loop without a DOM: every change redraws, and the redraw measures the boxes (here laid out by the helper).
function setup() {
  const editor = new Editor();
  const selection = createSelection({ editor });
  const notes = [];
  let changed = 0;
  let boxes = {};
  const draw = () => {
    const snap = controller.snapshot();
    boxes = snap.root ? layoutBoxes(snap.root, snap.size) : {};
    controller.setBoxes(boxes);
  };
  const controller = new ScreenController({ editor, selection, getSize: () => ({ w: 960, h: 540 }), ui: { changed: () => { changed++; draw(); }, notify: (t) => notes.push(t) } });
  editor.onChanged(() => controller.onModelChanged());
  const screen = editor.addNode('screen', { name: 'Main', x: 0, y: 0 }).id;
  const action = editor.addNode('action', { name: 'Play', x: 300, y: 0 }).id;
  editor.addLink(screen, action);
  const elements = () => flatten(editor.state().screens[screen].root);
  const play = () => elements().find((e) => e.actionId);
  const box = (id) => boxes[id];
  return { editor, selection, controller, notes, screen, action, elements, play, box, changes: () => changed };
}

const click = (c, p) => { c.pointerDown(p); c.pointerUp(); };

test('the mode opens on the selected screen, else the first, and the list selects for the other modes', () => {
  const { editor, selection, controller, screen } = setup();
  const other = editor.addNode('screen', { name: 'Other', x: 0, y: 200 }).id;
  assert.equal(controller.screenId, screen, 'none selected: the first screen');
  selection.select(other);
  assert.equal(controller.screenId, other);
  controller.selectScreen(screen);
  assert.equal(selection.get(), screen);
  assert.deepEqual(controller.snapshot().screens.map((s) => s.name), ['Main', 'Other']);
});

test('a screen shows its linked button; pressing selects it and offers its properties', () => {
  const { controller, play, box } = setup();
  const b = box(play().id);
  click(controller, { x: b.x + 5, y: b.y + 5 });
  assert.deepEqual(controller.selected, [play().id]);
  assert.equal(controller.selectedId, play().id);
  assert.deepEqual(controller.overlay().handles, [b], 'the handles draw from the measured box');
  const props = controller.properties();
  assert.equal(props.linked, true);
  assert.equal(props.label, 'Play');
  assert.deepEqual([props.x, props.y, props.w, props.h], [b.x, b.y, b.w, b.h]);
  assert.deepEqual(props.types.map((t) => t.type), ['button', 'positive', 'negative', 'toggle', 'checkbox', 'listItem', 'card']);
  click(controller, { x: 1800, y: 1000 });
  assert.deepEqual(controller.selected, []);
  assert.equal(controller.properties(), null);
  assert.deepEqual(controller.overlay().handles, []);
});

test('a click selects a child of the current level and a double press steps in; select() picks any element', () => {
  const { editor, controller, screen, box } = setup();
  const group = editor.addElement(screen, 'visualElement').id;
  const inner = editor.addElement(screen, 'button', { parentId: group }).id;
  controller.onModelChanged();
  const at = { x: box(inner).x + 40, y: box(inner).y + 20 }; // away from the corners, which grab the handles
  controller.pointerDown(at, 1000); controller.pointerUp();
  assert.deepEqual(controller.selected, [group], 'the outermost element under the pointer');
  controller.pointerDown(at, 1300); controller.pointerUp();
  assert.deepEqual(controller.selected, [inner], 'a double press steps one level in');
  controller.pointerDown(at, 2000); controller.pointerUp();
  assert.deepEqual(controller.selected, [inner], 'pressing the selection keeps it');
  controller.select(group);
  assert.deepEqual(controller.selected, [group]);
  controller.select('root');
  assert.deepEqual(controller.selected, [], 'the root is never selected');
  controller.select(inner);
  controller.select(null);
  assert.deepEqual(controller.selected, []);
});

// A free absolute label at left 40, top 40, laid out from the redraw.
function absoluteLabel(t) {
  const id = t.editor.addElement(t.screen, 'label').id;
  t.editor.setElementStyle(t.screen, id, { position: 'absolute', left: 40, top: 40 });
  t.controller.onModelChanged();
  return id;
}

const rootIds = (t) => t.editor.state().screens[t.screen].root.children.map((c) => c.id);

test('dragging a relative element shows the insertion line, then moves it into another container in one entry', () => {
  const t = setup();
  const { editor, controller, screen, play, box, elements } = t;
  const group = editor.addElement(screen, 'visualElement').id;
  editor.setElementStyle(screen, group, { width: 320, height: 200 });
  controller.onModelChanged();
  const b = box(play().id);
  const before = editor.entries().length;
  controller.pointerDown({ x: b.x + 40, y: b.y + 20 });
  controller.pointerMove({ x: b.x + 41, y: b.y + 20 });
  assert.equal(controller.overlay().insertion, null, 'under the threshold nothing shows');
  const g = box(group);
  controller.pointerMove({ x: g.x + g.w / 2, y: g.y + g.h / 2 });
  assert.equal(controller.snapshot().dragging, true);
  assert.deepEqual(controller.overlay().insertion, { x: g.x, y: g.y, w: g.w, h: 0 });
  assert.deepEqual(rootIds(t), [play().id, group], 'the model changes on release');
  controller.pointerUp();
  assert.equal(controller.overlay().insertion, null);
  assert.deepEqual(rootIds(t), [group]);
  assert.deepEqual(elements().find((e) => e.id === group).children.map((c) => c.id), [play().id]);
  assert.equal(editor.entries().length, before + 1);
  assert.match(editor.entries().at(-1), /^Move "Play"/);
  editor.undo();
  assert.deepEqual(rootIds(t), [play().id, group]);
  const p = box(play().id);
  controller.pointerDown({ x: p.x + 40, y: p.y + 20 });
  controller.pointerMove({ x: 40, y: box(group).y + box(group).h - 5 });
  controller.pointerUp();
  assert.deepEqual(rootIds(t), [group, play().id], 'near the bottom edge of the group: after it');
});

test('a press without movement, or a drag back to the same place, records nothing', () => {
  const { editor, controller, play, box } = setup();
  const before = editor.entries().length;
  const b = box(play().id);
  click(controller, { x: b.x + 40, y: b.y + 20 });
  controller.pointerDown({ x: b.x + 40, y: b.y + 20 });
  controller.pointerMove({ x: b.x + 40, y: b.y + 40 });
  controller.pointerUp();
  assert.equal(editor.entries().length, before);
});

test('dragging an absolute element changes left and top on the grid in one entry, and never reparents', () => {
  const t = setup();
  const { editor, controller, elements } = t;
  const id = absoluteLabel(t);
  const before = editor.entries().length;
  controller.pointerDown({ x: 80, y: 50 });
  assert.deepEqual(controller.selected, [id]);
  controller.pointerMove({ x: 80 + 53, y: 50 + 21 });
  const shown = controller.snapshot().root.children.find((c) => c.id === id);
  assert.deepEqual([shown.style.left, shown.style.top], [96, 64]);
  assert.equal(controller.overlay().insertion, null);
  assert.equal(elements().find((e) => e.id === id).style.left, 40);
  controller.pointerUp();
  assert.deepEqual(rootIds(t).at(-1), id);
  const moved = elements().find((e) => e.id === id);
  assert.deepEqual([moved.style.left, moved.style.top], [96, 64]);
  assert.equal(editor.entries().length, before + 1);
  assert.match(editor.entries().at(-1), /^Move "Label"/);
  editor.undo();
  assert.equal(elements().find((e) => e.id === id).style.left, 40);
});

test("corner handles set width and height in px in one entry; a west corner keeps an absolute element's right edge", () => {
  const t = setup();
  const { editor, controller, play, box, elements } = t;
  const b = box(play().id);
  click(controller, { x: b.x + 40, y: b.y + 20 });
  const before = editor.entries().length;
  controller.pointerDown({ x: b.x + b.w, y: b.y + b.h });
  controller.pointerMove({ x: b.x + b.w + 40, y: b.y + b.h + 16 });
  assert.equal(controller.snapshot().root.children[0].style.width, b.w + 40);
  controller.pointerUp();
  assert.deepEqual([play().style.width, play().style.height], [b.w + 40, b.h + 16]);
  assert.equal(editor.entries().length, before + 1);
  assert.match(editor.entries().at(-1), /^Resize "Play"/);
  controller.pointerDown({ x: 0, y: 0 });
  controller.pointerMove({ x: 500, y: 500 });
  controller.pointerUp();
  assert.deepEqual([play().style.width, play().style.height], [8, 8], 'at least 8');
  const id = absoluteLabel(t);
  controller.select(id);
  controller.pointerDown({ x: 40, y: 40 });
  controller.pointerMove({ x: 24, y: 24 });
  controller.pointerUp();
  const e = elements().find((x) => x.id === id);
  assert.deepEqual([e.style.left, e.style.top, e.style.width, e.style.height], [24, 20, 176, 48]);
  assert.equal(editor.entries().length, before + 5, 'two resizes, the label added and made absolute, its resize');
});

test('arrow keys nudge an absolute element by 1 or 10 and move a relative one among its siblings; Delete on a linked one deletes its action', () => {
  const t = setup();
  const { editor, controller, play, notes, screen, box, elements } = t;
  const group = editor.addElement(screen, 'visualElement').id;
  controller.onModelChanged();
  assert.equal(controller.key('ArrowRight'), false, 'nothing selected');
  const b = box(play().id);
  click(controller, { x: b.x + 40, y: b.y + 20 });
  const before = editor.entries().length;
  assert.equal(controller.key('ArrowDown'), true);
  assert.deepEqual(rootIds(t), [group, play().id]);
  assert.equal(controller.key('ArrowRight'), true, 'already last: used, nothing recorded');
  assert.equal(controller.key('ArrowLeft'), true);
  assert.deepEqual(rootIds(t), [play().id, group]);
  assert.equal(editor.entries().length, before + 2);
  assert.equal(controller.key('Delete'), true);
  assert.deepEqual(notes, []);
  assert.equal(controller.selected.length, 0);
  assert.equal(editor.state().flow.nodes.some((n) => n.type === 'action'), false, 'the action went with its element');
  const id = absoluteLabel(t);
  controller.select(id);
  controller.key('ArrowRight');
  controller.key('ArrowDown', { shift: true });
  const e = elements().find((x) => x.id === id);
  assert.deepEqual([e.style.left, e.style.top], [41, 50]);
  assert.match(editor.entries().at(-1), /^Nudge "Label"/);
});

test('type changes follow the domain: linked stays clickable, a free element can become anything', () => {
  const { editor, controller, play, notes, screen, elements } = setup();
  const b = play();
  controller.setType(b.id, 'toggle');
  assert.equal(play().type, 'toggle');
  controller.setType(b.id, 'heading');
  assert.equal(play().type, 'toggle');
  assert.equal(notes.at(-1), 'A generated element stays clickable');
  const free = editor.addElement(screen, 'label').id;
  controller.select(free);
  assert.ok(controller.properties().types.some((t) => t.type === 'heading'));
  controller.setType(free, 'heading');
  assert.equal(elements().find((e) => e.id === free).type, 'heading');
});

test('label, items, size and delete go through the editor; a linked label is refused', () => {
  const { editor, controller, play, notes, screen, elements } = setup();
  const free = editor.addElement(screen, 'list').id;
  controller.select(free);
  controller.setLabel(free, 'Menu');
  controller.setItems(free, 'One\n\n  Two  \nThree');
  const e = elements().find((x) => x.id === free);
  assert.equal(e.label, 'Menu');
  assert.deepEqual(e.items, ['One', 'Two', 'Three']);
  controller.setLabel(play().id, 'Other');
  assert.equal(notes.at(-1), 'Rename the action to relabel this element');
  assert.equal(controller.scale, 0.5);
  controller.setSize('phone');
  assert.deepEqual(editor.state().screens[screen].size, { w: 390, h: 844 });
  assert.equal(controller.scale, 540 / 844);
  controller.removeSelection();
  assert.ok(!elements().some((x) => x.id === free));
  assert.deepEqual(controller.selected, []);
  assert.match(editor.entries().at(-1), /^Delete "Menu"/);
});

test('the selection drops elements that undo removes, and with no screens there is nothing to draw', () => {
  const { editor, controller, screen } = setup();
  const free = editor.addElement(screen, 'label').id;
  controller.select(free);
  editor.undo();
  assert.deepEqual(controller.selected, []);
  const empty = setup();
  empty.editor.reset();
  const snap = empty.controller.snapshot();
  assert.equal(snap.screenId, null);
  assert.equal(snap.size, null);
  assert.equal(snap.root, null);
});

test('Shift-click adds and takes out elements; the panel shows the shared fields, and a value set there is one undo step on all', async () => {
  const { layoutModel } = await import('../web/screen-editor/layout-panel.js');
  const { layerRows } = await import('../web/screen-editor/layers.js');
  const { propertiesModel } = await import('../web/screen-editor/props-model.js');
  const t = setup();
  const { editor, controller, screen, play, box, elements } = t;
  const a = editor.addElement(screen, 'label').id;
  editor.setElementStyle(screen, a, { flexGrow: 1 });
  controller.onModelChanged();
  const at = (id) => ({ x: box(id).x + 40, y: box(id).y + box(id).h / 2 });
  click(controller, at(play().id));
  controller.pointerDown(at(a), 5000, { shift: true }); controller.pointerUp();
  assert.deepEqual(controller.selected, [play().id, a]);
  assert.equal(controller.overlay().handles.length, 2, 'handles on each');
  const props = controller.properties();
  assert.equal(props.group, true);
  assert.deepEqual(propertiesModel({ screenId: screen, props }), { mode: 'group', heading: '2 elements', sections: ['layout', 'colour', 'delete'] });
  const layout = controller.layout();
  assert.ok(layout.mixed.includes('flexGrow'));
  const grow = layoutModel(layout.style, { mixed: layout.mixed }).flatMap((g) => g.fields).find((f) => f.key === 'flexGrow');
  assert.deepEqual([grow.value, grow.mixed], ['', true], 'values differ: blank');
  const n = editor.entries().length;
  controller.setStyle(layout.id, { flexGrow: '2' });
  const grows = () => [play().id, a].map((id) => elements().find((e) => e.id === id).style.flexGrow);
  assert.deepEqual(grows(), [2, 2]);
  assert.equal(editor.entries().length, n + 1, 'one undo step');
  assert.equal(controller.layout().style.flexGrow, 2, 'now shared');
  editor.undo();
  assert.deepEqual(grows(), [undefined, 1]);
  assert.deepEqual(controller.selected, [play().id, a], 'undo keeps a selection that still exists');
  controller.pointerDown(at(a), 9000, { shift: true }); controller.pointerUp();
  assert.deepEqual(controller.selected, [play().id], 'Shift-click again takes it out');
  controller.select(a, { toggle: true });
  assert.deepEqual(controller.selected, [play().id, a], 'a Shift-click on a layer row adds it');
  const rows = layerRows(editor.state().screens[screen].root, controller.selected);
  assert.deepEqual(rows.filter((r) => r.selected).map((r) => r.id), [play().id, a]);
  click(controller, at(a));
  assert.deepEqual(controller.selected, [a], 'a plain click selects one');
});

test('with several selected, Delete, duplicate, copy and the arrows act on all, each one undo step; a drag moves the pressed one only', () => {
  const t = setup();
  const { editor, controller, screen, play, box, elements } = t;
  const a = editor.addElement(screen, 'label').id;
  const b = editor.addElement(screen, 'label').id;
  controller.onModelChanged();
  const both = () => { controller.select(a); controller.select(b, { toggle: true }); };
  both();
  let n = editor.entries().length;
  assert.equal(controller.key('ArrowUp'), true);
  assert.deepEqual(rootIds(t), [a, b, play().id], 'both a place earlier');
  assert.equal(editor.entries().length, n + 1);
  assert.equal(editor.entries().at(-1), 'Nudge group');
  controller.key('ArrowUp');
  assert.deepEqual(rootIds(t), [a, b, play().id], 'a is first and b never passes it');
  assert.equal(editor.entries().length, n + 1);
  controller.command('duplicate');
  assert.equal(rootIds(t).length, 5);
  assert.equal(controller.selected.length, 2, 'the copies are selected');
  assert.equal(editor.entries().length, n + 2);
  editor.undo();
  both();
  controller.command('copy');
  controller.select(null);
  controller.command('paste');
  assert.equal(rootIds(t).length, 5, 'both pasted');
  assert.equal(editor.entries().length, n + 2);
  editor.undo();
  both();
  controller.key('Delete');
  assert.deepEqual(rootIds(t), [play().id]);
  assert.equal(editor.entries().at(-1), 'Delete group');
  assert.equal(editor.entries().length, n + 2);
  editor.undo();
  const c = absoluteLabel(t);
  const d = absoluteLabel(t);
  editor.setElementStyle(screen, d, { left: 200 });
  controller.onModelChanged();
  controller.select(c);
  controller.select(d, { toggle: true });
  n = editor.entries().length;
  controller.key('ArrowRight');
  assert.deepEqual([c, d].map((id) => elements().find((e) => e.id === id).style.left), [41, 201], 'absolute ones nudge together');
  assert.equal(editor.entries().length, n + 1);
  const p = { x: box(d).x + 40, y: box(d).y + box(d).h / 2 };
  controller.pointerDown(p);
  controller.pointerMove({ x: p.x + 40, y: p.y });
  controller.pointerUp();
  assert.deepEqual(controller.selected, [d]);
  assert.deepEqual([c, d].map((id) => elements().find((e) => e.id === id).style.left), [41, 240], 'only the pressed one moves');
});

test('copy, paste and duplicate through the controller: after the selection, into another screen, each one undo step', async () => {
  const { createClipboard } = await import('../web/screen-editor/clipboard.js');
  const editor = new Editor();
  const s1 = editor.addNode('screen', { name: 'One' }).id;
  const s2 = editor.addNode('screen', { name: 'Two' }).id;
  const action = editor.addNode('action', { name: 'Go' }).id;
  editor.addLink(s1, action);
  const selection = createSelection({ editor });
  const controller = new ScreenController({ editor, selection, getSize: () => ({ w: 960, h: 540 }), ui: { changed() {}, notify() {} }, clipboard: createClipboard() });
  const ids = () => editor.state().screens[s1].root.children.map((e) => e.id);
  const a = editor.addElement(s1, 'panel').id;
  editor.addElement(s1, 'label', { parentId: a });
  const b = editor.addElement(s1, 'label').id;
  selection.select(s1);
  controller.select(a);
  controller.command('copy');
  controller.select(b);
  const entries = editor.entries().length;
  controller.command('paste');
  assert.equal(ids().length, 4);
  assert.equal(ids()[3], controller.selectedId, 'after the selection, and selected');
  assert.equal(editor.state().screens[s1].root.children[3].children.length, 1, 'with its children');
  assert.equal(editor.entries().length, entries + 1);
  controller.command('duplicate');
  assert.equal(ids().length, 5);
  assert.equal(editor.entries().length, entries + 2);
  editor.undo();
  assert.equal(ids().length, 4);
  controller.select(null);
  selection.select(s2);
  controller.command('paste');
  assert.equal(editor.state().screens[s2].root.children.length, 1, 'into another screen as the last child of the root');
  selection.select(s1);
  const generated = editor.state().screens[s1].root.children.find((e) => e.actionId === action).id;
  controller.select(generated);
  controller.command('copy');
  selection.select(s2);
  controller.select(null);
  controller.command('paste');
  const pasted = editor.state().screens[s2].root.children.at(-1);
  assert.equal(pasted.actionId, undefined, 'a generated element pastes plain');
  assert.equal(pasted.type, 'button');
});

test('the element menu lists Copy, Paste, Duplicate and Delete, with Paste grey until something is copied and Delete always on', async () => {
  const { elementMenuItems } = await import('../web/screen-editor/element-menu.js');
  const state = (items) => items.map((i) => `${i.id}:${i.enabled}`);
  assert.deepEqual(elementMenuItems().map((i) => i.label), ['Copy', 'Paste', 'Duplicate', 'Delete']);
  assert.deepEqual(state(elementMenuItems({ canPaste: false })), ['copy:true', 'paste:false', 'duplicate:true', 'delete:true']);
  assert.deepEqual(state(elementMenuItems({ canPaste: true })), ['copy:true', 'paste:true', 'duplicate:true', 'delete:true']);
  assert.deepEqual(state(elementMenuItems({ canPaste: true, linked: true })), ['copy:true', 'paste:true', 'duplicate:true', 'delete:true']);
});

test('the element menu offers Set as standard, Reset to standard only for own non-position keys, and Reset standard only when one is set', async () => {
  const { elementMenuItems } = await import('../web/screen-editor/element-menu.js');
  const ids = (o) => elementMenuItems(o).map((i) => i.id);
  assert.deepEqual(ids({ typeName: 'Button' }), ['copy', 'paste', 'duplicate', 'setStandard', 'delete']);
  assert.deepEqual(ids({ typeName: 'Button', own: ['position', 'left', 'top'] }), ['copy', 'paste', 'duplicate', 'setStandard', 'delete'], 'a position alone is not a style of its own');
  assert.deepEqual(ids({ typeName: 'Button', own: ['width'] }), ['copy', 'paste', 'duplicate', 'setStandard', 'resetToStandard', 'delete']);
  assert.deepEqual(ids({ typeName: 'Button', hasStandard: true }), ['copy', 'paste', 'duplicate', 'setStandard', 'clearStandard', 'delete']);
  assert.deepEqual(ids({ typeName: 'Button', hasStandard: true, own: ['color'] }), ['copy', 'paste', 'duplicate', 'setStandard', 'resetToStandard', 'clearStandard', 'delete']);
  const items = elementMenuItems({ typeName: 'Button', hasStandard: true, own: ['color'] });
  assert.deepEqual(items.slice(3, 6).map((i) => i.label), ['Set as standard for Button', 'Reset to standard', 'Reset standard for Button']);
});

test('the menu commands set the standard, reset the element to it and clear it, each one history entry', () => {
  const { editor, controller, screen, play, elements, selection } = setup();
  const a = editor.addElement(screen, 'label').id;
  editor.setElementStyle(screen, a, { backgroundColor: '#ff0000', width: 90 });
  controller.select(a);
  const n = editor.entries().length;
  controller.command('setStandard');
  assert.equal(editor.state().standards.label.backgroundColor, '#ff0000');
  const b = editor.addElement(screen, 'label').id;
  assert.equal(elements().find((e) => e.id === b).style.backgroundColor, '#ff0000', 'a new label follows the standard');
  assert.deepEqual(controller.properties().own, [], 'the standard moved the settings out of own');
  assert.equal(controller.layout().own.includes('width'), false, 'greyed in the panel');
  controller.setStyle(a, { backgroundColor: '#00ff00' });
  assert.ok(controller.properties().ownColours.backgroundColor);
  controller.command('resetToStandard');
  assert.equal(elements().find((e) => e.id === a).style.backgroundColor, '#ff0000');
  assert.deepEqual(elements().find((e) => e.id === a).own, []);
  controller.command('clearStandard');
  assert.equal(Object.hasOwn(editor.state().standards, 'label'), false);
  assert.ok(editor.entries().length > n);
  assert.ok(play() && selection);
});

test('leadsTo lists none and the other screens, shows a condition target greyed, and the panel gets a Leads to section', async () => {
  const { leadsTo, propertiesModel, elementProps } = await import('../web/screen-editor/props-model.js');
  const flow = {
    nodes: [{ id: 's1', type: 'screen', name: 'A' }, { id: 's2', type: 'screen', name: 'B' }, { id: 'a1', type: 'action', name: 'Go' }, { id: 'c1', type: 'condition', name: 'Door?' }],
    links: [{ id: 'l1', from: 's1', to: 'a1' }, { id: 'l2', from: 'a1', to: 's2' }],
  };
  assert.deepEqual(leadsTo(flow, 's1', { id: 'e1', type: 'button' }), { current: null, options: [{ id: null, name: 'None' }, { id: 's2', name: 'B' }] });
  assert.equal(leadsTo(flow, 's1', { id: 'e1', type: 'button', actionId: 'a1' }).current, 's2');
  assert.equal(leadsTo(flow, 's1', { id: 'e1', type: 'label' }), null);
  flow.links[1].to = 'c1';
  const cond = leadsTo(flow, 's1', { id: 'e1', type: 'button', actionId: 'a1' });
  assert.equal(cond.current, 'c1');
  assert.equal(cond.options.at(-1).disabled, true);
  const props = elementProps({ id: 'e1', type: 'button', label: 'x', style: {} }, undefined, cond);
  assert.ok(propertiesModel({ screenId: 's1', props }).sections.includes('leads'));
  assert.ok(!propertiesModel({ screenId: 's1', props: { ...props, leads: null } }).sections.includes('leads'));
});

test('viewport: zoom stays within 25 % to 400 % of fit, zooms around a point, pans and fits', async () => {
  const vp = { ...(await import('../web/screen-editor/viewport.js')), ...(await import('../web/viewport/index.js')) };
  const fit = 0.5;
  const v = { x: 100, y: 50, k: 1 };
  assert.equal(vp.zoomAt(v, fit, 0, 0, 100).k, vp.MAX_ZOOM);
  assert.equal(vp.zoomAt(v, fit, 0, 0, 0.001).k, vp.MIN_ZOOM);
  const z = vp.zoomAt(v, fit, 300, 200, 2);
  assert.equal(z.k, 2);
  const before = { x: (300 - v.x) / (fit * v.k), y: (200 - v.y) / (fit * v.k) };
  const after = { x: (300 - z.x) / (fit * z.k), y: (200 - z.y) / (fit * z.k) };
  assert.deepEqual(after, before, 'the canvas point under the pointer stays under it');
  assert.deepEqual(vp.panBy(v, 5, -7), { x: 105, y: 43, k: 1 });
  assert.deepEqual(vp.fitView({ w: 800, h: 400 }, { w: 1000, h: 500 }, 1), { x: 100, y: 50, k: 1 });
  assert.ok(vp.wheelFactor(100) < 1 && vp.wheelFactor(-100) > 1);
});

test('the open screen opens fitted, zooms and pans, and hits stay right after a zoom', () => {
  const { controller, play, box, selection, editor, screen } = setup();
  assert.equal(controller.snapshot().zoom.k, 1);
  assert.equal(controller.snapshot().zoom.percent, 50);
  const fitScaleNow = controller.scale;
  assert.equal(fitScaleNow, 0.5);
  controller.view.zoomCentre(2);
  assert.equal(controller.scale, 1);
  assert.equal(controller.snapshot().zoom.percent, 100);
  // Canvas units do not change with the zoom: the same canvas point still hits the same element.
  const b = box(play().id);
  click(controller, { x: b.x + 5, y: b.y + 5 });
  assert.deepEqual(controller.selected, [play().id]);
  // The handle reach is 7 page pixels; at 100 % that is 7 canvas units.
  const sel = controller.overlay().handles[0];
  controller.pointerUp();
  controller.pointerDown({ x: sel.x + sel.w + 5, y: sel.y + sel.h + 5 });
  assert.deepEqual(controller.selected, [], 'five canvas units off a corner is outside the reach at 100 %');
  controller.pointerUp();
  controller.view.pan(-30, -40);
  const moved = controller.snapshot().zoom;
  controller.view.pan(-10, 0);
  assert.equal(controller.snapshot().zoom.x, moved.x + 10);
  controller.view.fit();
  assert.equal(controller.scale, 0.5);
  controller.view.zoomCentre(2);
  const other = editor.addNode('screen', { name: 'Other', x: 0, y: 200 }).id;
  selection.select(other);
  assert.equal(controller.scale, 0.5, 'another screen opens fitted');
  selection.select(screen);
  assert.equal(controller.scale, 0.5, 'and so does coming back');
});

test('a middle-button drag, or a left drag with Space held, pans the view by the page pixels and selects nothing', () => {
  const { editor, controller, play, box } = setup();
  const b = box(play().id);
  const on = { x: b.x + 40, y: b.y + 20 };
  const entries = editor.entries().length;
  const start = controller.snapshot().zoom;
  controller.pointerDown(on, 1000, { button: 1, page: { x: 100, y: 100 } });
  assert.equal(controller.snapshot().cursor, 'grabbing');
  controller.pointerMove(on, { x: 130, y: 80 });
  controller.pointerMove(on, { x: 140, y: 90 });
  controller.pointerUp();
  assert.deepEqual([controller.snapshot().zoom.x, controller.snapshot().zoom.y], [start.x + 40, start.y - 10]);
  assert.deepEqual(controller.selected, [], 'no selection change');
  assert.equal(controller.snapshot().cursor, null);
  controller.space(true);
  assert.equal(controller.snapshot().cursor, 'grab');
  controller.pointerDown(on, 2000, { button: 0, page: { x: 0, y: 0 } });
  controller.pointerMove(on, { x: -20, y: 5 });
  controller.pointerUp();
  assert.deepEqual([controller.snapshot().zoom.x, controller.snapshot().zoom.y], [start.x + 20, start.y - 5]);
  assert.deepEqual(controller.selected, []);
  controller.space(false);
  controller.pointerDown({ x: -50, y: -50 }, 3000, { button: 0, page: { x: 0, y: 0 }, beside: true });
  controller.pointerUp();
  click(controller, on);
  assert.deepEqual(controller.selected, [play().id], 'Space released: a press selects again');
  assert.equal(editor.entries().length, entries, 'no Editor command');
});

test('a wheel zooms with Cmd or ctrl held (a pinch arrives as ctrl), and pans otherwise', async () => {
  const { isZoomWheel } = await import('../web/shell/index.js');
  assert.equal(isZoomWheel({ metaKey: true, ctrlKey: false }, 'MacIntel'), true);
  assert.equal(isZoomWheel({ metaKey: false, ctrlKey: true }, 'MacIntel'), true);
  assert.equal(isZoomWheel({ metaKey: false, ctrlKey: false }, 'MacIntel'), false);
});

test('the Screens canvas draws the paper dots (16 px, the Flow dot colour) and Play does not', async () => {
  const fs = await import('node:fs');
  const se = fs.readFileSync(new URL('../web/screen-editor/screen-editor.css', import.meta.url), 'utf8');
  assert.match(se, /\.se-canvas \{[^}]*radial-gradient\([^)]*var\(--paper-dot\)[^}]*16px 16px/);
  assert.ok(!/paper-dot/.test(fs.readFileSync(new URL('../web/play/play.css', import.meta.url), 'utf8')));
});

test('the Unit field converts from the measured boxes in one entry, blank when units differ; a corner resize of a % element writes % of the parent', () => {
  const t = setup();
  const { editor, controller, play, box, elements, screen } = t;
  const b = box(play().id);
  controller.select(play().id);
  assert.equal(controller.layout().unit, 'px');
  const before = editor.entries().length;
  controller.setUnit(play().id, '%');
  assert.equal(play().unit, '%');
  assert.equal(play().style.width, `${Math.round((b.w / 1920) * 10000) / 100}%`);
  assert.equal(editor.entries().length, before + 1);
  const other = editor.addElement(screen, 'label').id;
  controller.onModelChanged();
  controller.select(other);
  controller.select(play().id, { toggle: true });
  assert.deepEqual([controller.layout().unit, controller.layout().mixedUnit], [null, true]);
  controller.setUnit([other, play().id], '%');
  assert.equal(elements().find((e) => e.id === other).unit, '%');
  assert.equal(controller.layout().mixedUnit, false);
  controller.select(play().id);
  editor.setElementStyle(screen, play().id, { width: '50%', height: '25%' });
  controller.onModelChanged();
  const r = box(play().id);
  controller.pointerDown({ x: r.x + r.w, y: r.y + r.h });
  controller.pointerMove({ x: r.x + r.w + 96, y: r.y + r.h + 50 });
  assert.deepEqual([controller.snapshot().root.children[0].style.width, controller.snapshot().root.children[0].style.height], ['55%', '29.63%']);
  controller.pointerUp();
  assert.deepEqual([play().style.width, play().style.height], ['55%', '29.63%']);
  assert.match(editor.entries().at(-1), /^Resize "Play"/);
});

test('a split handle between two % siblings moves the shared edge: sum kept, 5 % floor, whole percent, one undo step, a corner wins', () => {
  const t = setup();
  const { editor, controller, screen, box, elements } = t;
  const row = editor.addElement(screen, 'visualElement').id;
  editor.setElementStyle(screen, row, { flexDirection: 'row' });
  const a = editor.addElement(screen, 'visualElement', { parentId: row }).id;
  const b = editor.addElement(screen, 'visualElement', { parentId: row }).id;
  controller.onModelChanged();
  const widths = () => [a, b].map((id) => elements().find((e) => e.id === id).style.width);
  assert.deepEqual(widths(), ['50%', '50%']);
  const ba = box(a);
  const edge = { x: ba.x + ba.w, y: ba.y + 40 };
  controller.pointerMove({ x: edge.x + 5, y: edge.y });
  assert.equal(controller.snapshot().cursor, 'col-resize', 'within 6 page px of the edge (scale 1 here)');
  controller.pointerMove({ x: edge.x + 40, y: edge.y });
  assert.equal(controller.snapshot().cursor, null);
  const before = editor.entries().length;
  controller.pointerDown(edge);
  controller.pointerMove({ x: edge.x + 100, y: edge.y });
  assert.deepEqual(controller.snapshot().root.children.at(-1).children.map((c) => c.style.width), ['55%', '45%'], 'whole percent');
  assert.match(controller.overlay().split.text, /55% \| 45%/);
  assert.deepEqual(widths(), ['50%', '50%'], 'the model changes on release');
  controller.pointerUp();
  assert.deepEqual(widths(), ['55%', '45%']);
  assert.equal(editor.entries().length, before + 1);
  assert.equal(editor.entries().at(-1), 'Resize split');
  const e2 = { x: box(a).x + box(a).w, y: box(a).y + 40 };
  controller.pointerDown(e2);
  controller.pointerMove({ x: e2.x - 5000, y: e2.y });
  controller.pointerUp();
  assert.deepEqual(widths(), ['5%', '95%'], 'each keeps at least 5 %');
  controller.pointerDown({ x: box(a).x + box(a).w, y: box(a).y + 40 });
  controller.pointerMove({ x: 5000, y: 0 });
  controller.pointerUp();
  assert.deepEqual(widths(), ['95%', '5%']);
  editor.undo();
  assert.deepEqual(widths(), ['5%', '95%']);
  assert.equal(controller.overlay().split, null);
  // a selected element's corner handle wins over the split where they meet
  controller.select(a);
  const corner = { x: box(a).x + box(a).w, y: box(a).y + box(a).h };
  const e = box(a);
  const n = editor.index;
  controller.pointerDown({ x: e.x + e.w, y: e.y + e.h });
  controller.pointerMove({ x: e.x + e.w + 16, y: e.y + e.h });
  assert.equal(controller.snapshot().cursor, null);
  controller.pointerUp();
  assert.equal(editor.entries().at(-1).startsWith('Resize "'), true, JSON.stringify(corner));
  assert.equal(editor.index, n + 1);
});

test('a thumbnail draws a component from its standard (resolved style, label, items, children), patterns resolve their pieces, and the key moves only with its types', async () => {
  const { thumbnailPlan, thumbnailKey } = await import('../web/screen-editor/thumbnail.js');
  const { editor, controller, screen } = setup();
  const id = editor.addElement(screen, 'button').id;
  editor.addElement(screen, 'label', { parentId: id });
  editor.setElementLabel(screen, id, 'Buy now');
  editor.setElementStyle(screen, id, { backgroundColor: '#ff0000', width: 200 });
  controller.select(id);
  controller.command('setStandard');
  const standards = editor.state().standards;
  const plain = thumbnailPlan('component', 'button');
  assert.equal(plain.root.children[0].children.length, 0, 'no standard: the catalogue component');
  const plan = thumbnailPlan('component', 'button', standards);
  const piece = plan.root.children[0];
  assert.equal(piece.label, 'Buy now');
  assert.equal(piece.style.backgroundColor, '#ff0000');
  assert.equal(piece.children.length, 1, 'the standard\'s children are drawn');
  assert.equal(piece.children[0].type, 'label');
  assert.equal(plan.w, 200, 'a px width from the standard sizes the frame');
  const popup = thumbnailPlan('pattern', 'popup', standards);
  const buttons = popup.elements.filter((e) => e.type === 'button');
  assert.ok(buttons.length && buttons.every((b) => b.style.backgroundColor === '#ff0000'), 'pattern pieces follow the standard');
  assert.equal(popup.elements.find((e) => e.type === 'button').label, 'Close', 'a pattern keeps its own labels');
  const other = { ...standards, toggle: { backgroundColor: '#00ff00' } };
  assert.equal(thumbnailKey('component', 'button', other), thumbnailKey('component', 'button', standards), 'another type changing leaves the picture');
  assert.notEqual(thumbnailKey('component', 'button', {}), thumbnailKey('component', 'button', standards));
});
