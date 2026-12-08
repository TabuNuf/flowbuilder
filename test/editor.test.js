import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Editor } from '../src/domain/editor/index.js';
import { COMMANDS } from '../src/domain/editor/commands.js';
import { flatten } from '../src/domain/screens/index.js';

const elementsOf = (ed, screenId) => flatten(ed.state().screens[screenId].root);

// A small flow: Main menu --Play now--> Game, plus a loose condition and a loose element.
function build() {
  const ed = new Editor();
  const main = ed.addNode('screen', { name: 'Main menu' }).id;
  const game = ed.addNode('screen', { name: 'Game' }).id;
  const play = ed.addNode('action', { name: 'Play now' }).id;
  ed.addLink(main, play);
  ed.addLink(play, game);
  const cond = ed.addNode('condition', { name: 'Dev?', condition: 'Developer mode' }).id;
  const label = ed.addElement(main, 'label', { label: 'Hello' }).id;
  const button = elementsOf(ed, main).find((e) => e.actionId === play).id;
  // Offsets only live on absolute elements, so the two that the tests move are absolute.
  ed.setElementStyle(main, label, { position: 'absolute' });
  ed.setElementStyle(main, button, { position: 'absolute' });
  return { ed, main, game, play, cond, label, button };
}

// Each command with arguments that succeed on the state build() returns.
const CASES = {
  addNode: (c) => ['screen', { name: 'Extra' }],
  renameNode: (c) => [c.main, 'Home'],
  moveNode: (c) => [c.main, 300, 400],
  moveNodes: (c) => [[{ id: c.main, x: 5, y: 6 }, { id: c.game, x: 7, y: 8 }], [{ id: c.ed.addArea({}).id, dx: 10, dy: 10 }]],
  removeNodes: (c) => [[c.game, c.cond]],
  resizeNode: (c) => [c.main, 300, 100],
  duplicateNodes: (c) => [[c.main, c.play], [c.ed.addArea({}).id]],
  addLinkedNode: (c) => [c.game, 'action', 40, 40],
  setLinkStyle: (c) => [c.ed.state().flow.links[0].id, { line: 'dashed' }],
  setLinkAnchor: (c) => [c.ed.state().flow.links[0].id, 'to', 3],
  setNodeColors: (c) => [c.main, { fill: '#FFEEDD', line: '#112233' }],
  setAreaColors: (c) => [c.ed.addArea({}).id, { fill: '#ffeedd' }],
  reconnectLink: (c) => { const a = c.ed.addNode('action').id; const b = c.ed.addNode('action').id; return [c.ed.addLink(c.cond, a, true).id, 'to', b]; },
  setLinkPoints: (c) => { const a = c.ed.addNode('action').id; return [c.ed.addLink(c.cond, a, true).id, [{ x: 10, y: 20 }]]; },
  flipLink: (c) => { const a = c.ed.addNode('action').id; return [c.ed.addLink(c.cond, a, true).id]; },
  addArea: (c) => [{ x: 0, y: 0, w: 300, h: 200 }],
  renameArea: (c) => [c.ed.addArea({}).id, 'Menus'],
  resizeArea: (c) => [c.ed.addArea({}).id, 400, 300],
  removeArea: (c) => [c.ed.addArea({}).id],
  moveArea: (c) => [c.ed.addArea({}).id, 50, 60],
  addLink: (c) => [c.cond, c.game, true],
  removeLink: (c) => [c.ed.state().flow.links[0].id],
  removeNode: (c) => [c.game],
  restoreFromBin: (c) => { c.ed.removeNode(c.game); return [c.ed.state().flow.bin[0].id]; },
  renameConditionNode: (c) => [c.cond, 'Cheats'],
  swapExits: (c) => { c.ed.addLink(c.cond, c.game, true); c.ed.addLink(c.cond, c.main, false); return [c.ed.state().flow.links.find((l) => l.from === c.cond).id]; },
  clickAction: (c) => [c.play, { 'Developer mode': true }],
  setStartScreen: (c) => [c.game],
  setNodeCondition: (c) => [c.cond, 'Cheats'],
  setActionSets: (c) => [c.play, ['Seen intro']],
  setCondition: (c) => ['Developer mode', true],
  removeCondition: (c) => { c.ed.setNodeCondition(c.cond, 'Cheats'); return ['Developer mode']; },
  setCanvasSize: (c) => [c.main, 1280, 720],
  addElement: (c) => [c.main, 'panel'],
  insertPattern: (c) => [c.main, 'popup'],
  pasteElements: (c) => [c.main, [{ type: 'panel', label: 'P', style: {}, children: [] }], { parentId: 'root', index: 0 }],
  duplicateElements: (c) => [c.main, [c.label]],
  placeElement: (c) => [c.main, c.label, 'root', 0],
  setElementUnit: (c) => [c.main, c.label, '%', { box: { w: 100, h: 40 }, parent: { w: 400, h: 200 } }],
  setElementsUnit: (c) => [c.main, [{ id: c.label, measure: { box: { w: 100, h: 40 }, parent: { w: 400, h: 200 } } }], '%'],
  resizeSplit: (c) => [c.main, [{ id: c.label, style: { width: '40%' } }]],
  setElementStyle: (c) => [c.main, c.label, { flexGrow: 1, marginTop: 8 }],
  setElementsStyle: (c) => [c.main, [c.label, c.button], { flexGrow: 2 }],
  arrowElements: (c) => [c.main, [{ id: c.label, x: 3, y: 4 }, { id: c.ed.addElement(c.main, 'panel').id, parentId: 'root', index: 0 }]],
  resizeElement: (c) => [c.main, c.label, 99, 33],
  moveElements: (c) => [c.main, [{ id: c.label, x: 9, y: 9 }, { id: c.button, x: 99, y: 99 }]],
  nudgeElements: (c) => [c.main, [{ id: c.label, x: 11, y: 11 }, { id: c.button, x: 101, y: 101 }]],
  setElementRect: (c) => [c.main, c.label, { x: 12, y: 14, w: 99, h: 33 }],
  removeElements: (c) => [c.main, [c.label, c.ed.addElement(c.main, 'panel').id]],
  setElementLabel: (c) => [c.main, c.label, 'Bye'],
  setElementItems: (c) => { c.ed.addElement(c.main, 'list'); return [c.main, elementsOf(c.ed, c.main).at(-1).id, ['x']]; },
  setElementType: (c) => [c.main, c.button, 'positive'],
  removeElement: (c) => [c.main, c.label],
  linkElement: (c) => [c.main, c.ed.addElement(c.main, 'button', { label: 'Plain' }).id, c.game],
  setStandard: (c) => ['button', { style: { width: 321 } }],
  clearStandard: (c) => { c.ed.setStandard('button', { style: { width: 321 } }); return ['button']; },
  resetToStandard: (c) => { c.ed.setElementStyle(c.main, c.label, { width: 77 }); return [c.main, [c.label]]; },
};

