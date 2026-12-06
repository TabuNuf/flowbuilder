import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/web.js';
import { Editor } from '../src/domain/editor/index.js';
import { contextItems } from '../web/flow-editor/actions.js';
import { createSelection } from '../web/selection/index.js';
const { nextExit, linkLabel, isCurved, linkCurve, curvePoint, distanceToCurve, hitLink, linkEnds } = await import('../web/flow-editor/links.js');
const { handlePoint } = await import('../web/flow-editor/geometry.js');

const { CanvasController } = await import('../web/flow-editor/controller.js');

function setup() {
  const editor = new Editor();
  const selection = createSelection({ editor });
  const notes = [];
  const menus = [];
  const controller = new CanvasController({
    editor,
    selection,
    getSize: () => ({ w: 800, h: 600 }),
    ui: { changed() {}, notify: (t) => notes.push(t), edit() {}, menu: (p, items, pick) => menus.push({ items, pick }), drop() {} },
  });
  const add = (type, name, x, y) => editor.addNode(type, { name, x, y }).id;
  const flow = () => editor.state().flow;
  // Presses a node's right-edge handle and releases over another point.
  const link = (from, to) => {
    const n = flow().nodes.find((x) => x.id === from);
    const h = handlePoint(n);
    controller.pointerDown(h);
    controller.pointerMove({ x: h.x + 20, y: h.y + 20 });
    controller.pointerMove(to);
    controller.pointerUp(to);
  };
  return { editor, selection, controller, notes, menus, add, flow, link };
}

test('a condition takes true first, then false, then the domain refuses a third', () => {
  const cond = { id: 'c1', type: 'condition' };
  assert.equal(nextExit({ id: 's1', type: 'screen' }, []), undefined);
  assert.equal(nextExit(cond, []), true);
  assert.equal(nextExit(cond, [{ from: 'c1', exit: true }]), false);
  assert.equal(nextExit(cond, [{ from: 'c1', exit: false }]), true, 'a freed true exit is used again');
  assert.equal(nextExit(cond, [{ from: 'c1', exit: true }, { from: 'c1', exit: false }]), true);
  assert.equal(linkLabel({ exit: true }), 'true');
  assert.equal(linkLabel({ exit: false }), 'false');
  assert.equal(linkLabel({}), '');
});

test('links bend apart when two run between the same nodes, and a click near a link hits it', () => {
  const a = { id: 'a', type: 'screen', x: 0, y: 0 };
  const b = { id: 'b', type: 'action', x: 300, y: 0 };
  const forward = { id: 'l1', from: 'a', to: 'b' };
  const back = { id: 'l2', from: 'b', to: 'a' };
  assert.equal(isCurved(forward, [forward]), false);
  assert.equal(isCurved(forward, [forward, back]), true);
  const straight = linkCurve(a, b, false);
  assert.deepEqual(straight.p0, { x: 80, y: 0 });
  assert.deepEqual(straight.p1, { x: 260, y: 0 });
  const bent = linkCurve(a, b, true);
  const mid = curvePoint(bent, 0.5);
  assert.ok(Math.abs(mid.y) > 30 && Math.abs(mid.y) < 60, `bend ${mid.y}`);
  const other = curvePoint(linkCurve(b, a, true), 0.5);
  assert.ok(mid.y * other.y < 0, 'the two bend to opposite sides');
  assert.ok(distanceToCurve(straight, 170, 3) <= 3);
  assert.equal(hitLink([a, b], [forward], 170, 4, 1)?.id, 'l1');
  assert.equal(hitLink([a, b], [forward], 170, 40, 1), null);
  assert.equal(hitLink([a, b], [forward], 170, 20, 0.25)?.id, 'l1', 'more forgiving when zoomed out');
});

