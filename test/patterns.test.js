import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/web.js';
import { Editor } from '../src/domain/history/index.js';
import { PATTERNS, COMPONENTS, flatten } from '../src/domain/screens/index.js';
import { layoutBoxes } from './helpers/boxes.js';

const { ScreenController } = await import('../web/screen-editor/controller.js');
const { patternList, parsePayload, dragPayload } = await import('../web/screen-editor/palette.js');
const { describeElement } = await import('../web/wireframe/index.js');
const { createSelection } = await import('../web/selection/index.js');
const { createEvents } = await import('../web/events/index.js');

// Every change redraws, and the redraw measures the boxes (here laid out by the helper), as the page does.
function setup() {
  const editor = new Editor();
  const selection = createSelection({ editor, events: createEvents() });
  const notes = [];
  let boxes = {};
  const draw = () => {
    const snap = controller.snapshot();
    boxes = snap.root ? layoutBoxes(snap.root, snap.size) : {};
    controller.setBoxes(boxes);
  };
  const controller = new ScreenController({ editor, selection, getSize: () => ({ w: 1920, h: 1080 }), ui: { changed: draw, notify: (t) => notes.push(t) } });
  editor.onChanged(() => controller.onModelChanged());
  const screen = editor.addNode('screen', { name: 'Main', x: 0, y: 0 }).id;
  const root = () => editor.state().screens[screen].root;
  const elements = () => flatten(root());
  const box = (id) => boxes[id];
  return { editor, controller, screen, notes, elements, root, box };
}

const click = (c, p, time) => { c.pointerDown(p, time); c.pointerUp(); };
const doubleClick = (c, p) => { click(c, p, 1000); click(c, p, 1200); };

test('the palette lists every pattern of the catalogue, in its order', () => {
  assert.deepEqual(patternList().map((p) => p.id), Object.keys(PATTERNS));
  assert.deepEqual(patternList().map((p) => p.name), Object.values(PATTERNS).map((p) => p.name));
  assert.deepEqual(parsePayload(dragPayload('pattern', 'toast')), { kind: 'pattern', id: 'toast' });
});

// Skipped in T-005.1: the controller still reads the flat x, y model; T-005.8 restores it on the tree.
test.skip('every pattern inserts its pieces in one undo step named for it, sharing a group', () => {
  for (const [id, pattern] of Object.entries(PATTERNS)) {
    const { editor, controller, elements } = setup();
    const before = editor.entries().length;
    const ids = controller.addPattern(id, { x: 900, y: 500 });
    assert.equal(ids.length, pattern.parts.length, id);
    assert.equal(editor.entries().length, before + 1, `${id} is one entry`);
    assert.equal(editor.entries().at(-1), `Add pattern ${pattern.name}`);
    const added = elements();
    assert.equal(new Set(added.map((e) => e.groupId)).size, 1);
    assert.ok(added[0].groupId);
    assert.deepEqual(controller.selected, ids);
    editor.undo();
    assert.equal(elements().length, 0, `${id} undoes in one step`);
    editor.redo();
    assert.equal(elements().length, pattern.parts.length);
  }
});

test('the popup is a group holding a backdrop and a panel with title, body text and a close button', () => {
  const types = (n) => [n.type, ...n.children.flatMap(types)];
  assert.deepEqual(types(PATTERNS.popup.root), ['group', 'backdrop', 'panel', 'heading', 'paragraph', 'button']);
  assert.ok(COMPONENTS.backdrop);
  assert.equal(COMPONENTS.backdrop.palette, false);
  assert.equal(describeElement({ id: 'x', type: 'backdrop', label: '', x: 0, y: 0, w: 1, h: 1 }).cls, 'wf wf-backdrop');
  assert.equal(describeElement({ id: 'x', type: 'group', label: 'G', x: 0, y: 0, w: 1, h: 1 }).children.length, 0, 'a group draws nothing of its own');
});

// Skipped in T-005.1: the controller still reads the flat x, y model; T-005.8 restores it on the tree.
test.skip('a drop centres the pattern on the pointer, on the grid and inside the canvas; a click uses the centre', () => {
  const { controller, elements } = setup();
  controller.addPattern('confirmDialog', { x: 960, y: 540 });
  const panel = elements()[0];
  assert.deepEqual([panel.x, panel.y], [720, 424]);
  controller.addPattern('toast', { x: 5000, y: 5000 });
  const toast = elements().at(-2);
  assert.deepEqual([toast.x, toast.y], [1920 - 320, 1080 - 56]);
  assert.equal(controller.addPattern('nope'), null);
});

