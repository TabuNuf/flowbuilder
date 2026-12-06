import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/web.js';
import { Editor } from '../src/domain/editor/index.js';
import { wheelFactor } from '../web/viewport/index.js';
import { wrapLabel, labelBox } from '../web/flow-editor/label.js';
import { contextItems } from '../web/flow-editor/actions.js';
import { createSelection } from '../web/selection/index.js';

const { toWorld, toScreen, zoomAt, fitView, MIN_ZOOM, MAX_ZOOM } = await import('../web/flow-editor/viewport.js');
const { contains, hitNode, hitHandle, handlePoint, edgePoint, freeSpot, fitLabel, halfExtents, hitResize, dragSize } = await import('../web/flow-editor/geometry.js');
const { CanvasController } = await import('../web/flow-editor/controller.js');

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);

test('zoom keeps the world point under the pointer where it is, and stays within limits', () => {
  const view = { x: 40, y: 20, k: 1 };
  const before = toWorld(view, 300, 200);
  const zoomed = zoomAt(view, 300, 200, 1.5);
  const after = toWorld(zoomed, 300, 200);
  near(after.x, before.x);
  near(after.y, before.y);
  assert.equal(zoomAt(view, 0, 0, 1000).k, MAX_ZOOM);
  assert.equal(zoomAt(view, 0, 0, 0.0001).k, MIN_ZOOM);
  const s = toScreen(zoomed, before.x, before.y);
  near(s.x, 300);
  assert.ok(wheelFactor(-100) > 1 && wheelFactor(100) < 1);
});

test('fit shows every node centred and never zooms in past 1', () => {
  assert.deepEqual(fitView([], 800, 600), { x: 0, y: 0, k: 1 });
  const one = fitView([{ type: 'screen', x: 0, y: 0 }], 800, 600);
  assert.equal(one.k, 1);
  const c = toScreen(one, 0, 0);
  near(c.x, 400);
  near(c.y, 300);
  const far = fitView([{ type: 'screen', x: 0, y: 0 }, { type: 'screen', x: 4000, y: 0 }], 800, 600);
  assert.ok(far.k < 0.25 && far.k >= MIN_ZOOM);
});

test('hit testing follows each shape', () => {
  const circle = { type: 'action', x: 0, y: 0 };
  const rect = { type: 'screen', x: 0, y: 0 };
  const diamond = { type: 'condition', x: 0, y: 0 };
  assert.equal(contains(circle, 30, 30), false); // inside the square, outside the circle
  assert.equal(contains(circle, 20, 20), true);
  assert.equal(contains(rect, 79, 31), true);
  assert.equal(contains(rect, 81, 0), false);
  assert.equal(contains(diamond, 70, 30), false); // inside the box, outside the diamond
  assert.equal(contains(diamond, 40, 20), true);
  const a = { id: 'a', type: 'screen', x: 0, y: 0 };
  const b = { id: 'b', type: 'screen', x: 20, y: 0 };
  assert.equal(hitNode([a, b], 10, 0).id, 'b', 'the later node is on top');
  assert.equal(hitNode([a, b], 500, 0), null);
});

test('the edge handle is hit near the right edge, more generously when zoomed out', () => {
  const n = { id: 'a', type: 'screen', x: 0, y: 0 };
  assert.deepEqual(handlePoint(n), { x: 80, y: 0 });
  assert.equal(hitHandle([n], 84, 0, 1)?.id, 'a');
  assert.equal(hitHandle([n], 100, 0, 1), null);
  assert.equal(hitHandle([n], 100, 0, 0.25)?.id, 'a');
});

test('arrows meet the outline of each shape', () => {
  const c = edgePoint({ type: 'action', x: 0, y: 0 }, 100, 0);
  assert.deepEqual(c, { x: 40, y: 0 });
  const r = edgePoint({ type: 'screen', x: 0, y: 0 }, 0, 100);
  assert.deepEqual(r, { x: 0, y: 32 });
  const d = edgePoint({ type: 'condition', x: 0, y: 0 }, 0, -100);
  near(d.x, 0);
  near(d.y, -55, 1e-6);
  const diag = edgePoint({ type: 'screen', x: 0, y: 0 }, 160, 64);
  assert.ok(contains({ type: 'screen', x: 0, y: 0 }, diag.x - 0.001, diag.y - 0.001));
  assert.deepEqual(edgePoint({ type: 'screen', x: 5, y: 5 }, 5, 5), { x: 5, y: 5 });
  assert.equal(halfExtents({ type: 'action' }).hw, 40);
});

test('a new node does not land on another, and long names are cut', () => {
  const nodes = [{ x: 0, y: 0 }, { x: 32, y: 32 }];
  assert.deepEqual(freeSpot(nodes, 0, 0), { x: 64, y: 64 });
  // A screen 200 wide at the centre: a new screen steps on until the boxes, 16 px apart, no longer overlap.
  const screen = [{ type: 'screen', x: 0, y: 0, w: 200, h: 64 }];
  const spot = freeSpot(screen, 0, 0, { hw: 100, hh: 32 });
  assert.ok(spot.y >= 64 + 16, `the new screen clears the old one, at ${spot.y}`);
  assert.deepEqual(freeSpot([], 7, 9), { x: 7, y: 9 });
  assert.equal(fitLabel('Main menu', 22), 'Main menu');
  assert.equal(fitLabel('A very long screen name indeed', 10), 'A very lo…');
});

function setup() {
  const editor = new Editor();
  const notes = [];
  const edits = [];
  const menus = [];
  const drops = [];
  let changed = 0;
  const controller = new CanvasController({
    editor,
    selection: createSelection({ editor }),
    getSize: () => ({ w: 800, h: 600 }),
    ui: { changed: () => { changed++; }, notify: (t) => notes.push(t), edit: (s) => edits.push(s), menu: (p, items, pick) => menus.push({ p, items, pick }), drop: (p, spec, pick) => drops.push({ p, ...spec, pick }) },
  });
  return { editor, controller, notes, edits, menus, drops, changes: () => changed };
}

test('the toolbar asks for a name at the view centre, then adds the node with a readable history label', () => {
  const { editor, controller, edits } = setup();
  controller.startAdd('screen');
  assert.equal(edits.length, 1);
  assert.equal(edits[0].x, 400);
  assert.equal(edits[0].y, 300);
  edits[0].commit('Main menu');
  const [node] = editor.state().flow.nodes;
  assert.deepEqual([node.type, node.name, node.x, node.y], ['screen', 'Main menu', 400, 300]);
  assert.deepEqual(controller.selection, { kind: 'node', id: node.id });
  assert.equal(editor.entries().at(-1), 'Add screen "Main menu"');

  controller.startAdd('action');
  edits[1].commit('   ');
  const action = editor.state().flow.nodes[1];
  assert.equal(action.name, 'New action', 'an empty name keeps the default');
  assert.notDeepEqual([action.x, action.y], [node.x, node.y], 'it does not land on the first node');
  controller.startAdd('condition');
  edits[2].commit('Developer mode');
  const cond = editor.state().flow.nodes[2];
  assert.deepEqual([cond.type, cond.condition], ['condition', 'Developer mode']);
});

