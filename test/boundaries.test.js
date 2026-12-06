import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// The lowest page modules: every editor may import them, and they import no other page module.
const SHARED = ['web/wireframe', 'web/viewport', 'web/colour-field'];
const posix = (p) => p.split(path.sep).join('/');

const IMPORT = /(?:\bimport\s*(?:[^'"()]*?\s*from\s*)?|\bexport\s*[^'"()]*?\s*from\s*|\bimport\s*\(\s*)(['"])([^'"]+)\1/g;

export function importsOf(source) {
  return [...source.matchAll(IMPORT)].map((m) => m[2]);
}

// Tier of a repo-relative path, or null when the path is not governed.
function tierOf(file) {
  if (file.startsWith('src/domain/')) return 'domain';
  if (file.startsWith('src/store/')) return 'store';
  if (file.startsWith('src/server/')) return 'server';
  if (file.startsWith('web/')) return 'web';
  if (file.startsWith('electron/')) return 'electron';
  return null; // src/root.js, bin/, and anything else: composition roots
}

// The module folder of a file: src/<tier>/<module>/ or web/<module>/ (null for a root file).
function moduleOf(file) {
  const parts = file.split('/');
  if (parts[0] === 'src' && parts.length > 3) return parts.slice(0, 3).join('/');
  if (parts[0] === 'web' && parts.length > 2) return parts.slice(0, 2).join('/');
  return null;
}

const ALLOWED_TARGETS = {
  domain: ['domain'],
  store: ['domain', 'store'],
  server: ['domain', 'server'],
  web: ['web', 'domain'],
  electron: ['electron'],
};

// Returns the violations of one file's imports as readable strings.
export function violationsIn(file, specs) {
  const tier = tierOf(file);
  if (!tier) return [];
  const out = [];
  for (const spec of specs) {
    const bad = (why) => out.push(`${file} imports '${spec}': ${why}`);
    if (spec.startsWith('node:')) {
      const name = spec.slice(5).split('/')[0];
      if (tier === 'domain' || tier === 'web') bad(`${tier} may not use node: built-ins`);
      else if (tier === 'store' && !['fs', 'path', 'os'].includes(name)) bad('store may use node:fs, node:path, node:os only');
      continue;
    }
    if (!spec.startsWith('.') && !spec.startsWith('/')) {
      if (!(tier === 'electron' && spec === 'electron')) bad('a bare package import is allowed in electron/ only, and only electron');
      continue;
    }
    let target;
    if (spec.startsWith('/domain/')) target = 'src/domain/' + spec.slice('/domain/'.length);
    else if (spec.startsWith('/')) { bad('absolute path'); continue; }
    else target = posix(path.posix.normalize(path.posix.join(path.posix.dirname(file), spec)));
    if (tier === 'electron' && target === 'src/root.js') continue;
    const targetTier = tierOf(target);
    if (!targetTier || !ALLOWED_TARGETS[tier].includes(targetTier)) {
      bad(`${tier} may not reference ${targetTier || target}`);
      continue;
    }
    const targetModule = moduleOf(target);
    if (targetModule && targetModule !== moduleOf(file) && !/\/index\.js$/.test(target)) {
      bad('other modules are imported through their index.js only');
    }
    // Page modules at the same level never import each other; only the lower-level wireframe, viewport and colour-field modules are shared.
    if (tier === 'web' && targetTier === 'web' && targetModule && moduleOf(file) && targetModule !== moduleOf(file) && !SHARED.includes(targetModule)) {
      bad('page modules do not import each other (only web/wireframe, web/viewport and web/colour-field are shared)');
    }
    if (tier === 'web' && SHARED.includes(moduleOf(file)) && targetTier === 'web' && targetModule !== moduleOf(file)) {
      bad('web/wireframe, web/viewport and web/colour-field are the lowest page modules and import no other');
    }
    if (tier === 'domain' && targetTier === 'domain' && targetModule !== moduleOf(file)) {
      // domain modules reference lower ones only: flow, screens, editor
      const order = ['flow', 'screens', 'editor'];
      const from = order.indexOf(path.posix.basename(moduleOf(file)));
      const to = order.indexOf(path.posix.basename(targetModule));
      if (from >= 0 && to >= from) bad('domain modules may reference lower modules only');
    }
  }
  return out;
}

function walk(dir) {
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) return [];
  return fs.readdirSync(abs, { withFileTypes: true }).flatMap((e) => {
    const rel = posix(path.join(dir, e.name));
    if (e.isDirectory()) return walk(rel);
    return /\.(js|mjs)$/.test(e.name) ? [rel] : [];
  });
}

test('every import in src/, bin/, web/ and electron/ respects the tier table', () => {
  const files = ['src', 'bin', 'web', 'electron'].flatMap(walk);
  const violations = files.flatMap((f) => violationsIn(f, importsOf(fs.readFileSync(path.join(root, f), 'utf8'))));
  assert.deepEqual(violations, []);
});

test('the checker catches forbidden imports', () => {
  const cases = [
    ['src/domain/flow/index.js', "import fs from 'node:fs';"],
    ['src/domain/flow/index.js', "import { x } from '../../store/index.js';"],
    ['src/domain/flow/index.js', "import { x } from '../screens/index.js';"],
    ['src/domain/screens/index.js', "import { x } from '../flow/model.js';"],
    ['src/store/files/index.js', "import { x } from '../../server/index.js';"],
    ['src/server/index.js', "import { x } from '../store/files/index.js';"],
    ['src/server/index.js', "import lodash from 'lodash';"],
    ['web/shell/index.js', "import { x } from '../../src/store/files/index.js';"],
    ['web/shell/index.js', "import fs from 'node:fs';"],
    ['web/shell/index.js', "import { x } from '../flow/inner.js';"],
    ['web/play/index.js', "import { x } from '../screen-editor/index.js';"],
    ['web/wireframe/render.js', "import { x } from '../play/index.js';"],
    ['web/shell/index.js', "const m = await import('electron');"],
    ['electron/main.js', "import { x } from '../src/domain/flow/index.js';"],
    ['electron/main.js', "import { x } from '../src/server/index.js';"],
    ['electron/main.js', "import x from 'express';"],
  ];
  for (const [file, source] of cases) {
    assert.notDeepEqual(violationsIn(file, importsOf(source)), [], `${file}: ${source}`);
  }
});

test('the checker allows the imports the table permits', () => {
  const cases = [
    ['src/domain/screens/index.js', "import { x } from '../flow/index.js';"],
    ['src/store/files/index.js', "import path from 'node:path'; import { x } from '../../domain/flow/index.js';"],
    ['web/shell/index.js', "import { x } from '/domain/flow/index.js'; import './keys.js';"],
    ['web/play/index.js', "import { x } from '../wireframe/index.js'; import { y } from './session.js';"],
    ['web/screen-editor/index.js', "import { x } from '../wireframe/index.js';"],
    ['electron/main.js', "import { app } from 'electron'; import { start } from '../src/root.js'; import path from 'node:path';"],
    ['src/root.js', "import { x } from './server/index.js';"],
  ];
  for (const [file, source] of cases) {
    assert.deepEqual(violationsIn(file, importsOf(source)), [], `${file}: ${source}`);
  }
});
