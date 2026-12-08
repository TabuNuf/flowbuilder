import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { start } from '../src/root.js';
import { checkFlowFileName } from '../src/domain/flow/index.js';
import { FlowFolder, LibraryStore } from '../src/store/index.js';

let app, port, root, dir;
const saved = process.env.FLOWBUILDER_FLOWS;

before(async () => {
  delete process.env.FLOWBUILDER_FLOWS;
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'flowbuilder-store-'));
  dir = path.join(root, 'Flow Builder'); // does not exist yet: created on first save
  app = await start({ port: 0, flowsDir: dir });
  port = Number(new URL(app.url).port);
});
after(async () => {
  await app.close();
  fs.rmSync(root, { recursive: true, force: true });
  if (saved !== undefined) process.env.FLOWBUILDER_FLOWS = saved;
});

function request(method, urlPath, { body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: urlPath, headers }, (res) => {
      let text = '';
      res.on('data', (c) => (text += c));
      res.on('end', () => resolve({ status: res.statusCode, body: text, headers: res.headers }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

const FLOW = JSON.stringify({ version: 1, flow: { version: 1, nodes: [], links: [] } });

test('the folder does not exist until the first save; an empty list before it', async () => {
  const res = await request('GET', '/api/flows');
  assert.equal(res.status, 200);
  assert.deepEqual(JSON.parse(res.body), []);
  assert.equal(fs.existsSync(dir), false);
});

test('save, list and load a flow', async () => {
  const put = await request('PUT', '/api/flows/Main%20menu.json', { body: FLOW });
  assert.equal(put.status, 200);
  assert.equal(JSON.parse(put.body).name, 'Main menu.json');
  assert.ok(fs.existsSync(path.join(dir, 'Main menu.json')));

  const list = JSON.parse((await request('GET', '/api/flows')).body);
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'Main menu.json');
  assert.ok(!Number.isNaN(Date.parse(list[0].modified)));

  const get = await request('GET', '/api/flows/Main%20menu.json');
  assert.equal(get.status, 200);
  assert.match(get.headers['content-type'], /application\/json/);
  assert.equal(get.body, FLOW);
});

test('saving again replaces the file and leaves no temp file behind', async () => {
  const second = JSON.stringify({ version: 1, flow: { version: 1, nodes: [], links: [], again: true } });
  assert.equal((await request('PUT', '/api/flows/Main%20menu.json', { body: second })).status, 200);
  assert.equal((await request('GET', '/api/flows/Main%20menu.json')).body, second);
  assert.deepEqual(fs.readdirSync(dir), ['Main menu.json']);
});

test('the list shows only flow files', async () => {
  fs.writeFileSync(path.join(dir, 'notes.txt'), 'x');
  fs.writeFileSync(path.join(dir, '.hidden.json'), '{}');
  fs.mkdirSync(path.join(dir, 'sub.json'));
  const names = JSON.parse((await request('GET', '/api/flows')).body).map((f) => f.name);
  assert.deepEqual(names, ['Main menu.json']);
});

test('reading a flow that is not there is a 404', async () => {
  assert.equal((await request('GET', '/api/flows/missing.json')).status, 404);
  assert.equal((await request('GET', '/api/flows/sub.json')).status, 404);
});

const BAD = {
  'a parent segment': '..%2Fx.json',
  'a parent segment, plain': '../x.json',
  'a nested parent': 'a%2F..%2F..%2Fx.json',
  'an absolute path': '%2Fetc%2Fpasswd.json',
  'a drive path': 'C%3A%5Cx.json',
  'a hidden name': '.secret.json',
  'a folder': 'sub%2Fx.json',
  'a backslash': 'a%5Cb.json',
  'a reserved character': 'a%3Fb.json',
  'a Windows reserved name': 'CON.json',
  'a reserved name in lower case': 'nul.json',
  'a numbered reserved name': 'COM1.json',
  'a printer name': 'LPT1.json',
  'a reserved name with a second extension': 'aux.backup.json',
  'a wrong extension': 'x.txt',
  'no extension': 'x',
  'a dot name': '.json',
  'a trailing dot': 'x..json',
};

for (const [what, name] of Object.entries(BAD)) {
  test(`refuses ${what} on read and on write`, async () => {
    const get = await request('GET', `/api/flows/${name}`);
    assert.ok([400, 404].includes(get.status), `GET ${name} gave ${get.status}`);
    assert.notEqual(get.status, 200);
    const put = await request('PUT', `/api/flows/${name}`, { body: FLOW });
    assert.ok([400, 404].includes(put.status), `PUT ${name} gave ${put.status}`);
    assert.equal(fs.existsSync(path.join(root, 'x.json')), false);
    assert.equal(fs.existsSync(path.join(root, 'x.txt')), false);
  });
}

test('a name the domain refuses answers 400 with a reason', async () => {
  for (const name of ['%2Fetc%2Fpasswd.json', '.secret.json', 'CON.json', 'a%5Cb.json', 'x.txt', 'a%2F..%2Fx.json']) {
    const res = await request('PUT', `/api/flows/${name}`, { body: FLOW });
    assert.equal(res.status, 400, name);
    assert.ok(res.body.length > 5);
  }
});

test('a link inside the folder that leads outside is refused by the second check', async () => {
  const outside = path.join(root, 'outside.json');
  fs.writeFileSync(outside, '{"secret":true}');
  try {
    fs.symlinkSync(outside, path.join(dir, 'link.json'));
  } catch {
    return; // a platform without symlink rights
  }
  const get = await request('GET', '/api/flows/link.json');
  assert.equal(get.status, 400);
  assert.ok(!get.body.includes('secret'));
  const put = await request('PUT', '/api/flows/link.json', { body: FLOW });
  assert.equal(put.status, 400);
  assert.equal(fs.readFileSync(outside, 'utf8'), '{"secret":true}');
});

test('a body that is not a JSON object is refused and nothing is written', async () => {
  assert.equal((await request('PUT', '/api/flows/bad.json', { body: 'not json' })).status, 400);
  assert.equal((await request('PUT', '/api/flows/bad.json', { body: '[1]' })).status, 400);
  assert.equal(fs.existsSync(path.join(dir, 'bad.json')), false);
});

test('a write with a foreign Origin or Host is refused', async () => {
  const origin = await request('PUT', '/api/flows/x.json', { body: FLOW, headers: { Origin: 'http://evil.example' } });
  assert.equal(origin.status, 403);
  const host = await request('PUT', '/api/flows/x.json', { body: FLOW, headers: { Host: 'evil.example' } });
  assert.equal(host.status, 403);
  assert.equal(fs.existsSync(path.join(dir, 'x.json')), false);
});

test('other methods on the API are refused', async () => {
  assert.equal((await request('DELETE', '/api/flows/Main%20menu.json')).status, 405);
  assert.equal((await request('PUT', '/api/flows', { body: FLOW })).status, 405);
  assert.ok(fs.existsSync(path.join(dir, 'Main menu.json')));
});

test('FLOWBUILDER_FLOWS overrides the folder the caller names', async () => {
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'flowbuilder-env-'));
  process.env.FLOWBUILDER_FLOWS = other;
  const second = await start({ port: 0, flowsDir: path.join(root, 'ignored') });
  delete process.env.FLOWBUILDER_FLOWS;
  try {
    const p = Number(new URL(second.url).port);
    await new Promise((resolve) => {
      const req = http.request({ host: '127.0.0.1', port: p, method: 'PUT', path: '/api/flows/env.json' }, (res) => { res.resume(); res.on('end', resolve); });
      req.end(FLOW);
    });
    assert.ok(fs.existsSync(path.join(other, 'env.json')));
    assert.equal(fs.existsSync(path.join(root, 'ignored')), false);
  } finally {
    await second.close();
    fs.rmSync(other, { recursive: true, force: true });
  }
});

test('the pure name check accepts ordinary names and refuses the rest', () => {
  for (const ok of ['Main menu.json', 'a.json', 'v2 (final).json', 'Ünïcode.json', 'a.b.json', 'console.json', 'com10.json']) {
    assert.equal(checkFlowFileName(ok).ok, true, ok);
  }
  for (const bad of ['', '../x.json', '/x.json', 'a/b.json', '.x.json', 'a\\b.json', 'a:b.json', 'a"b.json', 'a|b.json', 'a*b.json', 'a<b.json', 'a>b.json', 'a?b.json', 'CON.json', 'Con.json', 'nul.json', 'PRN.json', 'AUX.json', 'COM1.json', 'LPT9.json', 'x.txt', 'x.JSON', 'x', '.json', 'a .json', 'a\u0000.json', 'x'.repeat(130) + '.json', 42, null]) {
    assert.equal(checkFlowFileName(bad).ok, false, String(bad));
  }
});

test('FlowFolder resolves with its own check even when called directly', async () => {
  const folder = new FlowFolder(dir);
  await assert.rejects(() => folder.read('../outside.json'), { code: 'bad-name' });
  await assert.rejects(() => folder.write('/tmp/x.json', '{}'), { code: 'bad-name' });
  await assert.rejects(() => folder.read('nope.json'), { code: 'not-found' });
});

test('rename moves a flow file, refuses a used, missing or bad name, and is checked like a write', async () => {
  const rn = (from, to, opts = {}) => request('POST', `/api/flows/${encodeURIComponent(from)}/rename`, { body: JSON.stringify({ to }), ...opts });
  await request('PUT', '/api/flows/Ren%20a.json', { body: FLOW });
  await request('PUT', '/api/flows/Ren%20b.json', { body: FLOW });
  assert.equal((await rn('Ren a.json', 'Ren b.json')).status, 409);
  assert.equal((await rn('Nope.json', 'Ren c.json')).status, 404);
  assert.equal((await rn('Ren a.json', 'bad?.json')).status, 400);
  assert.equal((await rn('Ren a.json', 'Ren c.json', { headers: { Origin: 'http://evil.example' } })).status, 403);
  assert.equal((await request('POST', '/api/flows/Ren%20a.json/rename', { body: '{}' })).status, 400);
  assert.equal((await rn('Ren a.json', 'Ren c.json')).status, 200);
  assert.ok(fs.existsSync(path.join(dir, 'Ren c.json')) && !fs.existsSync(path.join(dir, 'Ren a.json')));
  assert.equal((await rn('Ren c.json', 'REN C.json')).status, 200);
});

test('settings: GET gives System when nothing is stored, PUT round trips Light', async () => {
  assert.deepEqual(JSON.parse((await request('GET', '/api/settings')).body), { appearance: 'system', layersDock: 'left' });
  const put = await request('PUT', '/api/settings', { body: JSON.stringify({ appearance: 'light', layersDock: 'left' }), headers: { 'Content-Type': 'application/json' } });
  assert.equal(put.status, 200);
  assert.deepEqual(JSON.parse((await request('GET', '/api/settings')).body), { appearance: 'light', layersDock: 'left' });
  assert.ok(fs.existsSync(path.join(dir, '.flowbuilder-settings.json')));
});

test('settings: a bad value or a bad body falls back to System, unknown keys are dropped', async () => {
  const put = (body) => request('PUT', '/api/settings', { body, headers: { 'Content-Type': 'application/json' } });
  assert.deepEqual(JSON.parse((await put('{"appearance":"purple","extra":1}')).body), { appearance: 'system', layersDock: 'left' });
  assert.deepEqual(JSON.parse((await put('not json')).body), { appearance: 'system', layersDock: 'left' });
  await put('{"appearance":"dark"}');
  assert.deepEqual(JSON.parse((await put('{"appearance":42}')).body), { appearance: 'system', layersDock: 'left' });
});

test('settings: a foreign Origin cannot write them', async () => {
  const res = await request('PUT', '/api/settings', { body: '{"appearance":"dark"}', headers: { Origin: 'http://evil.example' } });
  assert.equal(res.status, 403);
});

test('settings: the settings file is never listed as a flow', async () => {
  await request('PUT', '/api/settings', { body: '{"appearance":"dark"}', headers: { 'Content-Type': 'application/json' } });
  assert.ok(fs.existsSync(path.join(dir, '.flowbuilder-settings.json')));
  assert.ok(!(await new FlowFolder(dir).list()).some((f) => f.name.includes('settings')));
});

test('settings: layersDock keeps left or right, defaults to left, and survives a PUT round trip', async () => {
  const { cleanSettings } = await import('../src/store/settings.js');
  assert.equal(cleanSettings({ layersDock: 'right' }).layersDock, 'right');
  assert.equal(cleanSettings({ layersDock: 'left' }).layersDock, 'left');
  assert.equal(cleanSettings({ layersDock: 'top' }).layersDock, 'left');
  assert.equal(cleanSettings(null).layersDock, 'left');
  const put = await request('PUT', '/api/settings', { body: '{"appearance":"dark","layersDock":"right"}', headers: { 'Content-Type': 'application/json' } });
  assert.deepEqual(JSON.parse(put.body), { appearance: 'dark', layersDock: 'right' });
});

const LIB = '.flowbuilder-library.json';
const put = (body, headers = { 'Content-Type': 'application/json' }) => request('PUT', '/api/library', { body: typeof body === 'string' ? body : JSON.stringify(body), headers });

test('library: reads as no standards when the file is missing or unreadable', async () => {
  const lone = fs.mkdtempSync(path.join(root, 'lib-'));
  const store = new LibraryStore(lone);
  assert.deepEqual(await store.read(), { standards: {} });
  fs.writeFileSync(path.join(lone, LIB), 'not json');
  assert.deepEqual(await store.read(), { standards: {} });
});

test('library: a write reads back, and a bad entry is dropped while the rest is kept', async () => {
  const lone = fs.mkdtempSync(path.join(root, 'lib-'));
  const store = new LibraryStore(lone);
  const kept = await store.write({ standards: { button: { width: '120px', label: 'Go' }, label: { width: 'wide' }, nope: {} } });
  assert.deepEqual(Object.keys(kept.standards), ['button']);
  assert.deepEqual(await store.read(), kept);
  assert.equal(kept.standards.button.label, 'Go');
  assert.deepEqual(fs.readdirSync(lone), [LIB]); // no temp file left
});

test('library: over HTTP, GET and PUT round trip, a bad body is refused and the file is never listed as a flow', async () => {
  assert.deepEqual(JSON.parse((await request('GET', '/api/library')).body), { standards: {} });
  const res = await put({ standards: { button: { label: 'Go' }, bogus: 1 } });
  assert.equal(res.status, 200);
  const kept = { standards: { button: { label: 'Go' } } };
  assert.deepEqual(JSON.parse(res.body), kept);
  assert.deepEqual(JSON.parse((await request('GET', '/api/library')).body), kept);
  assert.equal((await put('not json')).status, 400);
  assert.deepEqual(JSON.parse((await request('GET', '/api/library')).body), kept);
  assert.ok(fs.existsSync(path.join(dir, LIB)));
  assert.ok(!(await new FlowFolder(dir).list()).some((f) => f.name.includes('library')));
});