test('dragging from a handle onto another node makes the link through the editor and selects it', () => {
  const { editor, controller, add, flow, link, notes } = setup();
  const s = add('screen', 'Main menu', 100, 100);
  const a = add('action', 'Play', 400, 100);
  const before = editor.entries().length;
  link(s, { x: 400, y: 100 });
  assert.deepEqual(notes, []);
  assert.equal(flow().links.length, 1);
  assert.deepEqual([flow().links[0].from, flow().links[0].to], [s, a]);
  assert.equal(editor.entries().length, before + 1);
  assert.equal(editor.entries().at(-1), 'Link "Main menu" to "Play"');
  assert.deepEqual(controller.selection, { kind: 'link', id: flow().links[0].id });
});

test('a link the domain refuses shows its reason and records nothing', () => {
  const { editor, add, flow, link, notes } = setup();
  const s1 = add('screen', 'One', 100, 100);
  const s2 = add('screen', 'Two', 400, 100);
  const a = add('action', 'Go', 400, 300);
  const before = editor.entries().length;
  link(s1, { x: 400, y: 100 });
  assert.deepEqual(notes, ['A screen links only to its own actions']);
  link(a, { x: 400, y: 300 });
  assert.equal(notes.length, 1, 'a drop on its own node gives no notice');
  link(s1, { x: 400, y: 300 });
  link(a, { x: 400, y: 100 });
  link(s2, { x: 400, y: 300 });
  assert.equal(notes.at(-1), 'That action already leaves a screen');
  assert.equal(flow().links.length, 2);
  assert.equal(editor.entries().length, before + 2);
});

test('dropping on empty space, or releasing the handle without dragging, makes nothing', () => {
  const { editor, controller, add, flow, link, notes } = setup();
  const s = add('screen', 'One', 100, 100);
  const before = editor.entries().length;
  link(s, { x: 600, y: 500 });
  const h = handlePoint(flow().nodes[0]);
  controller.pointerDown(h);
  controller.pointerUp(h);
  assert.deepEqual(notes, []);
  assert.equal(editor.entries().length, before);
  assert.equal(flow().links.length, 0);
});

test('the draft line and the drop target show while dragging', () => {
  const { controller, add, flow } = setup();
  const s = add('screen', 'One', 100, 100);
  const a = add('action', 'Go', 400, 100);
  const h = handlePoint(flow().nodes[0]);
  controller.pointerDown(h);
  assert.equal(controller.snapshot().draft, null, 'nothing until the press moves');
  controller.pointerMove({ x: 300, y: 100 });
  controller.pointerMove({ x: 410, y: 105 });
  const draft = controller.snapshot().draft;
  assert.deepEqual(draft.from, h);
  assert.equal(draft.target, a);
  controller.pointerUp({ x: 410, y: 105 });
  assert.equal(controller.snapshot().draft, null);
  assert.ok(s);
});

test('a condition leaves by true first and false second, from a screen or an action', () => {
  const { editor, add, flow, link, notes } = setup();
  const c = add('condition', 'Dev mode', 100, 300);
  add('screen', 'Debug', 400, 200);
  add('action', 'Quit', 400, 400);
  link(c, { x: 400, y: 200 });
  link(c, { x: 400, y: 400 });
  assert.deepEqual(flow().links.map((l) => l.exit), [true, false]);
  link(c, { x: 400, y: 400 });
  assert.equal(notes.at(-1), 'The true exit is already used');
  assert.equal(flow().links.length, 2);
  assert.equal(editor.entries().at(-1), 'Link "Dev mode" to "Quit"');
});

