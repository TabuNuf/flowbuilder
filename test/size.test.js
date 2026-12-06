import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIMIT = 300;
const DIRS = ['src', 'web', 'electron', 'bin'];

function walk(dir) {
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) return [];
  return fs.readdirSync(abs, { withFileTypes: true }).flatMap((e) => {
    const rel = path.posix.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'fonts' ? [] : walk(rel);
    return /\.(js|css|html)$/.test(e.name) ? [rel] : [];
  });
}

// Files at the line, each with its allowed length and the split the next change makes first.
// A file that grows past its entry fails; the split is named in Docs/Architecture.md, Known hubs.
const HUBS = {
  'web/screen-editor/controller.js': 300, // split: clipboard and component drops into a drop module
  'src/domain/flow/index.js': 300, // split: link commands into a links module like areas.js
  'web/flow-editor/controller.js': 300, // split: pointer handling into a pointer module
  'src/domain/screens/index.js': 283, // split: element style and type commands into their own module
};

const lines = (f) => fs.readFileSync(path.join(root, f), 'utf8').split('\n').length - 1;

// A file past its limit is split by job before it grows further.
test(`no source file is over ${LIMIT} lines, or over its own entry`, () => {
  const over = DIRS.flatMap(walk).filter((f) => lines(f) > (HUBS[f] ?? LIMIT));
  assert.deepEqual(over, [], `over its limit: ${over.join(', ')}`);
});

test('every hub entry names a file that exists and is still near the line', () => {
  const stale = Object.keys(HUBS).filter((f) => !fs.existsSync(path.join(root, f)) || lines(f) < LIMIT - 50);
  assert.deepEqual(stale, [], `drop the entry once split: ${stale.join(', ')}`);
});