test('a new node lands at the view centre of the panned and zoomed view', () => {
  const { editor, controller, edits } = setup();
  controller.view = { x: -400, y: -300, k: 2 }; // world (400, 300) is at the screen centre
  controller.startAdd('screen');
  edits[0].commit('A');
  const n = editor.state().flow.nodes[0];
  assert.deepEqual([n.x, n.y], [400, 300]);
});

function withNode() {
  const s = setup();
  s.editor.addNode('screen', { name: 'Main menu', x: 200, y: 150 });
  const id = s.editor.state().flow.nodes[0].id;
  return { ...s, id };
}

test('dragging a node records one move; a plain click selects without recording', () => {
  const { editor, controller, id } = withNode();
  const before = editor.entries().length;
  controller.pointerDown({ x: 200, y: 150 });
  controller.pointerUp({ x: 200, y: 150 });
  assert.deepEqual(controller.selection, { kind: 'node', id });
  assert.equal(editor.entries().length, before);

  controller.pointerDown({ x: 200, y: 150 });
  controller.pointerMove({ x: 230, y: 170 }, { free: true });
  const mid = controller.snapshot().nodes[0];
  assert.deepEqual([mid.x, mid.y], [230, 170]);
  assert.equal(editor.state().flow.nodes[0].x, 200, 'the model moves only on release');
  controller.pointerMove({ x: 260, y: 190 }, { free: true });
  controller.pointerUp();
  assert.deepEqual([editor.state().flow.nodes[0].x, editor.state().flow.nodes[0].y], [260, 190]);
  assert.equal(editor.entries().length, before + 1);
  assert.equal(editor.entries().at(-1), 'Move "Main menu"');
  editor.undo();
  assert.equal(editor.state().flow.nodes[0].x, 200);
});

test('a drag at another zoom moves by world distance', () => {
  const { editor, controller } = withNode();
  controller.view = { x: 0, y: 0, k: 2 };
  controller.pointerDown({ x: 400, y: 300 });
  controller.pointerMove({ x: 440, y: 300 }, { free: true });
  controller.pointerUp();
  assert.equal(editor.state().flow.nodes[0].x, 220);
});

test('Space-drag and middle-drag pan; the wheel pans; Cmd-wheel zooms around the pointer', () => {
  const { controller, editor } = withNode();
  const before = editor.entries().length;
  controller.pointerDown({ x: 600, y: 500 }, 0, { pan: true });
  controller.pointerMove({ x: 650, y: 480 });
  controller.pointerUp();
  assert.deepEqual(controller.view, { x: 50, y: -20, k: 1 });
  assert.equal(controller.selection, null);
  assert.equal(editor.entries().length, before, 'panning is not a change');
  controller.wheel({ x: 300, y: 300 }, 30, { deltaX: 10 });
  assert.deepEqual(controller.view, { x: 40, y: -50, k: 1 });
  const w = toWorld(controller.view, 300, 300);
  controller.wheel({ x: 300, y: 300 }, -200, { zoom: true });
  assert.ok(controller.view.k > 1);
  const after = toWorld(controller.view, 300, 300);
  near(after.x, w.x);
  near(after.y, w.y);
  controller.zoomStep(1.25);
  assert.ok(controller.view.k > 1.25);
  controller.zoomStep('fit');
  assert.equal(controller.view.k, 1);
});

// Two presses with timestamps, as the page sends them; each press redraws, so the browser's dblclick never comes.
const doublePress = (c, p, t = 1000) => { c.pointerDown(p, t); c.pointerUp(p); c.pointerDown(p, t + 200); c.pointerUp(p); };

test('a double press on a node renames it in place through the editor; an empty or unchanged name does nothing', () => {
  const { editor, controller, edits, id } = withNode();
  doublePress(controller, { x: 200, y: 150 });
  assert.equal(edits.length, 1);
  assert.equal(edits[0].initial, 'Main menu');
  assert.deepEqual(controller.selection, { kind: 'node', id });
  const count = editor.entries().length;
  edits[0].commit('  ');
  edits[0].commit('Main menu');
  assert.equal(editor.entries().length, count);
  edits[0].commit('Title screen');
  assert.equal(editor.state().flow.nodes[0].name, 'Title screen');
  assert.equal(editor.entries().at(-1), 'Rename "Main menu" to "Title screen"');
  doublePress(controller, { x: 700, y: 500 });
  assert.equal(edits.length, 1, 'a double press on empty space edits nothing');
});

test('slow presses, a drag, or presses without timestamps are not a double-click', () => {
  const { controller, edits } = withNode();
  const p = { x: 200, y: 150 };
  controller.pointerDown(p, 1000); controller.pointerUp(p);
  controller.pointerDown(p, 1800); controller.pointerUp(p);
  assert.equal(edits.length, 0, 'too slow');
  controller.pointerDown(p, 3000); controller.pointerMove({ x: 240, y: 150 }); controller.pointerUp();
  controller.pointerDown({ x: 240, y: 150 }, 3100); controller.pointerUp();
  assert.equal(edits.length, 0, 'the first press was a drag');
  controller.pointerDown(p); controller.pointerUp(p);
  controller.pointerDown(p); controller.pointerUp(p);
  assert.equal(edits.length, 0, 'no timestamps');
});

test('the properties panel shows a Name field for any node, and it renames through the editor', async () => {
  const { nodeProperties } = await import('../web/flow-editor/properties.js');
  const { editor, controller, id } = withNode();
  editor.addNode('action', { name: 'Open', x: 400, y: 150 });
  const act = editor.state().flow.nodes[1].id;
  const flow = editor.state().flow;
  assert.equal(nodeProperties(flow, null), null);
  assert.deepEqual(nodeProperties(flow, { kind: 'node', id }), { id, type: 'screen', name: 'Main menu', options: null });
  assert.equal(nodeProperties(flow, { kind: 'node', id: act }).name, 'Open');
  // The panel's Enter or blur calls commitRename with the node it was focused on.
  controller.commitRename(id, 'Title screen');
  controller.commitRename(act, ' Start game ');
  const [screen, action] = editor.state().flow.nodes;
  assert.deepEqual([screen.name, action.name], ['Title screen', 'Start game']);
  assert.equal(editor.entries().at(-1), 'Rename "Open" to "Start game"');
});