test('swapping true and false is one entry, keeps the link selected and undoes cleanly', () => {
  const { editor, controller, add, flow, link, menus } = setup();
  const c = add('condition', 'Dev', 100, 300);
  const s = add('screen', 'Debug', 400, 200);
  const a = add('action', 'Quit', 400, 400);
  link(c, { x: 400, y: 200 });
  link(c, { x: 400, y: 400 });
  const first = flow().links[0];
  const count = editor.entries().length;
  controller.swapExits(first.id);
  assert.equal(editor.entries().length, count + 1);
  assert.equal(editor.entries().at(-1), 'Swap true and false of "Dev"');
  const exits = Object.fromEntries(flow().links.map((l) => [l.to, l.exit]));
  assert.deepEqual(exits, { [s]: false, [a]: true });
  const picked = flow().links.find((l) => l.to === s);
  assert.deepEqual(controller.selection, { kind: 'link', id: picked.id });
  editor.undo();
  assert.deepEqual(Object.fromEntries(flow().links.map((l) => [l.to, l.exit])), { [s]: true, [a]: false });

  // From the link's context menu, with only one exit used.
  const lone = setup();
  const c2 = lone.add('condition', 'Dev', 100, 300);
  lone.add('screen', 'Debug', 400, 200);
  lone.link(c2, { x: 400, y: 200 });
  const target = { kind: 'link', id: lone.flow().links[0].id };
  assert.deepEqual(contextItems(lone.flow(), target).map((i) => i.id), ['swap', 'delete']);
  lone.controller.runAction('swap', target);
  assert.equal(lone.flow().links[0].exit, false);
  assert.ok(menus.length === 0);
});

test('a link is selected by a click on its line, deleted with one history entry, and has no swap unless it leaves a condition', () => {
  const { editor, controller, add, flow, link, menus } = setup();
  const s = add('screen', 'Main', 100, 100);
  add('action', 'Play', 500, 100);
  link(s, { x: 500, y: 100 });
  controller.pointerDown({ x: 700, y: 400 });
  controller.pointerUp({ x: 700, y: 400 });
  assert.equal(controller.selection, null);
  controller.pointerDown({ x: 300, y: 102 });
  controller.pointerUp({ x: 300, y: 102 });
  assert.equal(controller.selection?.kind, 'link');
  controller.contextMenu({ x: 300, y: 102 });
  assert.deepEqual(menus.at(-1).items.map((i) => i.id), ['delete']);
  const count = editor.entries().length;
  controller.removeSelection();
  assert.equal(flow().links.length, 0);
  assert.equal(editor.entries().length, count + 1);
  assert.equal(editor.entries().at(-1), 'Unlink "Main" from "Play"');
  assert.equal(controller.selection, null);
});

test('links follow a node while it is dragged', () => {
  const { controller, add, link } = setup();
  const s = add('screen', 'Main', 100, 100);
  const a = add('action', 'Play', 500, 100);
  link(s, { x: 500, y: 100 });
  controller.pointerDown({ x: 500, y: 100 });
  controller.pointerMove({ x: 500, y: 300 });
  const snap = controller.snapshot();
  const moved = snap.nodes.find((n) => n.id === a);
  assert.equal(moved.y, 300);
  assert.equal(snap.links.length, 1, 'the link is drawn from the snapshot nodes, so it follows');
  controller.pointerUp({ x: 500, y: 300 });
  assert.ok(s);
});

test('selecting a screen sets the shared selection; an action leaves it; deleting or undoing clears it', () => {
  const { editor, selection, controller, add, flow } = setup();
  const s = add('screen', 'Main', 100, 100);
  const a = add('action', 'Play', 400, 100);
  controller.pointerDown({ x: 100, y: 100 });
  controller.pointerUp({ x: 100, y: 100 });
  assert.equal(selection.get(), s);
  controller.pointerDown({ x: 400, y: 100 });
  controller.pointerUp({ x: 400, y: 100 });
  assert.equal(selection.get(), s, 'selecting an action keeps the screen');
  assert.ok(a);
  controller.pointerDown({ x: 100, y: 100 });
  controller.pointerUp({ x: 100, y: 100 });
  controller.removeSelection();
  assert.equal(selection.get(), null);
  assert.equal(flow().bin.length, 1);

  selection.select('s-missing');
  add('screen', 'Other', 300, 300);
  assert.equal(selection.get(), null, 'a screen that does not exist is not kept selected');
  const t = add('screen', 'Third', 500, 400);
  selection.select(t);
  editor.undo();
  assert.equal(selection.get(), null, 'undo that removes the selected screen clears it');
});