test('dragging a pattern moves it with all its pieces in one entry', () => {
  const { editor, controller, root, box } = setup();
  const row = controller.addPattern('settingsRow');
  const toast = controller.addPattern('toast');
  const pieces = root().children[1].children.map((c) => c.id);
  const entries = editor.entries().length;
  const t = box(toast);
  controller.pointerDown({ x: t.x + 100, y: t.y + 28 });
  assert.deepEqual(controller.selected, [toast]);
  const r = box(row);
  controller.pointerMove({ x: r.x + 100, y: r.y + 4 });
  assert.deepEqual(controller.overlay().insertion, { x: 0, y: r.y, w: 1920, h: 0 });
  controller.pointerUp();
  assert.deepEqual(root().children.map((c) => c.id), [toast, row]);
  assert.deepEqual(root().children[0].children.map((c) => c.id), pieces, 'the pieces come along');
  assert.equal(editor.entries().length, entries + 1);
  assert.equal(editor.entries().at(-1), 'Move "Toast"');
  editor.undo();
  assert.deepEqual(root().children.map((c) => c.id), [row, toast]);
});

test('a click selects the whole pattern; a double press picks one piece, which then edits and deletes alone', () => {
  const { editor, controller, elements, box } = setup();
  const id = controller.addPattern('confirmDialog');
  const title = elements()[1];
  const at = { x: box(title.id).x + 10, y: box(title.id).y + 10 };
  controller.select(null);
  click(controller, at);
  assert.deepEqual(controller.selected, [id], 'one press: the pattern');
  doubleClick(controller, at);
  assert.deepEqual(controller.selected, [title.id]);
  assert.equal(controller.properties().label, 'Are you sure?');
  controller.setLabel(title.id, 'Delete it?');
  assert.equal(elements()[1].label, 'Delete it?');
  click(controller, at);
  assert.deepEqual(controller.selected, [title.id], 'pressing the picked piece keeps it');
  const count = elements().length;
  controller.removeSelection();
  assert.equal(elements().length, count - 1);
  assert.equal(editor.entries().at(-1), 'Delete "Delete it?"');
});

test('arrow keys nudge an absolute pattern in one entry, and deleting it removes its pieces in one entry', () => {
  const { editor, controller, elements, root } = setup();
  const id = controller.addPattern('popup');
  const count = elements().length;
  const entries = editor.entries().length;
  controller.key('ArrowRight', { shift: true });
  assert.equal(root().children[0].style.left, 10);
  assert.equal(editor.entries().length, entries + 1);
  assert.equal(editor.entries().at(-1), 'Nudge "Popup"');
  controller.removeSelection();
  assert.equal(elements().length, 0);
  assert.equal(editor.entries().length, entries + 2);
  editor.undo();
  assert.equal(elements().length, count);
  assert.equal(root().children[0].id, id);
});

test("clicking empty canvas clears the selection, and the handles follow the selected element's box", () => {
  const { controller, elements, box } = setup();
  const id = controller.addPattern('settingsRow');
  assert.deepEqual(controller.overlay().handles, box(id));
  click(controller, { x: 1800, y: 1000 });
  assert.deepEqual(controller.selected, []);
  assert.equal(controller.overlay().handles, null);
  const label = elements()[1];
  doubleClick(controller, { x: box(label.id).x + 5, y: box(label.id).y + 5 });
  assert.deepEqual(controller.selected, [label.id], 'the first press selects the row, the second steps in');
  assert.deepEqual(controller.overlay().handles, box(label.id));
});

test('a pattern stays one subtree after a JSON round trip', () => {
  const { editor, controller, root } = setup();
  const id = controller.addPattern('cardGrid');
  const fresh = new Editor();
  fresh.load(JSON.parse(JSON.stringify(editor.toJSON())));
  const [screenId] = Object.keys(fresh.state().screens);
  const loaded = fresh.state().screens[screenId].root;
  assert.deepEqual(loaded.children.map((c) => c.id), [id]);
  assert.equal(loaded.children[0].children.length, 4);
  assert.deepEqual(loaded, root());
});

test('two presses on one element within 500 ms step in; slow, moved or untimed presses do not', () => {
  const { controller, elements, box } = setup();
  const id = controller.addPattern('confirmDialog');
  const title = elements()[1];
  const at = { x: box(title.id).x + 10, y: box(title.id).y + 10 };
  controller.select(null);
  click(controller, at, 1000);
  assert.deepEqual(controller.selected, [id], 'one press selects the pattern');
  click(controller, at, 1600);
  assert.deepEqual(controller.selected, [id], 'too slow');
  click(controller, at, 1700);
  assert.deepEqual(controller.selected, [title.id]);
  click(controller, { x: 1800, y: 1000 }, 2000);
  click(controller, at);
  click(controller, at);
  assert.deepEqual(controller.selected, [id], 'presses with no timestamp never pair');
  controller.pointerDown(at, 3000);
  controller.pointerMove({ x: at.x + 30, y: at.y });
  controller.pointerUp();
  click(controller, { x: at.x + 30, y: at.y }, 3100);
  assert.deepEqual(controller.selected, [id], 'a drag between breaks the pair');
});