test('a condition node edits its condition name, and renaming keeps a matching condition in one entry', () => {
  const { editor, controller, edits } = setup();
  controller.startAdd('condition');
  edits[0].commit('Developer mode');
  const id = editor.state().flow.nodes[0].id;
  controller.startEditCondition(id);
  assert.equal(edits[1].initial, 'Developer mode');
  edits[1].commit('Debug build');
  assert.equal(editor.state().flow.nodes[0].condition, 'Debug build');
  assert.equal(editor.state().flow.nodes[0].name, 'Developer mode');

  const second = setup();
  second.controller.startAdd('condition');
  second.edits[0].commit('Is admin');
  const count = second.editor.entries().length;
  second.controller.startRename(second.editor.state().flow.nodes[0].id);
  second.edits[1].commit('Admin check');
  const n = second.editor.state().flow.nodes[0];
  assert.deepEqual([n.name, n.condition], ['Admin check', 'Admin check']);
  assert.equal(second.editor.entries().length, count + 1);
  second.editor.undo();
  assert.deepEqual([second.editor.state().flow.nodes[0].name, second.editor.state().flow.nodes[0].condition], ['Is admin', 'Is admin']);
});

test('delete removes the selection, and a deleted screen is reported as binned', () => {
  const { editor, controller, notes } = withNode();
  controller.removeSelection();
  assert.equal(editor.state().flow.nodes.length, 1, 'nothing is selected yet');
  controller.pointerDown({ x: 200, y: 150 });
  controller.pointerUp();
  controller.removeSelection();
  assert.equal(editor.state().flow.nodes.length, 0);
  assert.equal(editor.state().flow.bin.length, 1);
  assert.equal(controller.selection, null);
  assert.deepEqual(notes, ['"Main menu" is in the bin']);
  assert.equal(editor.entries().at(-1), 'Delete "Main menu"');
});

test('undo drops a selection whose node is gone', () => {
  const { editor, controller, edits } = setup();
  controller.startAdd('screen');
  edits[0].commit('A');
  assert.ok(controller.selection);
  editor.undo();
  controller.onModelChanged();
  assert.equal(controller.selection, null);
});

test('the context menu offers start screen only on a screen that is not the start, and a refusal shows its reason', () => {
  const { editor, controller, menus, notes } = setup();
  editor.addNode('screen', { name: 'One', x: 100, y: 100 });
  editor.addNode('screen', { name: 'Two', x: 400, y: 100 });
  editor.addNode('action', { name: 'Go', x: 250, y: 300 });
  const [one, two, go] = editor.state().flow.nodes;
  controller.contextMenu({ x: 100, y: 100 });
  assert.deepEqual(menus[0].items.map((i) => i.id), ['rename', 'delete'], 'One is already the start');
  controller.contextMenu({ x: 400, y: 100 });
  assert.deepEqual(menus[1].items.map((i) => i.id), ['start', 'rename', 'delete']);
  menus[1].pick('start');
  assert.equal(editor.state().flow.startScreenId, two.id);
  assert.equal(editor.entries().at(-1), 'Make "Two" the start screen');
  controller.runAction('start', { kind: 'node', id: go.id });
  assert.deepEqual(notes, ['The start must be a screen']);
  assert.ok(one);
  controller.contextMenu({ x: 700, y: 550 });
  assert.equal(menus.length, 2, 'no menu on empty space');
  const flow = editor.state().flow;
  assert.deepEqual(contextItems(flow, { kind: 'node', id: go.id }).map((i) => i.id), ['rename', 'delete']);
  editor.addNode('condition', { name: 'C' });
  const cond = editor.state().flow.nodes.at(-1);
  assert.ok(contextItems(editor.state().flow, { kind: 'node', id: cond.id }).some((i) => i.id === 'condition'));
});

test('fit centres a loaded flow', () => {
  const { editor, controller } = withNode();
  controller.fit();
  const c = toScreen(controller.view, 200, 150);
  near(c.x, 400);
  near(c.y, 300);
  assert.ok(editor);
});

test('dragging the corner of a selected screen keeps its top-left corner, in one undo step, never below 120 x 48', () => {
  const { editor, controller } = setup();
  const id = editor.addNode('screen', { x: 0, y: 0, name: 'Home' }).id;
  controller.pointerDown(toScreen(controller.view, 0, 0)); // select
  controller.pointerUp(toScreen(controller.view, 0, 0));
  const corner = toScreen(controller.view, 80, 32);
  controller.pointerDown(corner);
  controller.pointerMove(toScreen(controller.view, 130, 52));
  assert.equal(controller.snapshot().nodes[0].w, 210);
  controller.pointerUp(toScreen(controller.view, 130, 52));
  const node = () => editor.state().flow.nodes.find((n) => n.id === id);
  const corner0 = () => [node().x - node().w / 2, node().y - node().h / 2];
  assert.deepEqual([node().w, node().h], [210, 84]);
  assert.deepEqual(corner0(), [-80, -32]);
  assert.deepEqual([node().x, node().y], [25, 10]);
  const before = editor.entries().length;
  controller.pointerDown(toScreen(controller.view, 130, 52));
  controller.pointerMove(toScreen(controller.view, -70, -20));
  controller.pointerUp(toScreen(controller.view, -70, -20));
  assert.deepEqual([node().w, node().h], [120, 48]);
  assert.deepEqual(corner0(), [-80, -32]);
  assert.equal(editor.entries().length, before + 1);
  editor.undo();
  assert.deepEqual([node().w, node().h], [210, 84]);
  assert.deepEqual([node().x, node().y], [25, 10]);
});

test('actions show no resize handle and geometry reads a screen size', () => {
  const screen = { type: 'screen', x: 0, y: 0, w: 200, h: 100 };
  assert.deepEqual(halfExtents(screen), { hw: 100, hh: 50 });
  assert.ok(contains(screen, 99, 49) && !contains(screen, 101, 0));
  assert.deepEqual(handlePoint(screen), { x: 100, y: 0 });
  assert.equal(edgePoint(screen, 1000, 0).x, 100);
});

