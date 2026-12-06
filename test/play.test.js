import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/web.js';
import { Editor } from '../src/domain/editor/index.js';
import { flatten } from '../src/domain/screens/index.js';
import { createSelection } from '../web/selection/index.js';

const { PlaySession } = await import('../web/play/session.js');
const { PressTracker, playTyping } = await import('../web/play/press.js');
const { fitScale } = await import('../web/wireframe/index.js');

// Menu: [Play] to Game; [Unlock] sets Dev mode, back to Menu; [Options] through (Dev?) to Debug or nothing; [Dead] nowhere.
function setup() {
  const ed = new Editor();
  const selection = createSelection({ editor: ed });
  const n = {};
  for (const [key, name] of [['menu', 'Menu'], ['game', 'Game'], ['debug', 'Debug']]) n[key] = ed.addNode('screen', { name }).id;
  n.play = ed.addNode('action', { name: 'Play' }).id;
  n.unlock = ed.addNode('action', { name: 'Unlock', sets: ['Dev mode'] }).id;
  n.options = ed.addNode('action', { name: 'Options' }).id;
  n.dead = ed.addNode('action', { name: 'Dead' }).id;
  n.cond = ed.addNode('condition', { name: 'Dev?', condition: 'Dev mode' }).id;
  n.back = ed.addNode('action', { name: 'Leave' }).id;
  for (const a of ['play', 'unlock', 'options', 'dead']) ed.addLink(n.menu, n[a]);
  ed.addLink(n.game, n.back);
  ed.addLink(n.play, n.game);
  ed.addLink(n.unlock, n.menu);
  ed.addLink(n.options, n.cond);
  ed.addLink(n.cond, n.debug, true);
  ed.addLink(n.back, n.menu);
  const session = new PlaySession({ editor: ed, selection });
  const el = (screenId, actionId) => flatten(ed.state().screens[screenId].root).find((e) => e.actionId === actionId).id;
  return { ed, selection, n, session, el };
}

test('play starts at the start screen, or at the selected one, and shares it as the selection', () => {
  const { selection, n, session } = setup();
  session.start();
  assert.equal(session.screenId, n.menu);
  assert.equal(selection.get(), n.menu);
  selection.select(n.game);
  session.start();
  assert.equal(session.screenId, n.game);
  assert.equal(session.canBack, false);
});

test('a linked element follows its action and the new screen becomes the selected one', () => {
  const { selection, n, session, el } = setup();
  session.start();
  assert.equal(session.click(el(n.menu, n.play)), 'moved');
  assert.equal(session.screenId, n.game);
  assert.equal(selection.get(), n.game);
  assert.equal(session.snapshot().screen.name, 'Game');
  assert.ok(session.snapshot().screen.root.children.length > 0);
});

test('an element with no action does nothing', () => {
  const { ed, n, session } = setup();
  session.start();
  const label = ed.addElement(n.menu, 'label', { label: 'Hi' }).id;
  const before = ed.entries().length;
  assert.equal(session.click(label), 'ignored');
  assert.equal(session.click('nope'), 'ignored');
  assert.equal(session.screenId, n.menu);
  assert.equal(ed.entries().length, before);
});

test('back walks the stack in order and stops at the start', () => {
  const { n, session, el } = setup();
  session.start();
  session.click(el(n.menu, n.play));
  session.click(el(n.game, n.back));
  assert.equal(session.screenId, n.menu);
  assert.equal(session.back(), true);
  assert.equal(session.screenId, n.game);
  assert.equal(session.back(), true);
  assert.equal(session.screenId, n.menu);
  assert.equal(session.canBack, false);
  assert.equal(session.back(), false);
});

test('a dead end shows a note, stays put and clears the note on the next move', () => {
  const { n, session, el } = setup();
  session.start();
  assert.equal(session.click(el(n.menu, n.dead)), 'dead-end');
  assert.match(session.snapshot().note, /"Dead" leads nowhere/);
  assert.equal(session.screenId, n.menu);
  assert.equal(session.canBack, false);
  assert.equal(session.click(el(n.menu, n.options)), 'dead-end', 'the false exit of Dev? has no link');
  assert.match(session.snapshot().note, /false exit/);
  session.click(el(n.menu, n.play));
  assert.equal(session.snapshot().note, '');
});

test('a click sets its conditions through the editor, so the next click sees them and the file keeps them', () => {
  const { ed, n, session, el } = setup();
  session.start();
  session.click(el(n.menu, n.unlock));
  assert.equal(ed.state().flow.conditions['Dev mode'], true);
  assert.equal(ed.entries().at(-1), 'Click "Unlock"');
  assert.equal(session.click(el(n.menu, n.options)), 'moved');
  assert.equal(session.screenId, n.debug);
  assert.equal(ed.toJSON().flow.conditions['Dev mode'], true);
  ed.undo();
  assert.equal(ed.state().flow.conditions['Dev mode'], false, 'undo takes the click\'s change back');
});

test('play never changes the layout or the flow', () => {
  const { ed, n, session, el } = setup();
  const before = JSON.stringify({ screens: ed.state().screens, nodes: ed.state().flow.nodes, links: ed.state().flow.links });
  session.start();
  session.click(el(n.menu, n.unlock));
  session.click(el(n.menu, n.options));
  session.back();
  assert.equal(JSON.stringify({ screens: ed.state().screens, nodes: ed.state().flow.nodes, links: ed.state().flow.links }), before);
});

test('when the current screen is deleted or undone away, play starts again', () => {
  const { ed, n, session, el } = setup();
  session.start();
  session.click(el(n.menu, n.play));
  ed.removeNode(n.game);
  session.onModelChanged();
  assert.equal(session.screenId, n.menu);
  assert.equal(session.canBack, false);
});

