import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/web.js';
import { Editor } from '../src/domain/history/index.js';

const { toFileName, displayName, isTaken, exportFileName } = await import('../web/files/names.js');
const { createFileController } = await import('../web/files/controller.js');
const { createFlowsApi } = await import('../web/files/api.js');

test('a typed name becomes a file name, and the domain check gives the reason when it refuses', () => {
  assert.deepEqual(toFileName('  Main menu '), { ok: true, name: 'Main menu', file: 'Main menu.json' });
  assert.deepEqual(toFileName('Menu.JSON'), { ok: true, name: 'Menu', file: 'Menu.json' });
  assert.equal(toFileName('').ok, false);
  assert.equal(toFileName('   ').reason, 'A flow needs a name');
  assert.match(toFileName('a/b').reason, /no folders/);
  assert.match(toFileName('what?').reason, /none of/);
  assert.match(toFileName('con').reason, /reserved/);
  assert.match(toFileName('.hidden').reason, /hidden/);
  assert.equal(displayName('Main menu.json'), 'Main menu');
  assert.equal(exportFileName(null), 'Untitled flow.json');
  assert.equal(exportFileName('Menu'), 'Menu.json');
  assert.equal(isTaken([{ name: 'Menu.json' }], 'menu.json'), true);
  assert.equal(isTaken([{ name: 'Menu.json' }], 'other.json'), false);
});

// A flows API in memory and a scripted person.
function setup({ answers = {}, files = {} } = {}) {
  const editor = new Editor();
  const disk = new Map(Object.entries(files));
  const log = { notices: [], asked: [], downloads: [] };
  const api = {
    async list() { return [...disk.keys()].map((name) => ({ name, modified: '2026-01-01T00:00:00.000Z' })); },
    async read(file) { if (!disk.has(file)) throw new Error('No such flow'); return JSON.parse(disk.get(file)); },
    async write(file, data) { disk.set(file, JSON.stringify(data)); },
    async rename(from, to) {
      if (disk.has(to)) throw new Error('That name is used');
      disk.set(to, disk.get(from));
      disk.delete(from);
    },
  };
  const queue = (key) => () => { const list = answers[key] ?? []; return list.length > 1 ? list.shift() : list[0]; };
  const ui = {
    askName: async (q) => { log.asked.push(q); return queue('name')(); },
    askDiscard: async () => queue('discard')(),
    pickFlow: async () => queue('pick')(),
    notify: (m) => log.notices.push(m),
  };
  const controller = createFileController({ editor, api, ui, download: (d) => log.downloads.push(d) });
  return { editor, controller, disk, log };
}

test('save asks for a name the first time, writes the file and clears the dot', async () => {
  const { editor, controller, disk } = setup({ answers: { name: ['Main menu'] } });
  assert.deepEqual(controller.state(), { name: null, dirty: false });
  editor.addNode('screen', { name: 'Home' });
  assert.equal(controller.state().dirty, true);
  assert.equal(await controller.save(), true);
  assert.deepEqual(controller.state(), { name: 'Main menu', dirty: false });
  assert.ok(disk.has('Main menu.json'));
  assert.equal(JSON.parse(disk.get('Main menu.json')).flow.nodes[0].name, 'Home');
  editor.addNode('screen', { name: 'Two' });
  assert.equal(controller.state().dirty, true);
  await controller.save();
  assert.equal(JSON.parse(disk.get('Main menu.json')).flow.nodes.length, 2);
});

test('undoing back to the saved state clears the dot', async () => {
  const { editor, controller } = setup({ answers: { name: ['A'] } });
  editor.addNode('screen', { name: 'Home' });
  await controller.save();
  editor.addNode('screen', { name: 'Two' });
  editor.undo();
  assert.equal(controller.state().dirty, false);
});

test('a refused or taken name is asked again with the reason, and cancel saves nothing', async () => {
  const { editor, controller, disk, log } = setup({ answers: { name: ['a/b', 'Taken', 'Fresh'] }, files: { 'Taken.json': '{}' } });
  editor.addNode('screen');
  assert.equal(await controller.save(), true);
  assert.equal(log.asked.length, 3);
  assert.match(log.asked[1].error, /no folders/);
  assert.match(log.asked[2].error, /already exists/);
  assert.ok(disk.has('Fresh.json'));
  assert.equal(controller.state().name, 'Fresh');

  const cancelled = setup({ answers: { name: [null] } });
  cancelled.editor.addNode('screen');
  assert.equal(await cancelled.controller.save(), false);
  assert.equal(cancelled.disk.size, 0);
  assert.equal(cancelled.controller.state().dirty, true);
});

test('a failed save keeps the dot and says why', async () => {
  const editor = new Editor();
  const notices = [];
  const failing = createFileController({
    editor,
    api: { list: async () => [], write: async () => { throw new Error('Disk full'); } },
    ui: { askName: async () => 'A', notify: (m) => notices.push(m) },
    download() {},
  });
  editor.addNode('screen');
  assert.equal(await failing.save(), false);
  assert.match(notices[0], /Disk full/);
  assert.equal(failing.state().dirty, true);
  assert.equal(failing.state().name, null);
});