test('the link settings change each setting and flip as single entries; a refused flip says why', async () => {
  const { linkProperties, stylePatch } = await import('../web/flow-editor/link-properties.js');
  const { editor, controller, notes } = setup();
  const a = editor.addNode('screen', { x: 0, y: 0, name: 'A' }).id;
  const b = editor.addNode('screen', { x: 300, y: 0, name: 'B' }).id;
  const act = editor.addNode('action', { x: 150, y: 0, name: 'Go' }).id;
  const l1 = editor.addLink(a, act).id;
  const l2 = editor.addLink(act, b).id;
  const link = (id) => editor.state().flow.links.find((l) => l.id === id);
  assert.deepEqual(linkProperties(editor.state().flow, { kind: 'link', id: l1 }), { id: l1, label: '', placeholder: '', direction: 'one', line: 'solid', weight: 'normal', animate: true });
  assert.equal(linkProperties(editor.state().flow, { kind: 'node', id: a }), null);
  controller.setLinkStyle(l1, stylePatch('direction', 'both'));
  controller.setLinkStyle(l1, stylePatch('line', 'dashed'));
  controller.setLinkStyle(l1, stylePatch('weight', 'bold'));
  assert.deepEqual(linkProperties(editor.state().flow, { kind: 'link', id: l1 }), { id: l1, label: '', placeholder: '', direction: 'both', line: 'dashed', weight: 'bold', animate: true });
  controller.setLinkStyle(l1, stylePatch('animate', false));
  assert.equal(linkProperties(editor.state().flow, { kind: 'link', id: l1 }).animate, false);
  editor.undo();
  assert.equal(linkProperties(editor.state().flow, { kind: 'link', id: l1 }).animate, true, 'the Animate checkbox is one command');
  editor.undo();
  assert.equal(link(l1).weight, undefined);
  assert.equal(link(l1).line, 'dashed');
  controller.flipLink(l2);
  assert.deepEqual(notes, ['That action already leaves a screen']);
  assert.deepEqual([link(l2).from, link(l2).to], [act, b], 'a refused flip leaves the link as it was');
  const lone = editor.addNode('action', { x: 0, y: 200, name: 'Lone' }).id;
  const l3 = editor.addLink(a, lone).id;
  controller.flipLink(l3);
  assert.deepEqual([link(l3).from, link(l3).to], [lone, a]);
  editor.undo();
  assert.deepEqual([link(l3).from, link(l3).to], [a, lone]);
});

function dropFrom(controller, node, to) {
  const from = toScreen(controller.view, node.x + 80, node.y);
  const end = toScreen(controller.view, to.x, to.y);
  controller.pointerDown(from);
  controller.pointerMove(end);
  controller.pointerUp(end);
}

test('a link dropped on empty canvas offers the allowed types; a pick adds a linked node in one undo step and opens its name', () => {
  const { editor, controller, drops, edits } = setup();
  const id = editor.addNode('screen', { x: 0, y: 0, name: 'Home' }).id;
  dropFrom(controller, editor.state().flow.nodes[0], { x: 300, y: 200 });
  assert.equal(drops.length, 1);
  assert.deepEqual(drops[0].items.map((i) => i.id), ['action', 'note'], 'a note can be linked from anywhere');
  assert.equal(drops[0].reason, '');
  const before = editor.entries().length;
  drops[0].pick('action');
  const flow = editor.state().flow;
  assert.equal(flow.nodes.length, 2);
  assert.deepEqual(flow.links.map((l) => [l.from, l.to]), [[id, flow.nodes[1].id]]);
  assert.deepEqual([flow.nodes[1].x, flow.nodes[1].y], [300, 200]);
  assert.equal(editor.entries().length, before + 1);
  assert.equal(editor.entries().at(-1), 'Add action from "Home"');
  assert.deepEqual(controller.selection, { kind: 'node', id: flow.nodes[1].id });
  assert.equal(edits.length, 1, 'the name opens in place');
  edits[0].commit('Go');
  assert.equal(editor.state().flow.nodes[1].name, 'Go');
  editor.undo();
  editor.undo();
  assert.deepEqual([editor.state().flow.nodes.length, editor.state().flow.links.length], [1, 0]);
});

test('a drop from a node with no allowed type shows the reason, and a drop on a node still links', () => {
  const { editor, controller, drops, notes } = setup();
  const a = editor.addNode('screen', { x: 0, y: 0, name: 'A' }).id;
  const go = editor.addNode('action', { x: 200, y: 0, name: 'Go' }).id;
  const b = editor.addNode('screen', { x: 400, y: 0, name: 'B' }).id;
  editor.addLink(a, go);
  editor.addLink(go, b);
  controller.pointerDown(toScreen(controller.view, 240, 0)); // the action's handle
  controller.pointerMove(toScreen(controller.view, 240, 300));
  controller.pointerUp(toScreen(controller.view, 240, 300));
  assert.equal(drops.length, 1);
  assert.deepEqual(drops[0].items.map((i) => i.id), ['note'], 'only a note, which follows no rule');
  assert.ok(drops[0].reason.length > 0);
  assert.equal(editor.state().flow.nodes.length, 3);
  assert.deepEqual(notes, []);
  const c = editor.addNode('screen', { x: 0, y: 300, name: 'C' }).id;
  editor.addNode('action', { x: 300, y: 300, name: 'Fresh' });
  controller.pointerDown(toScreen(controller.view, 80, 300));
  controller.pointerMove(toScreen(controller.view, 300, 300));
  controller.pointerUp(toScreen(controller.view, 300, 300));
  assert.equal(drops.length, 1, 'no popup when released on a node');
  assert.ok(editor.state().flow.links.some((l) => l.from === c));
});

const areaOf = (editor) => editor.state().flow.areas ?? [];

test('+ Area then a drag draws an area, a plain click draws the default size; each is one undo step', () => {
  const { editor, controller } = setup();
  controller.startArea();
  assert.equal(controller.snapshot().drawing, true);
  controller.pointerDown({ x: 100, y: 100 });
  controller.pointerMove({ x: 600, y: 400 });
  assert.equal(controller.snapshot().areas.length, 1, 'the draw shows while dragging');
  controller.pointerUp({ x: 600, y: 400 });
  const [area] = areaOf(editor);
  assert.deepEqual([area.x, area.y, area.w, area.h], [100, 100, 500, 300]);
  assert.equal(editor.entries().at(-1), 'Add area');
  assert.deepEqual(controller.selection, { kind: 'area', id: area.id });
  assert.equal(controller.snapshot().drawing, false);
  controller.startArea();
  controller.pointerDown({ x: 50, y: 60 });
  controller.pointerUp({ x: 50, y: 60 });
  const second = areaOf(editor)[1];
  assert.deepEqual([second.x, second.y, second.w, second.h], [50, 60, 400, 260]);
  editor.undo();
  assert.equal(areaOf(editor).length, 1);
});

test('dragging an area title moves it with the nodes inside in one undo step; the inside still pans', () => {
  const { editor, controller } = setup();
  const inside = editor.addNode('screen', { x: 150, y: 120, name: 'In' }).id;
  const outside = editor.addNode('screen', { x: 700, y: 120, name: 'Out' }).id;
  const id = editor.addArea({ x: 0, y: 0, w: 400, h: 260 }).id;
  const before = editor.entries().length;
  controller.pointerDown({ x: 300, y: 10 });
  controller.pointerMove({ x: 350, y: 40 }, { free: true });
  assert.equal(controller.snapshot().nodes.find((n) => n.id === inside).x, 200, 'the preview moves the nodes too');
  controller.pointerUp({ x: 350, y: 40 });
  const node = (nid) => editor.state().flow.nodes.find((n) => n.id === nid);
  assert.deepEqual([areaOf(editor)[0].x, areaOf(editor)[0].y], [50, 30]);
  assert.deepEqual([node(inside).x, node(inside).y], [200, 150]);
  assert.equal(node(outside).x, 700);
  assert.equal(editor.entries().length, before + 1);
  editor.undo();
  assert.deepEqual([areaOf(editor)[0].x, node(inside).x], [0, 150]);
  controller.pointerDown({ x: 300, y: 200 }); // inside the area, below the title: a click on empty canvas
  controller.pointerUp({ x: 300, y: 200 });
  assert.equal(controller.selection, null);
  assert.equal(areaOf(editor)[0].id, id);
});