test('every command has a test case', () => {
  assert.deepEqual(Object.keys(CASES).sort(), Object.keys(COMMANDS).sort());
});

for (const name of Object.keys(COMMANDS)) {
  test(`${name} changes state, can be undone and redone, and shows up in the history`, () => {
    const c = build();
    const args = CASES[name](c);
    const before = JSON.stringify(c.ed.state());
    const entriesBefore = c.ed.entries().length;
    const result = c.ed[name](...args);
    assert.equal(result.ok, true, JSON.stringify(result));
    const after = JSON.stringify(c.ed.state());
    assert.notEqual(after, before);
    assert.equal(c.ed.entries().length, entriesBefore + 1);
    assert.ok(c.ed.entries().at(-1).length > 3);
    assert.equal(c.ed.undo(), true);
    assert.equal(JSON.stringify(c.ed.state()), before);
    assert.equal(c.ed.redo(), true);
    assert.equal(JSON.stringify(c.ed.state()), after);
  });
}

test('history lists labels in the design words, oldest first, starting with the baseline', () => {
  const { ed } = build();
  const labels = ed.entries();
  assert.equal(labels[0], 'New flow');
  assert.deepEqual(labels.slice(1, 4), ['Add screen "Main menu"', 'Add screen "Game"', 'Add action "Play now"']);
  assert.ok(labels.includes('Link "Main menu" to "Play now"'));
  ed.renameNode(ed.state().flow.nodes[0].id, 'Home');
  assert.equal(ed.entries().at(-1), 'Rename "Main menu" to "Home"');
  assert.equal(ed.index, ed.entries().length - 1);
});