test('opening the mode highlights the shared screen', () => {
  const { editor, selection, add } = setup();
  const s = add('screen', 'Main', 100, 100);
  selection.select(s);
  const fresh = new CanvasController({ editor, selection, getSize: () => ({ w: 800, h: 600 }), ui: { changed() {}, notify() {}, edit() {}, menu() {} } });
  assert.deepEqual(fresh.selection, { kind: 'node', id: s });
});

test('a handle under another node does not steal the press', () => {
  const { controller, add, flow, editor } = setup();
  add('screen', 'Back', 100, 100); // its handle sits at (180, 100)
  add('action', 'Over', 175, 100); // drawn on top, covering the handle
  const before = editor.entries().length;
  controller.pointerDown({ x: 180, y: 100 });
  controller.pointerMove({ x: 220, y: 100 }, { free: true });
  controller.pointerUp({ x: 220, y: 100 });
  assert.equal(flow().links.length, 0);
  assert.equal(flow().nodes[1].x, 215, 'the top node was dragged instead');
  assert.equal(editor.entries().length, before + 1);
});

test('a bend is added, moved and removed as one undo step each', () => {
  const { editor, controller, add, flow } = setup();
  const s = add('screen', 'One', 100, 100);
  const a = add('action', 'Go', 400, 100);
  editor.addLink(s, a);
  const id = flow().links[0].id;
  const before = editor.entries().length;
  // Drag the line's middle down: a click alone only selects, the drag adds a point.
  controller.pointerDown({ x: 250, y: 100 }, 1000);
  controller.pointerUp({ x: 250, y: 100 });
  assert.equal(editor.entries().length, before);
  controller.pointerDown({ x: 250, y: 100 }, 5000);
  controller.pointerMove({ x: 250, y: 200 });
  controller.pointerUp({ x: 250, y: 200 });
  assert.deepEqual(flow().links[0].points, [{ x: 250, y: 200 }]);
  assert.equal(editor.entries().length, before + 1);
  assert.deepEqual(controller.selection, { kind: 'link', id });
  // Move it.
  controller.pointerDown({ x: 250, y: 200 }, 9000);
  controller.pointerMove({ x: 300, y: 260 });
  controller.pointerUp({ x: 300, y: 260 });
  assert.deepEqual(flow().links[0].points, [{ x: 300, y: 260 }]);
  assert.equal(editor.entries().length, before + 2);
  editor.undo();
  assert.deepEqual(flow().links[0].points, [{ x: 250, y: 200 }]);
  editor.redo();
  // A double press on it removes it.
  controller.pointerDown({ x: 300, y: 260 }, 20000);
  controller.pointerUp({ x: 300, y: 260 });
  controller.pointerDown({ x: 300, y: 260 }, 20200);
  controller.pointerUp({ x: 300, y: 260 });
  assert.equal(flow().links[0].points, undefined);
  assert.equal(editor.entries().length, before + 3);
});

test('a bent link is hit along every segment and moves with a selection that holds both its nodes', () => {
  const { editor, controller, add, flow } = setup();
  const s = add('screen', 'One', 100, 100);
  const a = add('action', 'Go', 400, 100);
  const l = editor.addLink(s, a).id;
  editor.setLinkPoints(l, [{ x: 250, y: 300 }]);
  assert.equal(hitLink(flow().nodes, flow().links, 175, 200, 1)?.id, l, 'the first segment');
  assert.equal(hitLink(flow().nodes, flow().links, 330, 200, 1)?.id, l, 'the second segment');
  assert.equal(hitLink(flow().nodes, flow().links, 250, 100, 1), null, 'the straight line is gone');
  controller.selectAll();
  const before = editor.entries().length;
  controller.pointerDown({ x: 100, y: 100 }, 1000);
  controller.pointerMove({ x: 140, y: 120 });
  controller.pointerUp({ x: 140, y: 120 });
  assert.equal(editor.entries().length, before + 1);
  const moved = flow().nodes[0].x - 100;
  assert.deepEqual(flow().links[0].points, [{ x: 250 + moved, y: 300 + flow().nodes[0].y - 100 }]);
});

