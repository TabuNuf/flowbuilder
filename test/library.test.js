import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/web.js';
import { Editor } from '../src/domain/editor/index.js';

const { createLibrarySync } = await import('../web/library/sync.js');
const { createFileController } = await import('../web/files/controller.js');

// A library API in memory that logs every write; `failWrites` and `failRead` make it refuse.
function setup({ library = {}, failRead = false } = {}) {
  const editor = new Editor();
  const log = { writes: [], notices: [] };
  const api = {
    failWrites: false,
    async read() { if (failRead) throw new Error('offline'); return { standards: library }; },
    async write(data) { if (api.failWrites) throw new Error('disk full'); log.writes.push(data.standards); },
  };
  const sync = createLibrarySync({ editor, api, notify: (m) => log.notices.push(m) });
  return { editor, api, log, sync };
}

test('start adopts the library into the new flow and writes nothing when it holds every standard', async () => {
  const { editor, log, sync } = setup({ library: { button: { width: 111 } } });
  await sync.start();
  await sync.idle();
  assert.deepEqual(editor.state().standards, { button: { width: 111 } });
  assert.deepEqual(editor.entries(), ['New flow']);
  assert.deepEqual(log.writes, []);
});

test('a loaded flow takes the library\'s standards, and its own extra type is written back', async () => {
  const { editor, log, sync } = setup({ library: { button: { width: 111 } } });
  await sync.start();
  const file = new Editor();
  file.setStandard('button', { style: { width: 222 } });
  file.setStandard('label', { style: { color: '#ff0000' } });
  editor.load(file.toJSON());
  await sync.idle();
  assert.deepEqual(editor.state().standards, { button: { width: 111 }, label: { color: '#ff0000' } });
  assert.deepEqual(log.writes, [{ button: { width: 111 }, label: { color: '#ff0000' } }]);
  editor.reset();
  await sync.idle();
  assert.deepEqual(editor.state().standards, { button: { width: 111 }, label: { color: '#ff0000' } }, 'a new flow starts with the grown library');
  assert.equal(log.writes.length, 1, 'nothing new to write');
});

test('a standard change is written at once, and so are its undo and redo; other changes write nothing', async () => {
  const { editor, log, sync } = setup();
  await sync.start();
  editor.addNode('screen', { name: 'Main' });
  await sync.idle();
  assert.deepEqual(log.writes, []);
  editor.setStandard('button', { style: { width: 300 } });
  await sync.idle();
  editor.undo();
  await sync.idle();
  editor.redo();
  await sync.idle();
  editor.jumpTo(0);
  await sync.idle();
  assert.deepEqual(log.writes, [{ button: { width: 300 } }, {}, { button: { width: 300 } }, {}]);
});

test('a failed write shows in the notice and is tried again at the next change', async () => {
  const { editor, api, log, sync } = setup();
  await sync.start();
  api.failWrites = true;
  editor.setStandard('button', { style: { width: 300 } });
  await sync.idle();
  assert.deepEqual(log.writes, []);
  assert.match(log.notices[0], /Could not save the standards library: disk full/);
  api.failWrites = false;
  editor.addNode('screen', { name: 'Main' });
  await sync.idle();
  assert.deepEqual(log.writes, [{ button: { width: 300 } }]);
});

test('a failed read shows in the notice and the library is never written that session', async () => {
  const { editor, log, sync } = setup({ failRead: true });
  await sync.start();
  editor.setStandard('button', { style: { width: 300 } });
  await sync.idle();
  assert.match(log.notices[0], /Could not read the standards library: offline/);
  assert.deepEqual(log.writes, []);
});

test('adopting the library on New and Open leaves no unsaved dot', async () => {
  const { editor, sync } = setup({ library: { button: { width: 111 } } });
  await sync.start();
  const file = new Editor();
  file.setStandard('label', { style: { color: '#ff0000' } });
  const disk = new Map([['Menu.json', JSON.stringify(file.toJSON())]]);
  const files = createFileController({
    editor,
    api: { async list() { return [{ name: 'Menu.json' }]; }, async read(f) { return JSON.parse(disk.get(f)); }, async write() {}, async rename() {} },
    ui: { askName: async () => 'Fresh', askDiscard: async () => 'discard', pickFlow: async () => 'Menu.json', notify: () => {} },
    download: () => {},
  });
  assert.equal(files.state().dirty, false, 'the start adopt happened before Files was made');
  assert.equal(await files.open(), true);
  assert.deepEqual(editor.state().standards, { button: { width: 111 }, label: { color: '#ff0000' } });
  assert.equal(files.state().dirty, false);
  assert.equal(await files.newFlow(), true);
  assert.equal(files.state().dirty, false);
  editor.setStandard('button', { style: { width: 300 } });
  assert.equal(files.state().dirty, true, 'a standard change itself still changes the flow');
});