test('jumpTo restores an earlier state and a new change drops the redo tail', () => {
  const { ed, main } = build();
  const labels = ed.entries();
  const at = labels.indexOf('Add action "Play now"');
  assert.equal(ed.jumpTo(at), true);
  assert.equal(ed.state().flow.nodes.length, 3);
  assert.equal(ed.state().flow.links.length, 0);
  assert.equal(ed.canRedo, true);
  assert.equal(ed.jumpTo(labels.length - 1), true);
  assert.equal(ed.state().flow.nodes.length, 4);
  ed.jumpTo(at);
  ed.moveNode(main, 1, 2);
  assert.equal(ed.canRedo, false);
  assert.equal(ed.entries().length, at + 2);
  assert.equal(ed.jumpTo(999), false);
  assert.equal(ed.jumpTo(-1), false);
  assert.equal(ed.jumpTo(1.5), false);
});

test('undo at the start and redo at the end do nothing', () => {
  const ed = new Editor();
  assert.equal(ed.undo(), false);
  assert.equal(ed.redo(), false);
  assert.equal(ed.canUndo, false);
});

test('the screens follow the flow through every undo and redo', () => {
  const { ed, main, play } = build();
  assert.equal(elementsOf(ed, main).filter((e) => e.actionId === play).length, 1);
  ed.renameNode(play, 'Start');
  assert.equal(elementsOf(ed, main).find((e) => e.actionId === play).label, 'Start');
  ed.undo();
  assert.equal(elementsOf(ed, main).find((e) => e.actionId === play).label, 'Play now');
  ed.removeNode(play);
  assert.equal(elementsOf(ed, main).some((e) => e.actionId === play), false);
  ed.undo();
  assert.equal(elementsOf(ed, main).some((e) => e.actionId === play), true);
});

test('deleting a screen and restoring it brings back its layout, and both undo', () => {
  const { ed, main, label } = build();
  ed.setElementStyle(main, label, { position: 'absolute', left: 700, top: 500 });
  ed.removeNode(main);
  assert.equal(ed.state().screens[main], undefined);
  const binId = ed.state().flow.bin[0].id;
  assert.equal(ed.restoreFromBin(binId).ok, true);
  const hello = elementsOf(ed, main).find((e) => e.id === label);
  assert.deepEqual([hello.style.left, hello.style.top], [700, 500]);
  ed.undo();
  assert.equal(ed.state().screens[main], undefined);
  assert.equal(ed.state().flow.bin.length, 1);
});

test('a refused change is returned, not recorded, and leaves the state alone', () => {
  const { ed, main } = build();
  const before = JSON.stringify(ed.state());
  const entries = ed.entries().length;
  assert.equal(ed.addLink(main, main).ok, false);
  assert.equal(ed.entries().length, entries);
  assert.equal(JSON.stringify(ed.state()), before);
});

test('a change that alters nothing is not recorded', () => {
  const { ed, main } = build();
  const n = ed.entries().length;
  const node = ed.state().flow.nodes.find((x) => x.id === main);
  assert.equal(ed.moveNode(main, node.x, node.y).ok, true);
  assert.equal(ed.entries().length, n);
});

test('run is not on the Editor surface', () => {
  assert.equal(typeof new Editor().run, 'undefined');
});

test('the compound commands record one entry under the history panel words', () => {
  const { ed, main, label, button, cond, game, play } = build();
  const last = () => ed.entries().at(-1);
  ed.moveElements(main, [{ id: label, x: 9, y: 9 }, { id: button, x: 99, y: 99 }]);
  assert.equal(last(), 'Move group');
  ed.nudgeElements(main, [{ id: label, x: 10, y: 10 }, { id: button, x: 100, y: 100 }]);
  assert.equal(last(), 'Nudge group');
  ed.setElementRect(main, label, { x: 20, y: 20, w: 50, h: 40 });
  assert.equal(last(), 'Resize "Hello"');
  const el = elementsOf(ed, main).find((e) => e.id === label);
  assert.deepEqual(el.style, { position: 'absolute', left: 20, top: 20, width: 50, height: 40 });
  const panel = ed.addElement(main, 'panel').id;
  ed.removeElements(main, [label, panel]);
  assert.equal(last(), 'Delete group');
  assert.equal(elementsOf(ed, main).some((e) => e.id === label || e.id === panel), false);
  ed.clickAction(play, { 'Developer mode': true });
  assert.equal(last(), 'Click "Play now"');
  assert.equal(ed.state().flow.conditions['Developer mode'], true);
  ed.insertPattern(main, 'popup');
  assert.match(last(), /^Add pattern /);
  ed.addLink(cond, game, true);
  ed.renameConditionNode(cond, 'Cheats');
  assert.equal(last(), 'Rename "Dev?" to "Cheats"');
  assert.equal(ed.state().flow.nodes.find((n) => n.id === cond).condition, 'Cheats');
});

