import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Editor } from '../src/domain/history/index.js';
import { historyRows } from '../web/history-panel/rows.js';
import { binRows, restoreNote } from '../web/bin-panel/rows.js';
import { historyShortcut, isTyping, createHistoryKeys } from '../web/shell/keys.js';

const key = (k, extra = {}) => ({ key: k, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, preventDefault() { this.prevented = true; }, ...extra });

test('the history list is newest first and marks the current and the undone entries', () => {
  const ed = new Editor();
  ed.addNode('screen', { name: 'Menu' });
  ed.addNode('action', { name: 'Play' });
  ed.undo();
  const rows = historyRows(ed.entries(), ed.index);
  assert.deepEqual(rows.map((r) => r.label), ['Add action "Play"', 'Add screen "Menu"', 'New flow']);
  assert.deepEqual(rows.map((r) => r.index), [2, 1, 0]);
  assert.deepEqual(rows.map((r) => r.current), [false, true, false]);
  assert.deepEqual(rows.map((r) => r.undone), [true, false, false]);
});

test('clicking a history row returns to that entry', () => {
  const ed = new Editor();
  ed.addNode('screen', { name: 'A' });
  ed.addNode('screen', { name: 'B' });
  ed.addNode('screen', { name: 'C' });
  const rows = historyRows(ed.entries(), ed.index);
  ed.jumpTo(rows[2].index); // the "Add screen A" row
  assert.deepEqual(ed.state().flow.nodes.map((n) => n.name), ['A']);
  assert.equal(historyRows(ed.entries(), ed.index)[2].current, true);
});

test('the bin lists a deleted screen with its actions and restores it with its layout', () => {
  const ed = new Editor();
  const s = ed.addNode('screen', { name: 'Menu' }).id;
  ed.addNode('screen', { name: 'Other' });
  const a = ed.addNode('action', { name: 'Play' }).id;
  ed.addLink(s, a);
  ed.addElement(s, 'heading', { x: 8, y: 8, w: 200, h: 40, label: 'Title' });
  const before = ed.state().screens[s];
  ed.removeNode(s);
  const rows = binRows(ed.state().flow);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'Menu');
  assert.deepEqual(rows[0].actions, ['Play']);
  assert.equal(rows[0].hasLayout, true);
  assert.ok(!ed.state().screens[s]);
  const res = ed.restoreFromBin(rows[0].id);
  assert.equal(res.ok, true);
  assert.equal(restoreNote(res), 'Restored');
  assert.deepEqual(ed.state().screens[s], before);
  assert.deepEqual(binRows(ed.state().flow), []);
  assert.equal(ed.entries().at(-1), 'Restore "Menu"');
  ed.undo();
  assert.equal(binRows(ed.state().flow).length, 1);
});

test('the restore note names a refusal and dropped links', () => {
  assert.equal(restoreNote({ ok: false, reason: 'Nothing in the bin with that id' }), 'Nothing in the bin with that id');
  assert.match(restoreNote({ ok: true, droppedLinks: 2 }), /2 links/);
  assert.match(restoreNote({ ok: true, droppedLinks: 1 }), /1 link /);
});

test('undo and redo shortcuts follow the platform modifier only', () => {
  assert.equal(historyShortcut(key('z', { metaKey: true }), 'MacIntel'), 'undo');
  assert.equal(historyShortcut(key('Z', { metaKey: true, shiftKey: true }), 'MacIntel'), 'redo');
  assert.equal(historyShortcut(key('z', { ctrlKey: true }), 'MacIntel'), null);
  assert.equal(historyShortcut(key('z', { ctrlKey: true }), 'Win32'), 'undo');
  assert.equal(historyShortcut(key('z', { ctrlKey: true, shiftKey: true }), 'Win32'), 'redo');
  assert.equal(historyShortcut(key('z', { metaKey: true }), 'Win32'), null);
  assert.equal(historyShortcut(key('z'), 'Win32'), null);
  assert.equal(historyShortcut(key('x', { ctrlKey: true }), 'Win32'), null);
});

test('typing in a field or an open dialog is not a shortcut', () => {
  const none = { querySelector: () => null };
  const dialog = { querySelector: (sel) => (sel === 'dialog[open]' ? {} : null) };
  assert.equal(isTyping({ target: { tagName: 'INPUT' } }, none), true);
  assert.equal(isTyping({ target: { tagName: 'textarea' } }, none), true);
  assert.equal(isTyping({ target: { tagName: 'DIV', isContentEditable: true } }, none), true);
  assert.equal(isTyping({ target: { tagName: 'DIV' } }, none), false);
  assert.equal(isTyping({ target: { tagName: 'INPUT', type: 'text' } }, none), true);
  assert.equal(isTyping({ target: { tagName: 'INPUT', type: 'checkbox' } }, none), false, 'a switch is not a text field');
  assert.equal(isTyping({ target: { tagName: 'DIV' } }, dialog), true);
});

test('the history keys undo and redo on the editor, and leave a text field alone', () => {
  const ed = new Editor();
  ed.addNode('screen', { name: 'A' });
  const doc = { querySelector: () => null };
  const handle = createHistoryKeys(ed, { platform: 'MacIntel', doc });
  const undo = key('z', { metaKey: true, target: { tagName: 'BODY' } });
  assert.equal(handle(undo), true);
  assert.equal(undo.prevented, true);
  assert.equal(ed.state().flow.nodes.length, 0);
  assert.equal(handle(key('z', { metaKey: true, shiftKey: true, target: { tagName: 'BODY' } })), true);
  assert.equal(ed.state().flow.nodes.length, 1);
  const typing = key('z', { metaKey: true, target: { tagName: 'INPUT' } });
  assert.equal(handle(typing), false);
  assert.notEqual(typing.prevented, true);
  assert.equal(ed.state().flow.nodes.length, 1);
});

test('the shell exports isMod and isTyping, and the modes take isTyping instead of their own check', async () => {
  const shell = await import('../web/shell/index.js');
  assert.deepEqual(Object.keys(shell).sort(), ['createShell', 'isMod', 'isTyping']);
  const { readFileSync } = await import('node:fs');
  for (const file of ['../web/flow-editor/index.js', '../web/screen-editor/index.js']) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.match(source, /isTyping\(e\)/);
    assert.doesNotMatch(source, /dialog\[open\]/, `${file} keeps no typing check of its own`);
  }
});

test('the Electron shell denies permissions, guards the navigation URL and opens outside links in the browser', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../electron/main.js', import.meta.url), 'utf8');
  assert.match(source, /session\.defaultSession\.setPermissionRequestHandler\(.*callback\(false\)/);
  assert.match(source, /try \{\s*parsed = new URL\(target\)/);
  assert.match(source, /will-navigate[\s\S]*shell\.openExternal/);
});