test('the corner handle resizes a selected area and moves no node; Delete removes only the area', () => {
  const { editor, controller } = setup();
  editor.addNode('screen', { x: 150, y: 120, name: 'In' });
  const id = editor.addArea({ x: 0, y: 0, w: 400, h: 260 }).id;
  controller.pointerDown({ x: 300, y: 10 });
  controller.pointerUp({ x: 300, y: 10 });
  const before = editor.entries().length;
  controller.pointerDown({ x: 400, y: 260 });
  controller.pointerMove({ x: 500, y: 300 });
  controller.pointerUp({ x: 500, y: 300 });
  assert.deepEqual([areaOf(editor)[0].w, areaOf(editor)[0].h], [500, 300]);
  assert.equal(editor.state().flow.nodes[0].x, 150);
  assert.equal(editor.entries().length, before + 1);
  controller.pointerDown({ x: 500, y: 300 });
  controller.pointerMove({ x: 10, y: 10 });
  controller.pointerUp({ x: 10, y: 10 });
  assert.deepEqual([areaOf(editor)[0].w, areaOf(editor)[0].h], [160, 100], 'never below the minimum');
  controller.removeSelection();
  assert.equal(areaOf(editor).length, 0);
  assert.equal(editor.state().flow.nodes.length, 1);
  assert.equal(controller.selection, null);
  editor.undo();
  assert.equal(areaOf(editor)[0].id, id);
});

test('two presses on an area title rename it, as does the context menu; one undo step each', () => {
  const { editor, controller, edits, menus } = setup();
  editor.addArea({ x: 0, y: 0, w: 400, h: 260 });
  controller.pointerDown({ x: 300, y: 10 }, 1000);
  controller.pointerUp({ x: 300, y: 10 });
  assert.equal(edits.length, 0);
  controller.pointerDown({ x: 300, y: 10 }, 1300);
  controller.pointerUp({ x: 300, y: 10 });
  assert.equal(edits.length, 1);
  assert.equal(edits[0].initial, 'Area');
  const before = editor.entries().length;
  edits[0].commit('Login');
  assert.equal(areaOf(editor)[0].name, 'Login');
  assert.equal(editor.entries().length, before + 1);
  controller.contextMenu({ x: 300, y: 10 });
  assert.deepEqual(menus.at(-1).items.map((i) => i.id), ['rename', 'delete']);
  menus.at(-1).pick('rename');
  assert.equal(edits.length, 2);
  menus.at(-1).pick('delete');
  assert.equal(areaOf(editor).length, 0);
});

const eight = (t) => t.length * 8;

test('a label wraps at spaces, breaks a long word, and ends in an ellipsis when the lines run out', () => {
  assert.deepEqual(wrapLabel('Main menu', 200, 2, eight).lines, ['Main menu']);
  assert.deepEqual(wrapLabel('Open the main menu', 80, 3, eight).lines, ['Open the', 'main menu']);
  assert.deepEqual(wrapLabel('Supercalifragilistic', 80, 3, eight).lines, ['Supercalif', 'ragilistic']);
  const cut = wrapLabel('one two three four five six', 80, 2, eight).lines;
  assert.equal(cut.length, 2);
  assert.ok(cut[1].endsWith('…') && eight(cut[1]) <= 80);
  assert.deepEqual(wrapLabel('', 80, 2, eight).lines, ['']);
  assert.ok(labelBox('action', 60, 60).width > labelBox('action', 24, 24).width);
});

test('a corner drag resizes an action as a circle and a condition as a diamond; any node has the handle', () => {
  const action = { type: 'action', x: 0, y: 0 };
  assert.ok(hitResize(action, 40, 40, 1));
  assert.deepEqual(dragSize(action, 60, 30), { w: 100, h: 100, x: 10, y: 10 });
  assert.equal(dragSize(action, -30, -30).w, 48);
  const cond = { type: 'condition', x: 0, y: 0 };
  assert.ok(hitResize(cond, 85, 55, 1));
  assert.deepEqual(dragSize(cond, -500, -500), { w: 64, h: 48, x: -53, y: -31 });
  const big = { type: 'action', x: 0, y: 0, w: 120, h: 120 };
  assert.equal(handlePoint(big).x, 60);
  assert.ok(contains(big, 55, 0) && !contains(big, 61, 0));
});

test('dragging the corner of an action is one undo step and keeps it a circle', () => {
  const { editor, controller } = setup();
  const id = editor.addNode('action', { x: 0, y: 0, name: 'Go' }).id;
  controller.pointerDown(toScreen(controller.view, 0, 0));
  controller.pointerUp(toScreen(controller.view, 0, 0));
  const before = editor.entries().length;
  controller.pointerDown(toScreen(controller.view, 40, 40));
  controller.pointerMove(toScreen(controller.view, 70, 60));
  controller.pointerUp(toScreen(controller.view, 70, 60));
  const node = editor.state().flow.nodes.find((n) => n.id === id);
  assert.deepEqual([node.w, node.h], [110, 110]);
  assert.equal(editor.entries().length, before + 1);
});

function three() {
  const s = setup();
  const ids = [
    s.editor.addNode('screen', { name: 'A', x: 100, y: 100 }).id,
    s.editor.addNode('action', { name: 'B', x: 300, y: 100 }).id,
    s.editor.addNode('screen', { name: 'C', x: 500, y: 400 }).id,
  ];
  return { ...s, ids };
}
const click = (c, p, mods) => { c.pointerDown(p, 0, mods); c.pointerUp(p); };
const selectedIds = (c) => [...c.snapshot().selectedIds].sort();

test('Shift-click adds a node to the selection and takes it out again; several show a count and no single selection', () => {
  const { controller, ids } = three();
  click(controller, { x: 100, y: 100 });
  click(controller, { x: 300, y: 100 }, { shift: true });
  assert.deepEqual(selectedIds(controller), [ids[0], ids[1]].sort());
  assert.equal(controller.snapshot().count, 2);
  assert.equal(controller.selection, null);
  click(controller, { x: 300, y: 100 }, { shift: true });
  assert.deepEqual(controller.selection, { kind: 'node', id: ids[0] });
});