test('swapExits flips both exits in one entry and names the link it made from the one given', () => {
  const { ed, main, game, cond } = build();
  const t = ed.addLink(cond, game, true).id;
  ed.addLink(cond, main, false);
  const res = ed.swapExits(t);
  assert.equal(res.ok, true);
  assert.equal(ed.entries().at(-1), 'Swap true and false of "Dev?"');
  const link = ed.state().flow.links.find((l) => l.id === res.picked);
  assert.equal(link.to, game);
  assert.equal(link.exit, false);
  assert.equal(ed.swapExits(ed.state().flow.links[0].id).ok, false, 'a link from a screen has no exits to swap');
});

test('a refused compound command changes nothing and is not recorded', () => {
  const { ed, main, label } = build();
  const before = JSON.stringify(ed.state());
  const n = ed.entries().length;
  const res = ed.moveElements(main, [{ id: label, x: 50, y: 50 }, { id: 'nope', x: 1, y: 1 }]);
  assert.equal(res.ok, false);
  assert.equal(JSON.stringify(ed.state()), before);
  assert.equal(ed.entries().length, n);
});

test('the history is capped at 200 entries', () => {
  const ed = new Editor();
  const id = ed.addNode('screen').id;
  for (let i = 1; i <= 250; i++) ed.moveNode(id, i, i);
  assert.equal(ed.entries().length, 200);
  assert.equal(ed.index, 199);
  for (let i = 0; i < 300; i++) ed.undo();
  assert.equal(ed.index, 0);
  assert.equal(ed.state().flow.nodes[0].x, 51, 'the oldest kept state is the 51st move');
});

test('changed events carry the new state; unsubscribing stops them', () => {
  const ed = new Editor();
  const seen = [];
  const off = ed.onChanged((e) => seen.push([e.kind, e.label, e.state.flow.nodes.length]));
  const id = ed.addNode('screen', { name: 'A' }).id;
  ed.undo();
  ed.redo();
  ed.jumpTo(0);
  ed.addNode('screen');
  ed.moveNode(id, 1, 1);
  assert.deepEqual(seen.slice(0, 4), [['change', 'Add screen "A"', 1], ['undo', 'New flow', 0], ['redo', 'Add screen "A"', 1], ['undo', 'New flow', 0]]);
  off();
  ed.addNode('screen');
  const count = seen.length;
  ed.addNode('screen');
  assert.equal(seen.length, count);
});

test('toJSON and load round trip the flow and screens, and the file holds no history', () => {
  const { ed, main, game } = build();
  ed.setCondition('Developer mode', true);
  ed.setStartScreen(game);
  ed.removeNode(game);
  const json = ed.toJSON();
  assert.equal(json.version, 1);
  assert.deepEqual(Object.keys(json).sort(), ['flow', 'screens', 'version']);
  const text = JSON.stringify(json);
  assert.ok(!/entries|history/i.test(text));

  const other = new Editor();
  const events = [];
  other.onChanged((e) => events.push(e.kind));
  other.load(JSON.parse(text));
  assert.deepEqual(other.toJSON(), json);
  assert.deepEqual(events, ['load']);
  assert.deepEqual(other.entries(), ['Opened']);
  assert.equal(other.canUndo, false);
  other.moveNode(main, 1, 1);
  assert.equal(other.undo(), true);
  assert.deepEqual(other.toJSON(), json);
});

test('load refuses a bad file and keeps the current state', () => {
  const { ed } = build();
  const before = JSON.stringify(ed.toJSON());
  assert.throws(() => ed.load(null));
  assert.throws(() => ed.load({ flow: { version: 9 } }));
  assert.throws(() => ed.load({ flow: { version: 1, nodes: [], links: [] }, screens: { nope: 1 } }));
  assert.equal(JSON.stringify(ed.toJSON()), before);
});

test('load adds screens a file lacks, and reset starts empty', () => {
  const { ed } = build();
  const json = ed.toJSON();
  delete json.screens;
  const other = new Editor();
  other.load(json);
  assert.equal(Object.keys(other.state().screens).length, 2);
  other.reset();
  assert.deepEqual(other.state().flow.nodes, []);
  assert.deepEqual(other.entries(), ['New flow']);
});