test('dragging a selected link end moves it to an allowed node; a refusal keeps the link and says why; empty canvas changes nothing', () => {
  const { editor, controller, add, flow, notes } = setup();
  const s = add('screen', 'One', 100, 100);
  const a = add('action', 'Go', 400, 100);
  const b = add('action', 'Other', 400, 300);
  const s2 = add('screen', 'Two', 100, 400);
  const id = editor.addLink(s, a).id;
  editor.setLinkPoints(id, [{ x: 250, y: 200 }]);
  controller.pointerDown({ x: 250, y: 200 }, 1000); // selects the link by its bend
  controller.pointerUp({ x: 250, y: 200 });
  controller.pointerDown({ x: 150, y: 150 }, 3000);
  controller.pointerUp({ x: 150, y: 150 });
  const drag = (from, to) => { controller.pointerDown(from, 9000); controller.pointerMove({ x: to.x + 5, y: to.y }); controller.pointerMove(to); controller.pointerUp(to); };
  const end = () => {
    const l = flow().links[0];
    const nodes = flow().nodes;
    return linkEnds(nodes.find((n) => n.id === l.from), nodes.find((n) => n.id === l.to), l, flow().links).end;
  };
  controller.selection = { kind: 'link', id };
  const before = editor.entries().length;
  drag(end(), { x: 800, y: 500 });
  assert.equal(flow().links[0].to, a, 'empty canvas changes nothing');
  assert.equal(editor.entries().length, before);
  drag(end(), { x: 400, y: 300 });
  assert.equal(flow().links[0].to, b);
  assert.deepEqual(flow().links[0].points, [{ x: 250, y: 200 }], 'the bend stays');
  assert.equal(editor.entries().length, before + 1);
  controller.selection = { kind: 'link', id };
  drag(end(), { x: 100, y: 400 });
  assert.equal(flow().links[0].to, b, 'a screen cannot be the target of a screen');
  assert.deepEqual(notes, ['A screen links only to its own actions']);
  assert.equal(editor.entries().length, before + 1);
  editor.undo();
  assert.equal(flow().links[0].to, a);
  assert.ok(s2);
});

test('a note links to and from every node type, with no exit, and the link rules never count it', async () => {
  const { FlowGraph } = await import('../src/domain/flow/index.js');
  const g = new FlowGraph();
  const screen = g.addNode('screen').id, action = g.addNode('action').id, cond = g.addNode('condition').id;
  const note = g.addNode('note').id, other = g.addNode('note').id;
  for (const id of [screen, action, cond, other]) {
    const into = g.addLink(id, note, true);
    assert.equal(into.ok, true, `to a note from ${id}`);
    assert.deepEqual(g.link(into.id), { id: into.id, from: id, to: note, note: true });
    assert.equal(g.addLink(note, id).ok, true, `from a note to ${id}`);
  }
  assert.equal(g.addLink(note, note).ok, false, 'never to itself');
  // The rules still see free slots: a screen's action, an action's one place, a condition's two exits.
  const target = g.addNode('screen').id;
  assert.equal(g.addLink(screen, action).ok, true);
  assert.equal(g.addLink(action, target).ok, true);
  assert.equal(g.addLink(cond, target, true).ok, true);
  assert.equal(g.addLink(cond, action, false).ok, true);
  assert.equal(g.actionScreenId(action), screen);
  // A note link is always one way, and stays a note link when flipped.
  const link = g.outgoing(note)[0].id;
  assert.equal(g.setLinkStyle(link, { both: true }).ok, false);
  assert.equal(g.setLinkStyle(link, { line: 'dashed' }).ok, true);
  assert.equal(g.flipLink(link).ok, true);
  assert.equal(g.link(link).note, true);
});

