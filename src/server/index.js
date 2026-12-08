// HTTP server on 127.0.0.1: serves web/ at / and the domain at /domain/, the flow files API at /api/flows, the settings API at /api/settings, the library API at /api/library, guards writes.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { handleFlows } from './flows.js';
import { handleSettings } from './settings.js';
import { handleLibrary } from './library.js';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
};

// `flows` is the flow folder (list, read, write) and `settings` and `library` the settings and library stores, all passed in by the root.
export function createServer({ webDir, domainDir, flows, settings, library }) {
  let port = 0;

  // Blocks cross-site and DNS-rebinding writes: Host and Origin must be this server.
  function writeAllowed(req) {
    const hosts = [`localhost:${port}`, `127.0.0.1:${port}`];
    const host = req.headers.host;
    if (!hosts.includes(host)) return false;
    const origin = req.headers.origin;
    return origin === undefined || origin === `http://${host}`;
  }

  async function serveFile(res, root, rel) {
    const target = path.resolve(root, '.' + path.sep + rel);
    if (target !== root && !target.startsWith(root + path.sep)) return send(res, 404, 'Not found');
    try {
      let file = target;
      if ((await fs.stat(file)).isDirectory()) file = path.join(file, 'index.html');
      const body = await fs.readFile(file);
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      send(res, 404, 'Not found');
    }
  }

  function send(res, status, text) {
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(text);
  }

  async function handle(req, res) {
    const isRead = req.method === 'GET' || req.method === 'HEAD';
    if (!isRead && !writeAllowed(req)) return send(res, 403, 'Forbidden');
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
      return send(res, 400, 'Bad request');
    }
    if (await handleSettings(req, res, pathname, settings, send)) return;
    if (await handleLibrary(req, res, pathname, library, send)) return;
    if (await handleFlows(req, res, pathname, flows, send)) return;
    if (!isRead) return send(res, 404, 'Not found');
    if (pathname.startsWith('/domain/')) return serveFile(res, domainDir, pathname.slice('/domain/'.length));
    return serveFile(res, webDir, pathname.slice(1));
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch(() => send(res, 500, 'Server error'));
  });

  return {
    listen(wantedPort) {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(wantedPort, '127.0.0.1', () => {
          port = server.address().port;
          resolve({
            url: `http://127.0.0.1:${port}/`,
            close: () => new Promise((done) => { server.closeAllConnections(); server.close(() => done()); }),
          });
        });
      });
    },
  };
}