test('state() is plain data: changing it changes nothing', () => {
  const { ed, main } = build();
  const s = ed.state();
  s.flow.nodes.length = 0;
  s.screens[main].root.children.length = 0;
  assert.equal(ed.state().flow.nodes.length, 4);
  assert.ok(ed.state().screens[main].root.children.length > 0);
});

test('state() lists the conditions with their values', () => {
  const { ed } = build();
  ed.setCondition('Developer mode', true);
  assert.deepEqual(ed.state().conditions, [{ name: 'Developer mode', value: true }]);
});

const entryAfter = (ed, fn) => { const n = ed.entries().length; const res = fn(); return { res, added: ed.entries().length - n }; };

test('placeElement, setElementStyle and resizeElement are named steps that undo and redo, for an element anywhere in the tree', () => {
  const { ed, main, label } = build();
  const panel = ed.addElement(main, 'panel').id;
  const inner = ed.addElement(main, 'heading', { parentId: panel, label: 'Deep' }).id;
  const treeOf = () => JSON.stringify(ed.state().screens[main].root);
  const steps = [
    [() => ed.placeElement(main, label, panel, 0), 'Move "Hello"'],
    [() => ed.setElementStyle(main, inner, { flexGrow: 1, marginTop: 8 }), 'Change layout of "Deep"'],
    [() => ed.resizeElement(main, inner, 120, 40), 'Resize "Deep"'],
  ];
  for (const [run, name] of steps) {
    const before = treeOf();
    const { res, added } = entryAfter(ed, run);
    assert.equal(res.ok, true);
    assert.equal(added, 1);
    assert.equal(ed.entries().at(-1), name);
    const after = treeOf();
    ed.undo();
    assert.equal(treeOf(), before, name);
    ed.redo();
    assert.equal(treeOf(), after, name);
  }
  assert.equal(elementsOf(ed, main).find((e) => e.id === inner).style.width, 120);
  assert.deepEqual(ed.state().screens[main].root.children.find((e) => e.id === panel).children.map((e) => e.id), [label, inner]);
});

test('a refused place or style change is not recorded', () => {
  const { ed, main, label } = build();
  const panel = ed.addElement(main, 'panel').id;
  const n = ed.entries().length;
  assert.equal(ed.placeElement(main, panel, panel, 0).ok, false, 'not into itself');
  assert.equal(ed.setElementStyle(main, label, { width: 'wide' }).ok, false);
  assert.equal(ed.entries().length, n);
});

test('nudge, move and delete of one element are named for it; several are a group; each is one undo step', () => {
  const { ed, main, label } = build();
  ed.nudgeElements(main, [{ id: label, x: 1, y: 0 }]);
  assert.equal(ed.entries().at(-1), 'Nudge "Hello"');
  ed.moveElements(main, [{ id: label, x: 5, y: 5 }]);
  assert.equal(ed.entries().at(-1), 'Move "Hello"');
  assert.equal(elementsOf(ed, main).find((e) => e.id === label).style.left, 5);
  ed.undo();
  assert.equal(elementsOf(ed, main).find((e) => e.id === label).style.left, 1);
});

test('setElementsStyle sets one value on several elements in one undo step; a refusal changes none', () => {
  const { ed, main, label, button } = build();
  const n = ed.entries().length;
  assert.equal(ed.setElementsStyle(main, [label, button], { flexGrow: 2 }).ok, true);
  assert.deepEqual([label, button].map((id) => elementsOf(ed, main).find((e) => e.id === id).style.flexGrow), [2, 2]);
  assert.equal(ed.entries().length, n + 1);
  assert.equal(ed.entries().at(-1), 'Change layout of group');
  ed.undo();
  assert.deepEqual([label, button].map((id) => elementsOf(ed, main).find((e) => e.id === id).style.flexGrow), [undefined, undefined]);
  assert.equal(ed.setElementsStyle(main, [label, 'nope'], { flexGrow: 3 }).ok, false);
  assert.equal(elementsOf(ed, main).find((e) => e.id === label).style.flexGrow, undefined, 'rolled back');
});

