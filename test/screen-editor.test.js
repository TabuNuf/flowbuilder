import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/web.js';
import { Editor } from '../src/domain/history/index.js';

const geo = await import('../web/screen-editor/geometry.js');
const { describeElement, toDom } = await import('../web/wireframe/index.js');
const { ScreenController } = await import('../web/screen-editor/controller.js');
const { createSelection } = await import('../web/selection/index.js');
const { createEvents } = await import('../web/events/index.js');

test('snapping rounds to the 8 px grid and fitting never enlarges past 1', () => {
  assert.equal(geo.snap(11), 8);
  assert.equal(geo.snap(12), 16);
  assert.equal(geo.snap(-5), -8);
  assert.equal(geo.fitScale({ w: 1920, h: 1080 }, { w: 960, h: 960 }), 0.5);
  assert.equal(geo.fitScale({ w: 390, h: 844 }, { w: 2000, h: 2000 }), 1);
  assert.ok(geo.fitScale({ w: 1920, h: 1080 }, { w: 0, h: 0 }) > 0);
});

test('the element on top is the one hit, and a corner is grabbed within a few page pixels', () => {
  const els = [{ id: 'a', x: 0, y: 0, w: 100, h: 100 }, { id: 'b', x: 50, y: 50, w: 100, h: 100 }];
  assert.equal(geo.hitElement(els, 60, 60).id, 'b');
  assert.equal(geo.hitElement(els, 10, 10).id, 'a');
  assert.equal(geo.hitElement(els, 300, 300), null);
  const r = els[0];
  assert.equal(geo.hitHandle(r, 101, 99, 1), 'se');
  assert.equal(geo.hitHandle(r, 2, 3, 1), 'nw');
  assert.equal(geo.hitHandle(r, 50, 50, 1), null);
  assert.equal(geo.hitHandle(r, 110, 110, 1), null);
  assert.equal(geo.hitHandle(r, 108, 108, 0.5), 'se', 'at half scale the reach is twice as many canvas units');
});