test('notes are never offered as a new target, and a screen set ignores them', async () => {
  const { FlowGraph, allowedTargets } = await import('../src/domain/flow/index.js');
  const { ScreenSet } = await import('../src/domain/screens/index.js');
  const g = new FlowGraph();
  const screen = g.addNode('screen').id;
  const note = g.addNode('note').id;
  g.addLink(note, screen);
  assert.deepEqual(allowedTargets(g, screen), ['action']);
  assert.deepEqual(allowedTargets(g, note), ['screen', 'action', 'condition']);
  const screens = new ScreenSet();
  screens.sync(g);
  assert.deepEqual(screens.ids(), [screen]);
});

test('link label, animate and colour are set, cleared, refused when bad and round-tripped', async () => {
  const { FlowGraph, linkText } = await import('../src/domain/flow/index.js');
  const g = new FlowGraph();
  const s = g.addNode('screen').id, a = g.addNode('action').id, c = g.addNode('condition').id;
  const id = g.addLink(s, a).id;
  assert.equal(g.setLinkStyle(id, { label: '  Opens it ', animate: false, color: '#AABBCC' }).ok, true);
  assert.deepEqual(g.link(id), { id, from: s, to: a, label: 'Opens it', animate: false, color: '#aabbcc' });
  assert.equal(linkText(g.link(id)), 'Opens it');
  const back = FlowGraph.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
  assert.deepEqual(back.link(id), g.link(id));
  for (const bad of [{ label: 5 }, { animate: 'yes' }, { color: 'red' }, { color: '#abc' }, { color: '#gg0000' }]) {
    assert.equal(g.setLinkStyle(id, { line: 'dotted', ...bad }).ok, false, JSON.stringify(bad));
  }
  assert.equal(g.link(id).line, undefined, 'a refused patch changes nothing');
  assert.equal(g.setLinkStyle(id, { label: '  ', animate: true, color: null }).ok, true);
  assert.deepEqual(g.link(id), { id, from: s, to: a });
  assert.equal(g.setLinkStyle(id, { label: 'x' }).ok, true);
  assert.equal(g.setLinkStyle(id, { label: null }).ok, true);
  assert.equal(g.link(id).label, undefined);
  // A condition exit reads true or false until it has its own label.
  const t = g.addLink(c, a, true).id;
  assert.equal(linkText(g.link(t)), 'true');
  g.setLinkStyle(t, { label: 'Dev on' });
  assert.equal(linkText(g.link(t)), 'Dev on');
  assert.equal(linkText(g.link(id)), '');
});

test('link anchors are 0 to 7 at either end; reconnecting an end clears its anchor, flipping swaps them', async () => {
  const { FlowGraph } = await import('../src/domain/flow/index.js');
  const g = new FlowGraph();
  const c = g.addNode('condition').id, a = g.addNode('action').id, b = g.addNode('action').id;
  const id = g.addLink(c, a, true).id;
  assert.equal(g.setLinkAnchor(id, 'from', 0).ok, true);
  assert.equal(g.setLinkAnchor(id, 'to', 7).ok, true);
  assert.deepEqual([g.link(id).fromAnchor, g.link(id).toAnchor], [0, 7]);
  for (const [end, anchor] of [['to', 8], ['to', -1], ['to', 1.5], ['to', '2'], ['middle', 1]]) {
    assert.equal(g.setLinkAnchor(id, end, anchor).ok, false, `${end} ${anchor}`);
  }
  assert.equal(g.setLinkAnchor('nope', 'to', 1).ok, false);
  const back = FlowGraph.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
  assert.deepEqual(back.link(id), g.link(id));
  assert.equal(g.reconnectLink(id, 'to', b).ok, true);
  assert.deepEqual([g.link(id).fromAnchor, g.link(id).toAnchor], [0, undefined]);
  assert.equal(g.setLinkAnchor(id, 'from', null).ok, true);
  assert.equal('fromAnchor' in g.link(id), false);
  const s = g.addNode('screen').id, x = g.addNode('action').id;
  const flip = g.addLink(x, s).id;
  g.setLinkAnchor(flip, 'from', 2);
  assert.equal(g.flipLink(flip).ok, true);
  assert.deepEqual([g.link(flip).from, g.link(flip).fromAnchor, g.link(flip).toAnchor], [s, undefined, 2], 'the anchor stays on its node');
});