test('removeElements takes whole subtrees in one step; a generated element in one takes its action, and one undo brings all back', () => {
  const { ed, main, label, button } = build();
  const panel = ed.addElement(main, 'panel').id;
  const kid = ed.addElement(main, 'label', { parentId: panel }).id;
  const before = JSON.stringify(ed.state());
  assert.equal(ed.removeElements(main, [label, panel]).ok, true);
  assert.equal(elementsOf(ed, main).some((e) => e.id === panel || e.id === kid || e.id === label), false, 'the subtree goes with its parent');
  ed.undo();
  assert.equal(JSON.stringify(ed.state()), before);
  assert.equal(ed.placeElement(main, button, panel, 0).ok, true);
  const n = ed.entries().length;
  const mid = JSON.stringify(ed.state());
  assert.equal(ed.removeElements(main, [label, panel]).ok, true, 'the panel holds the generated button now');
  assert.equal(ed.state().flow.nodes.some((x) => x.type === 'action'), false, 'its action is gone');
  assert.equal(ed.entries().length, n + 1, 'one step');
  ed.undo();
  assert.equal(JSON.stringify(ed.state()), mid, 'element and action are back');
});

test('removeElement on a generated element deletes its action in the same step', () => {
  const { ed, main, button, play } = build();
  const n = ed.entries().length;
  assert.equal(ed.removeElement(main, button).ok, true);
  assert.equal(ed.state().flow.nodes.some((x) => x.id === play), false);
  assert.equal(elementsOf(ed, main).some((e) => e.id === button), false);
  assert.equal(ed.entries().length, n + 1);
  ed.undo();
  assert.equal(ed.state().flow.nodes.some((x) => x.id === play), true);
  assert.equal(elementsOf(ed, main).some((e) => e.id === button), true);
});

test('setStandard and clearStandard are one undo step each, restyle placed elements and are saved with the file', () => {
  const ed = new Editor();
  const main = ed.addNode('screen', { name: 'Main' }).id;
  const btn = ed.addElement(main, 'button').id;
  const other = ed.addElement(main, 'button').id;
  ed.setElementStyle(main, other, { height: 60 });
  ed.setElementStyle(main, btn, { width: 222 });
  const before = ed.entries().length;
  const source = ed.state().screens[main].root.children[0];
  assert.equal(ed.setStandard('button', source).ok, true);
  assert.equal(ed.entries().length, before + 1);
  assert.equal(ed.entries().at(-1), 'Set as standard for Button');
  assert.equal(ed.toJSON().screens.standards.button.width, 222);
  const [a, b] = ed.state().screens[main].root.children;
  assert.deepEqual(a.own, [], 'the source element now follows its standard');
  assert.deepEqual([b.style.width, b.style.height, b.own], [222, 60, ['height']], 'a placed element is restyled and keeps its own height');
  assert.deepEqual(ed.state().standards, { button: { width: 222 } });
  ed.undo();
  assert.equal(ed.state().standards.button, undefined);
  assert.equal(ed.state().screens[main].root.children[1].style.width, 200, 'undo restyles back');
  assert.equal(ed.state().screens[main].root.children[0].style.width, 222, 'and gives the source its own width back');
  ed.redo();
  assert.equal(ed.state().screens[main].root.children[1].style.width, 222);
  assert.equal(ed.clearStandard('button').ok, true);
  assert.equal(ed.entries().at(-1), 'Reset standard for Button');
  assert.equal('standards' in ed.toJSON().screens, false);
  ed.setStandard('button', { style: { width: 222 } });
  const round = new Editor();
  round.load(ed.toJSON());
  assert.equal(round.state().standards.button.width, 222);
  assert.equal('defaults' in round.state(), false);
});

test('resetToStandard is one undo step named "Reset to standard"', () => {
  const ed = new Editor();
  const main = ed.addNode('screen', { name: 'Main' }).id;
  const btn = ed.addElement(main, 'button').id;
  ed.setElementStyle(main, btn, { width: 90, color: '#ff0000' });
  assert.equal(ed.resetToStandard(main, [btn]).ok, true);
  assert.equal(ed.entries().at(-1), 'Reset to standard');
  assert.deepEqual(ed.state().screens[main].root.children[0].own, []);
  ed.undo();
  assert.deepEqual(ed.state().screens[main].root.children[0].own, ['width', 'color']);
});

test('an old file loads its defaults as standards and drops own values equal to the inherited ones', () => {
  const ed = new Editor();
  const main = ed.addNode('screen', { name: 'Main' }).id;
  ed.addElement(main, 'button');
  const data = ed.toJSON();
  data.screens.defaults = { button: { width: 222 } };
  data.screens.screens[main].root.children[0].style = { width: 222, height: 48, color: '#ff0000' };
  const round = new Editor();
  round.load(data);
  assert.deepEqual(round.state().standards, { button: { width: 222 } });
  const e = round.state().screens[main].root.children[0];
  assert.deepEqual([e.style.width, e.own], [222, ['color']]);
  assert.deepEqual(round.toJSON().screens.screens[main].root.children[0].style, { color: '#ff0000' });
});

