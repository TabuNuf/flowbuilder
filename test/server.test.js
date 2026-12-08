import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import { start } from '../src/root.js';

let app;
let port;

before(async () => {
  app = await start({ port: 0, flowsDir: os.tmpdir() });
  port = Number(new URL(app.url).port);
});
after(() => app.close());

function request(method, path, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path, headers }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('listens on 127.0.0.1 on a free port', () => {
  assert.match(app.url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
  assert.ok(port > 0);
});

test('serves the page at /', async () => {
  const res = await request('GET', '/');
  assert.equal(res.status, 200);
  assert.match(res.body, /Flow Builder/);
});

test('serves the bundled handwriting font as font/ttf', async () => {
  const res = await new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: '/fonts/PatrickHand-Regular.ttf' }, (r) => { r.resume(); resolve(r); }).on('error', reject);
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['content-type'], 'font/ttf');
});

test('refuses path traversal and unknown files', async () => {
  assert.equal((await request('GET', '/nope.html')).status, 404);
  assert.equal((await request('GET', '/..%2fpackage.json')).status, 404);
  assert.equal((await request('GET', '/domain/..%2f..%2fpackage.json')).status, 404);
});

test('a write with a foreign Host is refused', async () => {
  const res = await request('POST', '/x', { Host: 'evil.example' });
  assert.equal(res.status, 403);
});

test('a write with a foreign Origin is refused', async () => {
  const res = await request('POST', '/x', { Host: `127.0.0.1:${port}`, Origin: 'http://evil.example' });
  assert.equal(res.status, 403);
});

test('a write from the server own origin passes the guard', async () => {
  const host = `localhost:${port}`;
  assert.notEqual((await request('POST', '/x', { Host: host, Origin: `http://${host}` })).status, 403);
  assert.notEqual((await request('POST', '/x', { Host: host })).status, 403);
});

test('defaultFlowsDir puts Flow Builder inside the given Documents folder', async () => {
  const { defaultFlowsDir } = await import('../src/root.js');
  const path = await import('node:path');
  assert.equal(defaultFlowsDir('/docs'), path.join('/docs', 'Flow Builder'));
  assert.equal(path.basename(defaultFlowsDir()), 'Flow Builder');
});

test('the library API: GET answers, a foreign Origin cannot write, an oversize body is refused', async () => {
  assert.equal((await request('GET', '/api/library')).status, 200);
  assert.equal((await request('PUT', '/api/library', { Origin: 'http://evil.example' })).status, 403);
  const big = await new Promise((resolve) => {
    const req = http.request({ host: '127.0.0.1', port, method: 'PUT', path: '/api/library' }, (res) => resolve(res.statusCode));
    req.on('error', () => resolve('cut')); // the server may cut the connection before it answers
    req.end('x'.repeat(1024 * 1024 + 1));
  });
  assert.ok(big === 413 || big === 'cut');
});