test('new asks for a name and starts an empty flow; unsaved work asks first', async () => {
  const { editor, controller, disk } = setup({ answers: { name: ['First'], discard: ['cancel', 'discard'] } });
  editor.addNode('screen', { name: 'Home' });
  assert.equal(await controller.newFlow(), false, 'cancel keeps the flow');
  assert.equal(editor.state().flow.nodes.length, 1);
  assert.equal(await controller.newFlow(), true, 'discard replaces it');
  assert.equal(editor.state().flow.nodes.length, 0);
  assert.deepEqual(controller.state(), { name: 'First', dirty: false });
  assert.equal(disk.size, 0);
});

test('choosing Save in the unsaved prompt saves, then goes on', async () => {
  const { editor, controller, disk } = setup({ answers: { name: ['Kept', 'Next'], discard: ['save'] } });
  editor.addNode('screen', { name: 'Home' });
  assert.equal(await controller.newFlow(), true);
  assert.ok(disk.has('Kept.json'));
  assert.equal(controller.state().name, 'Next');
  assert.equal(editor.state().flow.nodes.length, 0);
});

test('open lists the folder, loads the pick and reports a bad file without changing the flow', async () => {
  const source = new Editor();
  source.addNode('screen', { name: 'Remote' });
  const good = JSON.stringify(source.toJSON());
  const { editor, controller, log } = setup({
    answers: { pick: ['Good.json', 'Bad.json'] },
    files: { 'Good.json': good, 'Bad.json': '{"flow": 5}' },
  });
  assert.equal(await controller.open(), true);
  assert.equal(editor.state().flow.nodes[0].name, 'Remote');
  assert.deepEqual(controller.state(), { name: 'Good', dirty: false });
  assert.equal(await controller.open(), false);
  assert.match(log.notices[0], /Could not open Bad/);
  assert.equal(editor.state().flow.nodes[0].name, 'Remote');
  assert.equal(controller.state().name, 'Good');
});

test('open with an empty folder says so', async () => {
  const { controller, log } = setup();
  assert.equal(await controller.open(), false);
  assert.deepEqual(log.notices, ['No saved flows yet']);
});

test('export hands the flow JSON to the download under the flow name', async () => {
  const { editor, controller, log } = setup({ answers: { name: ['Menu'] } });
  editor.addNode('screen', { name: 'Home' });
  controller.exportFlow();
  assert.equal(log.downloads[0].filename, 'Untitled flow.json');
  await controller.save();
  controller.exportFlow();
  assert.equal(log.downloads[1].filename, 'Menu.json');
  assert.deepEqual(JSON.parse(log.downloads[1].text), editor.toJSON());
});

test('the flows API encodes names and turns a server answer into an error', async () => {
  const calls = [];
  const api = createFlowsApi(async (url, init) => {
    calls.push([url, init?.method]);
    return url.includes('Bad') ? { ok: false, status: 400, text: async () => 'A file name has no folders' } : { ok: true, json: async () => ({}) };
  });
  await api.write('My flow.json', { a: 1 });
  assert.deepEqual(calls[0], ['/api/flows/My%20flow.json', 'PUT']);
  await assert.rejects(() => api.read('Bad.json'), /no folders/);
});

test('rename moves a saved flow, refuses a used or bad name and keeps the old file then', async () => {
  const { editor, controller, disk } = setup({ answers: { name: ['Menu'] }, files: { 'Other.json': '{}' } });
  editor.addNode('screen', { name: 'Home' });
  await controller.save();
  assert.deepEqual(await controller.rename('Start'), { ok: true });
  assert.equal(controller.state().name, 'Start');
  assert.ok(disk.has('Start.json') && !disk.has('Menu.json'));
  assert.equal((await controller.rename('Other')).ok, false);
  assert.equal((await controller.rename('a/b')).ok, false);
  assert.equal(controller.state().name, 'Start');
  assert.equal(controller.state().dirty, false);
});

test('rename of an unsaved flow only sets the name its first save uses', async () => {
  const { editor, controller, disk } = setup({ files: { 'Other.json': '{}' } });
  assert.equal((await controller.rename('Other')).ok, false);
  assert.deepEqual(await controller.rename('Draft'), { ok: true });
  assert.equal(controller.state().name, 'Draft');
  assert.equal(disk.has('Draft.json'), false);
  editor.addNode('screen', { name: 'Home' });
  await controller.save();
  assert.ok(disk.has('Draft.json'));
});

test('the flows API renames through POST .../rename', async () => {
  const calls = [];
  const api = createFlowsApi(async (url, init) => { calls.push([url, init]); return { ok: true }; });
  await api.rename('A b.json', 'C.json');
  assert.equal(calls[0][0], '/api/flows/A%20b.json/rename');
  assert.equal(calls[0][1].method, 'POST');
  assert.deepEqual(JSON.parse(calls[0][1].body), { to: 'C.json' });
});