test('linkElement: a plain button gets one action and no second button; another screen moves the link; none removes the action; one undo step each', () => {
  const ed = new Editor();
  const a = ed.addNode('screen', { name: 'A' }).id;
  const b = ed.addNode('screen', { name: 'B' }).id;
  const c = ed.addNode('screen', { name: 'C' }).id;
  const plain = ed.addElement(a, 'button', { label: 'Open' }).id;
  const buttons = () => ed.state().screens[a].root.children;
  const actions = () => ed.state().flow.nodes.filter((n) => n.type === 'action');
  const target = () => { const l = ed.state().flow.links.find((x) => x.from === actions()[0]?.id); return l?.to; };
  let steps = ed.entries().length;
  assert.equal(ed.linkElement(a, plain, b).ok, true);
  assert.equal(ed.entries().length, ++steps);
  assert.equal(buttons().length, 1, 'no second button');
  assert.equal(buttons()[0].id, plain);
  assert.equal(buttons()[0].actionId, actions()[0].id);
  assert.equal(actions()[0].name, 'Open');
  assert.equal(target(), b);
  assert.equal(ed.linkElement(a, plain, c).ok, true);
  assert.equal(ed.entries().length, ++steps);
  assert.equal(actions().length, 1);
  assert.equal(target(), c);
  assert.equal(ed.linkElement(a, plain, null).ok, true);
  assert.equal(ed.entries().length, ++steps);
  assert.equal(actions().length, 0);
  assert.equal(buttons().length, 1, 'the element stays, plain');
  assert.equal(buttons()[0].actionId, undefined);
  ed.undo();
  assert.equal(actions().length, 1);
  assert.equal(buttons()[0].actionId, actions()[0].id);
  assert.equal(target(), c);
  ed.undo();
  assert.equal(target(), b);
  ed.undo();
  assert.equal(actions().length, 0);
  assert.equal(buttons()[0].actionId, undefined);
  assert.equal(ed.linkElement(a, plain, a).ok, false, 'not its own screen');
  assert.equal(ed.linkElement(a, ed.addElement(a, 'label').id, b).ok, false, 'a label is not clickable');
});

test('swapExits keeps the label, style, bends and anchors of each link', () => {
  const { ed, main, game, cond } = build();
  const t = ed.addLink(cond, game, true).id;
  ed.addLink(cond, main, false);
  ed.setLinkStyle(t, { label: 'Yes', line: 'dashed', color: '#ff0000' });
  ed.setLinkPoints(t, [{ x: 1, y: 2 }]);
  ed.setLinkAnchor(t, 'to', 6);
  const n = ed.entries().length;
  const res = ed.swapExits(t);
  assert.equal(ed.entries().length, n + 1);
  const { id, ...link } = ed.state().flow.links.find((l) => l.id === res.picked);
  assert.deepEqual(link, { from: cond, to: game, exit: false, label: 'Yes', line: 'dashed', color: '#ff0000', points: [{ x: 1, y: 2 }], toAnchor: 6 });
  ed.undo();
  assert.equal(ed.state().flow.links.find((l) => l.id === t).exit, true);
});

