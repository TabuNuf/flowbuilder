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

// A file past the limit is split by job before it grows further.
test(`no source file is over ${LIMIT} lines`, () => {
  const over = DIRS.flatMap(walk).filter((f) => fs.readFileSync(path.join(root, f), 'utf8').split('\n').length - 1 > LIMIT);
  assert.deepEqual(over, [], `over ${LIMIT} lines: ${over.join(', ')}`);
});