test('a box drawn on empty canvas selects the nodes it touches; Shift keeps the old selection', () => {
  const { controller, ids, editor } = three();
  const before = editor.entries().length;
  controller.pointerDown({ x: 20, y: 20 });
  controller.pointerMove({ x: 340, y: 140 });
  assert.ok(controller.snapshot().box, 'the box shows while dragging');
  controller.pointerUp({ x: 340, y: 140 });
  assert.deepEqual(selectedIds(controller), [ids[0], ids[1]].sort());
  assert.equal(controller.snapshot().box, null);
  controller.pointerDown({ x: 450, y: 350 }, 0, { shift: true });
  controller.pointerMove({ x: 560, y: 450 }, 0);
  controller.pointerUp({ x: 560, y: 450 });
  assert.equal(controller.snapshot().count, 3);
  assert.equal(editor.entries().length, before, 'selecting is not a change');
  click(controller, { x: 700, y: 560 });
  assert.equal(controller.snapshot().count, 0);
});

test('Cmd-A selects every node', () => {
  const { controller, ids } = three();
  controller.selectAll();
  assert.deepEqual(selectedIds(controller), [...ids].sort());
});

test('dragging one selected node moves the whole selection as one undo step', () => {
  const { controller, editor, ids } = three();
  controller.selectAll();
  const before = editor.entries().length;
  controller.pointerDown({ x: 100, y: 100 });
  controller.pointerMove({ x: 130, y: 120 }, { free: true });
  assert.equal(controller.snapshot().nodes[2].x, 530, 'the preview moves them all');
  controller.pointerUp({ x: 130, y: 120 });
  const nodes = editor.state().flow.nodes;
  assert.deepEqual(nodes.map((n) => [n.x, n.y]), [[130, 120], [330, 120], [530, 420]]);
  assert.equal(editor.entries().length, before + 1);
  assert.equal(controller.snapshot().count, 3, 'the selection stays');
  editor.undo();
  assert.deepEqual(editor.state().flow.nodes.map((n) => n.x), [100, 300, 500]);
  assert.equal(ids.length, 3);
});

test('moving a selection that holds an area moves the area and its nodes once', () => {
  const { controller, editor } = setup();
  const n = editor.addNode('screen', { name: 'In', x: 150, y: 120 }).id;
  const a = editor.addArea({ x: 0, y: 0, w: 400, h: 260 }).id;
  controller.selection = { kind: 'area', id: a };
  click(controller, { x: 150, y: 120 }, { shift: true });
  assert.equal(controller.snapshot().count, 2);
  controller.pointerDown({ x: 150, y: 120 });
  controller.pointerMove({ x: 170, y: 120 }, { free: true });
  controller.pointerUp({ x: 170, y: 120 });
  assert.equal(editor.state().flow.nodes.find((x) => x.id === n).x, 170);
  assert.equal(editor.state().flow.areas[0].x, 20);
  assert.equal(editor.state().flow.areas[0].id, a);
});

test('Delete removes the whole selection as one undo step; screens go to the bin', () => {
  const { controller, editor, notes } = three();
  controller.selectAll();
  const before = editor.entries().length;
  controller.removeSelection();
  assert.equal(editor.state().flow.nodes.length, 0);
  assert.equal(editor.entries().length, before + 1);
  assert.equal(controller.snapshot().count, 0);
  assert.ok(notes.some((t) => t.includes('2 screens')));
  editor.undo();
  assert.equal(editor.state().flow.nodes.length, 3);
});

test('a dragged node lands on the grid by its top-left corner; Alt leaves it free', () => {
  const snapped = withNode(); // a screen at (200, 150): top-left (120, 118)
  snapped.controller.pointerDown({ x: 200, y: 150 });
  snapped.controller.pointerMove({ x: 233, y: 171 });
  snapped.controller.pointerUp();
  const n = snapped.editor.state().flow.nodes[0];
  assert.deepEqual([n.x - 80, n.y - 32], [160, 140]);
  const free = withNode();
  free.controller.pointerDown({ x: 200, y: 150 });
  free.controller.pointerMove({ x: 233, y: 171 }, { free: true });
  free.controller.pointerUp();
  assert.deepEqual([free.editor.state().flow.nodes[0].x, free.editor.state().flow.nodes[0].y], [233, 171]);
});

test('the floating toolbar stays inside the canvas', async () => {
  const { clampPlace } = await import('../web/flow-editor/chrome.js');
  const size = { w: 300, h: 40 };
  const bounds = { w: 800, h: 600 };
  assert.deepEqual(clampPlace({ x: 12, y: 12 }, size, bounds), { x: 12, y: 12 });
  assert.deepEqual(clampPlace({ x: -50, y: -5 }, size, bounds), { x: 0, y: 0 });
  assert.deepEqual(clampPlace({ x: 900, y: 700 }, size, bounds), { x: 500, y: 560 });
  assert.deepEqual(clampPlace({ x: 10, y: 10 }, size, { w: 200, h: 20 }), { x: 0, y: 0 });
});

test('the flow key map covers S, A, C, N, H, R, F, Delete, Backspace and Escape, and ignores each while typing or with a modifier', async () => {
  const { flowKey, runFlowKey, tooltip } = await import('../web/flow-editor/keys.js');
  const expected = { s: 'addScreen', a: 'addAction', c: 'addCondition', n: 'addNote', h: 'hideActions', r: 'area', f: 'fit', Delete: 'remove', Backspace: 'remove', Escape: 'clear' };
  for (const [key, action] of Object.entries(expected)) {
    assert.equal(flowKey({ key }), action, key);
    assert.equal(flowKey({ key }, { typing: true }), null, `${key} while typing`);
    assert.equal(flowKey({ key }, { modified: true }), null, `${key} with a modifier`);
  }
  assert.equal(flowKey({ key: 'S' }), 'addScreen', 'caps lock');
  assert.equal(flowKey({ key: 'x' }), null);
  assert.equal(tooltip('Add screen', 'addScreen'), 'Add screen (S)');
  assert.equal(tooltip('Hide actions', 'hideActions'), 'Hide actions (H)');
  const calls = [];
  const fake = new Proxy({}, { get: (_, name) => (...args) => calls.push([name, ...args]) });
  runFlowKey('addCondition', fake);
  runFlowKey('addNote', fake);
  runFlowKey('hideActions', fake);
  runFlowKey('remove', fake);
  runFlowKey('clear', fake, () => calls.push(['close']));
  assert.deepEqual(calls, [['startAdd', 'condition'], ['startAdd', 'note'], ['toggleSwitch', 'hideActions'], ['removeSelection'], ['close'], ['clearSelection']]);
});

test('Escape clears the selection', () => {
  const { controller } = withNode();
  controller.pointerDown({ x: 200, y: 150 });
  controller.pointerUp({ x: 200, y: 150 });
  assert.ok(controller.selection);
  controller.clearSelection();
  assert.equal(controller.selection, null);
});