test('back skips a screen that has been deleted since', () => {
  const { ed, n, session, el } = setup();
  session.start();
  session.click(el(n.menu, n.play));
  session.click(el(n.game, n.back));
  session.click(el(n.menu, n.unlock));
  ed.removeNode(n.game);
  assert.equal(session.back(), true); // the second Menu on the stack
  assert.equal(session.back(), true); // Game is skipped, the first Menu is next
  assert.equal(session.screenId, n.menu);
  assert.equal(session.canBack, false);
  assert.equal(session.back(), false);
});

test('an empty flow has nothing to play', () => {
  const ed = new Editor();
  const session = new PlaySession({ editor: ed, selection: createSelection({ editor: ed }) });
  session.start();
  assert.equal(session.snapshot().screen, null);
  assert.equal(session.click('x'), 'ignored');
});

test('the screen is scaled to fit the pane, never above 1', () => {
  assert.equal(fitScale({ w: 100, h: 100 }, { w: 500, h: 500 }), 1);
  assert.equal(fitScale({ w: 1000, h: 500 }, { w: 500, h: 500 }), 0.5);
  assert.equal(fitScale({ w: 100, h: 100 }, { w: 0, h: 0 }), 0.05);
});

test('each input type changes its play state; the state is never an Editor change and a linked toggle then follows its action', () => {
  const { ed, n, session } = setup();
  const before = JSON.stringify(ed.toJSON());
  const entries = ed.entries().length;
  const add = (type) => ed.addElement(n.menu, type, { label: type }).id;
  const [toggle, check, radio, drop, tabs, field, slider] = ['toggle', 'checkbox', 'radioGroup', 'dropdown', 'tabs', 'textField', 'slider'].map(add);
  const st = (id) => session.snapshot().inputs[id] ?? {};
  const after = () => JSON.stringify(ed.toJSON());
  const base = after();
  session.start();
  assert.equal(session.click(toggle), 'changed');
  assert.equal(st(toggle).checked, false, 'a toggle rests on, so the first press turns it off');
  session.click(toggle);
  assert.equal(st(toggle).checked, true);
  session.click(check);
  assert.equal(st(check).checked, true);
  session.click(radio, { index: 2 });
  assert.equal(st(radio).index, 2);
  session.click(drop);
  assert.equal(st(drop).open, true);
  session.click(drop, { index: 1 });
  assert.deepEqual([st(drop).index, st(drop).open], [1, false]);
  session.click(tabs, { index: 1 });
  assert.equal(st(tabs).index, 1);
  session.drag(slider, 0.254);
  assert.equal(st(slider).value, 25);
  session.drag(slider, 3);
  assert.equal(st(slider).value, 100);
  session.click(field);
  for (const key of 'hi!') session.type(key);
  session.type('Backspace');
  assert.equal(st(field).text, 'hi');
  assert.equal(after(), base, 'play state is not saved and no Editor command ran');
  assert.equal(ed.entries().length, entries + 7, 'only the seven addElement steps');
  assert.notEqual(before, base);

  // A toggle linked to an action changes, then follows next().
  const linked = ed.linkElement(n.menu, toggle, n.game);
  assert.equal(linked.ok, true);
  assert.equal(session.click(toggle), 'moved');
  assert.equal(session.screenId, n.game);
  assert.equal(st(toggle).checked, false);
});

test('a linked slider (a file can hold one) follows its action after a drag', () => {
  const { ed, n, session, el } = setup();
  const slider = el(n.menu, n.play);
  const data = JSON.parse(JSON.stringify(ed.toJSON()));
  flatten(data.screens.screens[n.menu].root).find((e) => e.id === slider).type = 'slider';
  ed.load(data);
  session.start();
  session.drag(slider, 0.4);
  assert.equal(session.snapshot().inputs[slider].value, 40);
  assert.equal(session.click(slider), 'moved');
  assert.equal(session.screenId, n.game);
});

test('a press and release on one element is a click; a move past 4 px is not, except for a slider drag', () => {
  const t = new PressTracker();
  t.down('a', { x: 10, y: 10 });
  assert.equal(t.up('a', { x: 12, y: 13 }), true);
  t.down('a', { x: 10, y: 10 });
  assert.equal(t.up('a', { x: 20, y: 10 }), false);
  t.down('a', { x: 10, y: 10 });
  assert.equal(t.up('b', { x: 10, y: 10 }), false, 'released on another element');
  t.down('s', { x: 0, y: 0 }, true);
  assert.equal(t.up('s', { x: 90, y: 0 }), true, 'a slider drag counts');
  assert.equal(t.up('s', { x: 0, y: 0 }), false, 'no press pending');
  t.down(null, { x: 0, y: 0 });
  assert.equal(t.up(null, { x: 0, y: 0 }), false, 'a press off any element');
});

test('Play typing is ignored while isTyping is true or a shortcut key is held', () => {
  const { n, session, ed } = setup();
  const field = ed.addElement(n.menu, 'textField', { label: 'f' }).id;
  session.start();
  session.click(field);
  const key = { key: 'a' };
  assert.equal(playTyping(key, session, { isTyping: () => true, isModified: () => false }), false);
  assert.equal(playTyping(key, session, { isTyping: () => false, isModified: () => true }), false);
  assert.equal(session.snapshot().inputs[field].text, undefined);
  assert.equal(playTyping(key, session, { isTyping: () => false, isModified: () => false }), true);
  assert.equal(session.snapshot().inputs[field].text, 'a');
});