test('duplicateNodes copies a screen with its layout and its action, one step down-right, in one undo step', () => {
  const { ed, main, play } = build();
  ed.setNodeColors(main, { fill: '#ffeedd' });
  const area = ed.addArea({ x: 0, y: 0, w: 400, h: 300 }).id;
  const bend = ed.state().flow.links.find((l) => l.from === play).id;
  ed.setLinkPoints(bend, [{ x: 50, y: 60 }]);
  const before = JSON.stringify(ed.state());
  const n = ed.entries().length;
  const res = ed.duplicateNodes([main, play], [area]);
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(ed.entries().length, n + 1);
  assert.equal(ed.entries().at(-1), 'Duplicate selection');
  const flow = ed.state().flow;
  const [main2, play2] = res.ids;
  const node = (id) => flow.nodes.find((x) => x.id === id);
  assert.deepEqual({ ...node(main2), id: main }, { ...node(main), x: node(main).x + 20, y: node(main).y + 20 });
  assert.equal(node(play2).name, 'Play now');
  assert.equal(flow.areas.find((a) => a.id === res.areaIds[0]).x, 20);
  // The links among the copies, bends shifted; the copy's action leads to the same screen as the original's.
  assert.ok(flow.links.some((l) => l.from === main2 && l.to === play2));
  const out = flow.links.find((l) => l.from === play2);
  assert.equal(out, undefined, 'Game was not copied, so the link to it is left out');
  // The layout: the same elements with new ids, the generated button now the copied action's.
  const copied = elementsOf(ed, main2);
  const original = elementsOf(ed, main);
  assert.deepEqual(copied.map((e) => e.type), original.map((e) => e.type));
  assert.equal(copied.filter((e) => original.some((o) => o.id === e.id && e.id !== 'root')).length, 0, 'every element has a new id');
  assert.equal(copied.find((e) => e.label === 'Hello').style.position, 'absolute');
  assert.equal(copied.filter((e) => e.actionId === play2).length, 1, 'one button for the copied action, no second');
  assert.equal(copied.some((e) => e.actionId === play), false);
  ed.undo();
  assert.equal(JSON.stringify(ed.state()), before);
});

test('duplicateNodes: links whose both ends are copied keep their bends shifted; an action copied alone gets a button on the same screen', () => {
  const { ed, main, game, play } = build();
  const link = ed.state().flow.links.find((l) => l.from === play).id;
  ed.setLinkPoints(link, [{ x: 50, y: 60 }]);
  ed.setLinkStyle(link, { label: 'Go' });
  const both = ed.duplicateNodes([play, game]);
  const [play2, game2] = both.ids;
  const copy = ed.state().flow.links.find((l) => l.from === play2);
  assert.deepEqual([copy.to, copy.points, copy.label], [game2, [{ x: 70, y: 80 }], 'Go']);
  assert.ok(ed.state().flow.links.some((l) => l.from === main && l.to === play2), 'the copied action leaves the original screen');
  assert.equal(elementsOf(ed, main).filter((e) => e.actionId === play2).length, 1, 'with its own new button there');
  assert.equal(ed.entries().at(-1), 'Duplicate selection');
  const one = ed.duplicateNodes([play]);
  assert.equal(ed.entries().at(-1), 'Duplicate "Play now"');
  assert.equal(elementsOf(ed, main).filter((e) => e.actionId === one.ids[0]).length, 1);
});

test('duplicateNodes copies note links among the copies and refuses nothing or a missing node', () => {
  const { ed, main } = build();
  const note = ed.addNode('note', { name: 'Why' }).id;
  ed.addLink(note, main);
  const res = ed.duplicateNodes([note, main]);
  const [note2, main2] = res.ids;
  assert.ok(ed.state().flow.links.some((l) => l.from === note2 && l.to === main2 && l.note));
  const n = ed.entries().length;
  assert.equal(ed.duplicateNodes([]).ok, false);
  assert.equal(ed.duplicateNodes(['nope']).ok, false);
  assert.equal(ed.entries().length, n);
});

test('adoptStandards merges the library in, the library winning per type, with no undo step', () => {
  const ed = new Editor();
  const main = ed.addNode('screen', { name: 'Main' }).id;
  ed.addElement(main, 'button');
  ed.setStandard('button', { style: { width: 222 } });
  ed.setStandard('label', { style: { color: '#ff0000' } });
  ed.load(ed.toJSON());
  const events = [];
  ed.onChanged(({ kind }) => events.push(kind));
  const merged = ed.adoptStandards({ button: { width: 111 }, checkbox: { height: 40 } });
  assert.deepEqual(merged, { button: { width: 111 }, label: { color: '#ff0000' }, checkbox: { height: 40 } });
  assert.deepEqual(ed.state().standards, merged);
  assert.equal(ed.state().screens[main].root.children[0].style.width, 111, 'the placed button follows the library');
  assert.deepEqual(ed.entries(), ['Opened'], 'the merged state is where history starts');
  assert.equal(ed.canUndo, false);
  assert.deepEqual(events, ['standards']);
  assert.deepEqual(ed.toJSON().screens.standards, merged);
});

test('adoptStandards keeps the flow\'s standard where a library entry is refused', () => {
  const ed = new Editor();
  ed.setStandard('button', { style: { width: 222 } });
  assert.deepEqual(ed.adoptStandards({ button: { width: 'wide' }, nope: { width: 1 } }), { button: { width: 222 } });
  assert.deepEqual(ed.entries(), ['New flow']);
});