test('the Hide actions and Animate switches live in the controller, start off and on, and reach the snapshot', () => {
  const { controller } = withNode();
  assert.deepEqual(controller.switches, { hideActions: false, animate: true });
  controller.toggleSwitch('hideActions');
  controller.toggleSwitch('animate');
  const snap = controller.snapshot();
  assert.equal(snap.hideActions, true);
  assert.equal(snap.animate, false);
});

test('N and the toolbar add a note at the view centre through a several-line box; the text is kept with its line breaks', () => {
  const { editor, controller, edits } = setup();
  controller.startAdd('note');
  assert.equal(edits[0].multiline, true);
  assert.deepEqual([edits[0].x, edits[0].y], [400, 300]);
  edits[0].commit('First line\nSecond line');
  const [note] = editor.state().flow.nodes;
  assert.deepEqual([note.type, note.name, note.x, note.y], ['note', 'First line\nSecond line', 400, 300]);
  assert.deepEqual(controller.selection, { kind: 'node', id: note.id });
  assert.match(editor.entries().at(-1), /^Add note/);
  controller.startRename(note.id);
  assert.equal(edits[1].multiline, true);
  assert.equal(edits[1].initial, 'First line\nSecond line');
  edits[1].commit('Only one');
  assert.equal(editor.state().flow.nodes[0].name, 'Only one');
  controller.startAdd('screen');
  assert.equal(edits[2].multiline, false, 'other types keep the one-line box');
});

test('a link dragged from a note to a node, or to a note, is a note link; the drop popup offers Note from a node', () => {
  const { editor, controller, drops } = setup();
  const n = editor.addNode('note', { x: 0, y: 0, name: 'Hint' }).id;
  const s = editor.addNode('screen', { x: 400, y: 0, name: 'Home' }).id;
  const { halfExtents: half } = { halfExtents };
  const from = editor.state().flow.nodes[0];
  const out = { x: from.x + half(from).hw, y: from.y };
  controller.pointerDown(toScreen(controller.view, out.x, out.y));
  controller.pointerMove(toScreen(controller.view, 400, 0));
  controller.pointerUp(toScreen(controller.view, 400, 0));
  const [link] = editor.state().flow.links;
  assert.deepEqual([link.from, link.to, link.note], [n, s, true]);
  assert.deepEqual(drops, []);
  editor.undo();
  dropFrom(controller, editor.state().flow.nodes[1], { x: 600, y: 300 });
  assert.ok(drops.at(-1).items.some((i) => i.id === 'note'));
  drops.at(-1).pick('note');
  assert.equal(editor.state().flow.nodes.at(-1).type, 'note');
  assert.equal(editor.state().flow.links.at(-1).note, true);
});

test('the Text field of a note takes several lines and commits on Cmd-Enter or leaving it', async () => {
  const real = globalThis.document;
  const make = (tag) => {
    const el = { tag, children: [], attrs: {}, listeners: {}, className: '', textContent: '', value: '', hidden: false };
    el.append = (...k) => { el.children.push(...k); };
    el.replaceChildren = (...k) => { el.children = k; };
    el.setAttribute = (k, v) => { el.attrs[k] = v; };
    el.addEventListener = (t, fn) => { el.listeners[t] = fn; };
    el.blur = () => el.listeners.blur();
    return el;
  };
  globalThis.document = { createElement: make };
  try {
    const { createNodeProperties } = await import('../web/flow-editor/properties.js');
    const calls = [];
    const host = make('div');
    const panel = createNodeProperties(host, { onRename: (id, text) => calls.push([id, text]), onToggle() {}, isMod: (e) => e.mod === true });
    const [, field] = host.children[0].children;
    const [caption, line, text] = field.children;
    panel.update({ id: 'n1', type: 'note', name: 'a\nb', options: null });
    assert.deepEqual([caption.textContent, line.hidden, text.hidden, text.value], ['Text', true, false, 'a\nb']);
    text.listeners.focus();
    text.value = 'a\nb\nc';
    text.listeners.keydown({ key: 'Enter', mod: false });
    assert.deepEqual(calls, [], 'Enter adds a line');
    text.listeners.keydown({ key: 'Enter', mod: true });
    assert.deepEqual(calls, [['n1', 'a\nb\nc']]);
    panel.update({ id: 's1', type: 'screen', name: 'Home', options: null });
    assert.deepEqual([caption.textContent, line.hidden, text.hidden], ['Name', false, true]);
  } finally { globalThis.document = real; }
});

function linkSetup() {
  const s = setup();
  const a = s.editor.addNode('screen', { x: 0, y: 0, name: 'A' }).id;
  const act = s.editor.addNode('action', { x: 300, y: 0, name: 'Go' }).id;
  const link = s.editor.addLink(a, act).id;
  return { ...s, a, act, link };
}

test('a double press on a link line opens the label box at its middle; the commit is one undo step and an empty one clears it', () => {
  const { editor, controller, edits, link } = linkSetup();
  const p = { x: 160, y: 0 };
  controller.pointerDown(p, 1000);
  controller.pointerUp(p);
  assert.equal(edits.length, 0, 'one press only selects');
  controller.pointerDown(p, 1200);
  assert.equal(edits.length, 0, 'the box opens on the release');
  controller.pointerUp(p);
  assert.equal(edits.length, 1);
  assert.deepEqual([edits[0].x, edits[0].y, edits[0].initial], [160, 0, '']);
  const before = editor.entries().length;
  edits[0].commit('  opens  ');
  assert.equal(editor.state().flow.links[0].label, 'opens');
  assert.equal(editor.entries().length, before + 1);
  editor.undo();
  assert.equal(editor.state().flow.links[0].label, undefined);
  controller.pointerDown(p, 5000);
  controller.pointerUp(p);
  controller.pointerDown(p, 5100);
  controller.pointerUp(p);
  edits[1].commit('x');
  controller.startLabel(link);
  assert.equal(edits[2].initial, 'x');
  edits[2].commit('');
  assert.equal(editor.state().flow.links[0].label, undefined, 'empty clears the label');
});

test('a condition exit reads true and false until renamed, and Link settings hold a Label field', async () => {
  const { linkProperties } = await import('../web/flow-editor/link-properties.js');
  const { linkLabel } = await import('../web/flow-editor/links.js');
  const { editor, controller, edits } = setup();
  const c = editor.addNode('condition', { x: 0, y: 0, name: 'Dev' }).id;
  const s = editor.addNode('screen', { x: 400, y: 0, name: 'B' }).id;
  const l = editor.addLink(c, s, true).id;
  const link = () => editor.state().flow.links.find((x) => x.id === l);
  assert.equal(linkLabel(link()), 'true');
  const model = linkProperties(editor.state().flow, { kind: 'link', id: l });
  assert.deepEqual([model.label, model.placeholder], ['', 'true']);
  controller.startLabel(l);
  assert.equal(edits[0].initial, 'true');
  edits[0].commit('true');
  assert.equal(link().label, undefined, 'unchanged text records nothing');
  controller.setLinkStyle(l, { label: 'yes' });
  assert.equal(linkLabel(link()), 'yes');
  assert.equal(linkProperties(editor.state().flow, { kind: 'link', id: l }).label, 'yes');
});