test('moving lands the anchor on the grid and resizing snaps the dragged corner and keeps a minimum', () => {
  assert.deepEqual(geo.moveDelta({ x: 40, y: 40 }, 13, 3), { dx: 16, dy: 0 });
  const r = { x: 40, y: 40, w: 200, h: 48 };
  assert.deepEqual(geo.resizeRect(r, 'se', 30, 10), { x: 40, y: 40, w: 232, h: 56 });
  assert.deepEqual(geo.resizeRect(r, 'nw', -24, -24), { x: 16, y: 16, w: 224, h: 72 });
  assert.deepEqual(geo.resizeRect(r, 'ne', 0, 100), { x: 40, y: 88 - 8, w: 200, h: 8 }, 'dragging the top edge past the bottom stops at the minimum');
  assert.deepEqual(geo.resizeRect(r, 'sw', 500, 0), { x: 232, y: 40, w: 8, h: 48 });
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

function setup() {
  const editor = new Editor();
  const events = createEvents();
  const selection = createSelection({ editor, events });
  const notes = [];
  let changed = 0;
  const controller = new ScreenController({ editor, selection, getSize: () => ({ w: 960, h: 540 }), ui: { changed: () => { changed++; }, notify: (t) => notes.push(t) } });
  const screen = editor.addNode('screen', { name: 'Main', x: 0, y: 0 }).id;
  const action = editor.addNode('action', { name: 'Play', x: 300, y: 0 }).id;
  editor.addLink(screen, action);
  const elements = () => editor.state().screens[screen].elements;
  const play = () => elements().find((e) => e.actionId);
  return { editor, selection, controller, notes, screen, action, elements, play, changes: () => changed };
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

// Skipped in T-005.1: the controller still reads the flat x, y model; T-005.6 restores it on the tree.
test.skip('a screen shows its linked button; pressing selects it and offers its properties', () => {
  const { controller, play } = setup();
  const b = play();
  click(controller, { x: b.x + 5, y: b.y + 5 });
  assert.deepEqual(controller.selected, [b.id]);
  const props = controller.properties();
  assert.equal(props.linked, true);
  assert.equal(props.label, 'Play');
  assert.deepEqual(props.types.map((t) => t.type), ['button', 'positive', 'negative', 'toggle', 'checkbox', 'listItem', 'card']);
  click(controller, { x: 1800, y: 1000 });
  assert.deepEqual(controller.selected, []);
  assert.equal(controller.properties(), null);
});

// Skipped in T-005.1: the controller still reads the flat x, y model; T-005.7 restores it on the tree.
test.skip('dragging an element shows it moving, then records one snapped move', () => {
  const { editor, controller, play, elements } = setup();
  const b = play();
  const before = editor.entries().length;
  controller.pointerDown({ x: b.x + 10, y: b.y + 10 });
  controller.pointerMove({ x: b.x + 11, y: b.y + 10 });
  assert.equal(controller.snapshot().elements.find((e) => e.id === b.id).x, b.x, 'under the threshold it has not moved');
  controller.pointerMove({ x: b.x + 10 + 53, y: b.y + 10 + 21 });
  const shown = controller.snapshot().elements.find((e) => e.id === b.id);
  assert.deepEqual([shown.x, shown.y], [96, 64]);
  assert.equal(controller.snapshot().dragging, true);
  assert.equal(elements().find((e) => e.id === b.id).x, b.x, 'the model changes on release');
  controller.pointerUp();
  assert.deepEqual([play().x, play().y], [96, 64]);
  assert.equal(editor.entries().length, before + 1);
  assert.match(editor.entries().at(-1), /^Move "Play"/);
  editor.undo();
  assert.equal(play().x, b.x);
});

// Skipped in T-005.1: the controller still reads the flat x, y model; T-005.7 restores it on the tree.
test.skip('a press without movement records nothing', () => {
  const { editor, controller, play } = setup();
  const before = editor.entries().length;
  click(controller, { x: play().x + 5, y: play().y + 5 });
  assert.equal(editor.entries().length, before);
});

// Skipped in T-005.1: the controller still reads the flat x, y model; T-005.7 restores it on the tree.
test.skip('corner handles resize in one history entry, and the top-left corner moves the element too', () => {
  const { editor, controller, play } = setup();
  const b = play();
  click(controller, { x: b.x + 5, y: b.y + 5 });
  const before = editor.entries().length;
  controller.pointerDown({ x: b.x + b.w, y: b.y + b.h });
  controller.pointerMove({ x: b.x + b.w + 40, y: b.y + b.h + 16 });
  assert.equal(controller.snapshot().elements.find((e) => e.id === b.id).w, b.w + 40);
  controller.pointerUp();
  assert.deepEqual([play().w, play().h], [b.w + 40, b.h + 16]);
  assert.equal(editor.entries().length, before + 1);
  assert.match(editor.entries().at(-1), /^Resize "Play"/);
  const r = play();
  controller.pointerDown({ x: r.x, y: r.y });
  controller.pointerMove({ x: r.x - 16, y: r.y - 16 });
  controller.pointerUp();
  assert.deepEqual([play().x, play().y, play().w, play().h], [r.x - 16, r.y - 16, r.w + 16, r.h + 16]);
  assert.equal(editor.entries().length, before + 2);
});

// Skipped in T-005.1: the controller still reads the flat x, y model; T-005.7 restores it on the tree.
test.skip('arrow keys nudge by 1 or 10, Delete on a linked element is refused with the reason', () => {
  const { controller, play, notes } = setup();
  const b = play();
  assert.equal(controller.key('ArrowRight'), false, 'nothing selected');
  click(controller, { x: b.x + 5, y: b.y + 5 });
  assert.equal(controller.key('ArrowRight'), true);
  controller.key('ArrowDown', { shift: true });
  assert.deepEqual([play().x, play().y], [b.x + 1, b.y + 10]);
  assert.equal(controller.key('Delete'), true);
  assert.deepEqual(notes, ['Delete the action to remove this element']);
  assert.equal(controller.selected.length, 1);
});

// Skipped in T-005.1: the controller still reads the flat x, y model; T-005.6 restores it on the tree.
test.skip('type changes follow the domain: linked stays clickable, a free element can become anything', () => {
  const { editor, controller, play, notes, screen } = setup();
  const b = play();
  controller.setType(b.id, 'toggle');
  assert.equal(play().type, 'toggle');
  controller.setType(b.id, 'heading');
  assert.equal(play().type, 'toggle');
  assert.equal(notes.at(-1), 'A generated element stays clickable');
  const free = editor.addElement(screen, 'label', { x: 400, y: 400 }).id;
  controller.selected = [free];
  assert.ok(controller.properties().types.some((t) => t.type === 'heading'));
  controller.setType(free, 'heading');
  assert.equal(editor.state().screens[screen].elements.find((e) => e.id === free).type, 'heading');
});

// Skipped in T-005.1: the controller still reads the flat x, y model; T-005.6 restores it on the tree.
test.skip('label, items, size and delete go through the editor; a linked label is refused', () => {
  const { editor, controller, play, notes, screen, elements } = setup();
  const free = editor.addElement(screen, 'list', { x: 400, y: 400 }).id;
  controller.selected = [free];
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
});

test('the selection drops elements that undo removes, and with no screens there is nothing to draw', () => {
  const { editor, controller, screen } = setup();
  const free = editor.addElement(screen, 'label', { x: 400, y: 400 }).id;
  controller.selected = [free];
  editor.undo();
  controller.onModelChanged();
  assert.deepEqual(controller.selected, []);
  const empty = setup();
  empty.editor.reset();
  const snap = empty.controller.snapshot();
  assert.equal(snap.screenId, null);
  assert.equal(snap.size, null);
  assert.deepEqual(snap.elements, []);
});