test('anchorPoints gives eight points from the top-left clockwise for each node type', async () => {
  const { anchorPoints, nearestAnchor } = await import('../web/flow-editor/geometry.js');
  const near = (p, x, y) => assert.ok(Math.hypot(p.x - x, p.y - y) < 1e-9, `${p.x},${p.y} is not ${x},${y}`);
  const screen = anchorPoints({ type: 'screen', x: 0, y: 0 }); // 160 x 64
  assert.equal(screen.length, 8);
  [[-80, -32], [0, -32], [80, -32], [80, 0], [80, 32], [0, 32], [-80, 32], [-80, 0]].forEach(([x, y], i) => near(screen[i], x, y));
  const note = anchorPoints({ type: 'note', x: 10, y: 10, w: 100, h: 60 });
  near(note[0], -40, -20);
  near(note[4], 60, 40);
  const r = 40 / Math.SQRT2;
  const action = anchorPoints({ type: 'action', x: 0, y: 0 });
  [[-r, -r], [0, -40], [r, -r], [40, 0], [r, r], [0, 40], [-r, r], [-40, 0]].forEach(([x, y], i) => near(action[i], x, y));
  const cond = anchorPoints({ type: 'condition', x: 0, y: 0 }); // 170 x 110
  [[-42.5, -27.5], [0, -55], [42.5, -27.5], [85, 0], [42.5, 27.5], [0, 55], [-42.5, 27.5], [-85, 0]].forEach(([x, y], i) => near(cond[i], x, y));
  assert.equal(nearestAnchor({ type: 'screen', x: 0, y: 0 }, 84, 0, 1), 3);
  assert.equal(nearestAnchor({ type: 'screen', x: 0, y: 0 }, 100, 0, 1), null, 'more than 16 px away');
  assert.equal(nearestAnchor({ type: 'screen', x: 0, y: 0 }, 100, 0, 0.5), 3, '16 screen px is 32 world px at half zoom');
});

test('an anchored end is drawn at its anchor, a free one on the outline', () => {
  const from = { id: 'a', type: 'screen', x: 0, y: 0 };
  const to = { id: 'b', type: 'action', x: 300, y: 100 };
  const free = linkEnds(from, to, { from: 'a', to: 'b' }, []);
  const set = linkEnds(from, to, { from: 'a', to: 'b', fromAnchor: 6, toAnchor: 1 }, []);
  assert.deepEqual(set.start, { x: -80, y: 32 });
  assert.deepEqual(set.end, { x: 300, y: 60 });
  assert.notDeepEqual(free.start, set.start);
});