test('the Label field in Link settings commits one style change on a change and restores on Escape', async () => {
  const real = globalThis.document;
  const make = (tag) => {
    const el = { tag, children: [], attrs: {}, listeners: {}, className: '', textContent: '', value: '' };
    el.append = (...k) => { el.children.push(...k); };
    el.setAttribute = (k, v) => { el.attrs[k] = v; };
    el.addEventListener = (t, fn) => { el.listeners[t] = fn; };
    el.blur = () => {};
    return el;
  };
  globalThis.document = { createElement: make };
  try {
    const { createLinkProperties } = await import('../web/flow-editor/link-properties.js');
    const calls = [];
    const host = make('div');
    const panel = createLinkProperties(host, { onStyle: (id, patch) => calls.push([id, patch]), onFlip() {} });
    const section = host.children[0];
    const field = section.children[1];
    assert.equal(field.children[0].textContent, 'Label', 'Label is the first field under the heading');
    const input = field.children[1];
    panel.update({ id: 'l1', label: 'old', placeholder: 'true', direction: 'one', line: 'solid', weight: 'normal', animate: true });
    assert.deepEqual([input.value, input.placeholder], ['old', 'true']);
    input.value = ' new ';
    input.listeners.change();
    assert.deepEqual(calls, [['l1', { label: 'new' }]]);
    input.value = 'typed';
    input.listeners.keydown({ key: 'Escape' });
    assert.equal(input.value, 'old');
  } finally { globalThis.document = real; }
});

test('a colour change from the panel is one Editor command and one undo step, for a node, an area and a link', () => {
  const { editor, controller } = setup();
  const a = editor.addNode('screen', { x: 0, y: 0, name: 'A' }).id;
  const act = editor.addNode('action', { x: 150, y: 0, name: 'Go' }).id;
  const link = editor.addLink(a, act).id;
  const area = editor.addArea({ x: -100, y: -100, w: 500, h: 300 }).id;
  const before = editor.entries().length;
  controller.setColour('node', a, 'fill', '#aabbcc');
  controller.setColour('area', area, 'line', '#112233');
  controller.setColour('link', link, 'line', '#ff0000');
  const flow = () => editor.state().flow;
  assert.equal(editor.entries().length, before + 3);
  assert.equal(flow().nodes.find((n) => n.id === a).fill, '#aabbcc');
  assert.equal(flow().areas.find((x) => x.id === area).line, '#112233');
  assert.equal(flow().links.find((l) => l.id === link).color, '#ff0000');
  controller.setColour('node', a, 'fill', null);
  assert.equal(flow().nodes.find((n) => n.id === a).fill, undefined);
  editor.undo();
  assert.equal(flow().nodes.find((n) => n.id === a).fill, '#aabbcc');
});

test('Cmd-D duplicates the selected nodes and areas in one step and selects the copies; nothing selected does nothing', async () => {
  const { isDuplicateKey } = await import('../web/flow-editor/keys.js');
  assert.equal(isDuplicateKey({ key: 'd' }, true), true);
  assert.equal(isDuplicateKey({ key: 'D' }, true), true);
  assert.equal(isDuplicateKey({ key: 'd' }, false), false);
  assert.equal(isDuplicateKey({ key: 'd', altKey: true }, true), false);
  const { editor, controller } = setup();
  const a = editor.addNode('screen', { x: 0, y: 0, name: 'A' }).id;
  const area = editor.addArea({ x: -100, y: -100, w: 500, h: 300 }).id;
  const entries = editor.entries().length;
  controller.duplicateSelection();
  assert.equal(editor.entries().length, entries, 'nothing selected changes nothing');
  controller.selectAll();
  controller.duplicateSelection();
  const flow = editor.state().flow;
  assert.equal(editor.entries().length, entries + 1);
  assert.equal(flow.nodes.length, 2);
  const copy = flow.nodes.find((n) => n.id !== a);
  assert.deepEqual(controller.selection, { kind: 'node', id: copy.id }, 'the copy is the selection');
  controller.selection = { kind: 'area', id: area };
  controller.duplicateSelection();
  assert.equal(editor.state().flow.areas.length, 2);
  assert.equal(controller.selection.kind, 'area');
  assert.notEqual(controller.selection.id, area);
});

test('Hide actions: the snapshot leaves out actions, conditions and their links and adds arrows; linking and selecting them are refused', () => {
  const { editor, controller } = setup();
  const a = editor.addNode('screen', { x: 0, y: 0, name: 'A' });
  const b = editor.addNode('screen', { x: 400, y: 0, name: 'B' });
  const go = editor.addNode('action', { x: 200, y: 0, name: 'Go' });
  const note = editor.addNode('note', { x: 0, y: 200, name: 'Hint' });
  editor.addLink(a.id, go.id);
  editor.addLink(go.id, b.id);
  const noteToAction = editor.addLink(note.id, go.id).id;
  const noteToScreen = editor.addLink(note.id, a.id).id;
  assert.equal(controller.snapshot().nodes.length, 4);
  controller.selection = { kind: 'node', id: go.id };
  controller.toggleSwitch('hideActions');
  assert.equal(controller.selection, null, 'a hidden selection is dropped');
  const snap = controller.snapshot();
  assert.deepEqual(snap.nodes.map((n) => n.id).sort(), [a.id, b.id, note.id].sort());
  assert.deepEqual(snap.links.map((l) => l.id).sort(), [noteToScreen, `arrow:${go.id}:${b.id}`].sort());
  const arrow = snap.links.find((l) => l.arrow);
  assert.deepEqual([arrow.from, arrow.to, arrow.label], [a.id, b.id, 'Go']);
  assert.ok(!snap.links.some((l) => l.id === noteToAction));
  // Pressing a screen's edge handle starts no link; a press where the action sat selects nothing.
  const handle = toScreen(controller.view, a.x + 80, a.y);
  const target = toScreen(controller.view, b.x, b.y);
  controller.pointerDown(handle);
  controller.pointerMove(target);
  controller.pointerUp(target);
  assert.equal(editor.state().flow.links.length, 4);
  const press = toScreen(controller.view, go.x, go.y);
  controller.pointerDown(press);
  controller.pointerUp(press);
  assert.notEqual(controller.selection?.id, go.id);
  controller.toggleSwitch('hideActions');
  assert.equal(controller.snapshot().nodes.length, 4);
});