test('an end released within 16 screen px of an anchor attaches in one undo step, follows a moved or resized node, and a far release stays free', () => {
  const { editor, controller } = setup2();
  const a = editor.addNode('screen', { x: 0, y: 0, name: 'A' }).id;
  const act = editor.addNode('action', { x: 400, y: 0, name: 'Go' }).id;
  const flow = () => editor.state().flow;
  const drag = (to) => {
    const h = handlePoint(flow().nodes[0]);
    controller.pointerDown(h);
    controller.pointerMove({ x: h.x + 50, y: h.y });
    controller.pointerMove(to);
    controller.pointerUp(to);
  };
  const before = editor.entries().length;
  drag({ x: 365, y: 5 }); // the action's left tip (360, 0) is 5 px away
  assert.equal(editor.entries().length, before + 1, 'the link and its anchor are one step');
  assert.equal(flow().links[0].toAnchor, 7);
  assert.equal(flow().links[0].fromAnchor, undefined);
  editor.moveNodes([{ id: act, x: 500, y: 100 }], [], []);
  const [n0, n1] = flow().nodes;
  assert.deepEqual(linkEnds(n0, n1, flow().links[0], flow().links).end, { x: 460, y: 100 });
  editor.resizeNode(act, 80, 80, 520, 100);
  assert.deepEqual(linkEnds(flow().nodes[0], flow().nodes[1], flow().links[0], flow().links).end, { x: 480, y: 100 });
  editor.undo();
  editor.undo();
  editor.undo();
  assert.equal(flow().links.length, 0, 'one undo removes the link with its anchor');
  drag({ x: 420, y: 0 }); // inside the action but 20 px from the nearest anchor
  assert.equal(flow().links[0].toAnchor, undefined);
  assert.equal(flow().links.length, 1);
});

test('dragging an end handle onto an anchor of another node reconnects and anchors in one step; on the same node it only moves the anchor', () => {
  const { editor, controller } = setup2();
  const a = editor.addNode('screen', { x: 0, y: 0, name: 'A' }).id;
  const act = editor.addNode('action', { x: 400, y: 0, name: 'Go' }).id;
  const act2 = editor.addNode('action', { x: 400, y: 300, name: 'Other' }).id;
  const l = editor.addLink(a, act).id;
  const flow = () => editor.state().flow;
  controller.pointerDown({ x: 400, y: 150 }); // select the link by its line
  controller.pointerDown({ x: 200, y: 0 });
  controller.pointerUp({ x: 200, y: 0 });
  const end = linkEnds(flow().nodes[0], flow().nodes[1], flow().links[0], flow().links).end;
  const before = editor.entries().length;
  controller.pointerDown(end);
  controller.pointerMove({ x: end.x + 30, y: 150 });
  controller.pointerMove({ x: 400, y: 262 }); // the second action's top anchor (400, 260)
  controller.pointerUp({ x: 400, y: 262 });
  assert.equal(editor.entries().length, before + 1);
  assert.deepEqual([flow().links[0].to, flow().links[0].toAnchor], [act2, 1]);
  const e2 = linkEnds(flow().nodes[0], flow().nodes[2], flow().links[0], flow().links).end;
  controller.pointerDown(e2);
  controller.pointerMove({ x: e2.x + 20, y: e2.y + 20 });
  controller.pointerMove({ x: 437, y: 300 }); // near the right tip (440, 300)
  controller.pointerUp({ x: 437, y: 300 });
  assert.deepEqual([flow().links[0].to, flow().links[0].toAnchor], [act2, 3]);
  assert.equal(flow().links[0].id, l);
});

test('while an end is dragged the node under the pointer shows its anchors and the near one is active', () => {
  const { editor, controller } = setup2();
  editor.addNode('screen', { x: 0, y: 0, name: 'A' });
  editor.addNode('action', { x: 400, y: 0, name: 'Go' });
  const h = handlePoint(editor.state().flow.nodes[0]);
  controller.pointerDown(h);
  controller.pointerMove({ x: h.x + 50, y: h.y });
  assert.equal(controller.snapshot().anchors, null);
  controller.pointerMove({ x: 365, y: 5 });
  const { anchors, draft } = controller.snapshot();
  assert.equal(anchors.points.length, 8);
  assert.equal(anchors.active, 7);
  assert.deepEqual(draft.to, { x: 360, y: 0 }, 'the line ends on the anchor');
  controller.pointerUp({ x: 365, y: 5 });
  assert.equal(controller.snapshot().anchors, null);
});

function setup2() {
  const editor = new Editor();
  const controller = new CanvasController({
    editor,
    selection: createSelection({ editor }),
    getSize: () => ({ w: 800, h: 600 }),
    ui: { changed() {}, notify() {}, edit() {}, menu() {}, drop() {} },
  });
  return { editor, controller };
}
