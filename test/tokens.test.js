import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMod } from '../web/shell/keys.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const NAMED = 'red|green|blue|white|black|gray|grey|orange|yellow|purple|pink|brown|cyan|magenta|navy|teal|silver|gold|lime';
const LITERALS = [
  /(?<![\w&])#[0-9a-fA-F]{3,8}\b/,
  /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/,
  new RegExp(`\\b(?:color|background(?:-color)?|border(?:-[a-z]+)*|fill|stroke|outline(?:-color)?)\\s*:[^;}{]*\\b(?:${NAMED})\\b`, 'i'),
];

// Removes the token blocks (only tokens.css may hold them), then reports literal colours left.
export function colourLiterals(file, source) {
  let text = source;
  if (file.endsWith('tokens.css')) {
    text = text.replace(/\/\* tokens:begin[^*]*\*\/[\s\S]*?\/\* tokens:end \*\//g, '');
  }
  return LITERALS.filter((re) => re.test(text)).map((re) => `${file}: literal colour (${re})`);
}

function walk(dir) {
  const abs = path.join(root, dir);
  return fs.readdirSync(abs, { withFileTypes: true }).flatMap((e) => {
    const rel = path.posix.join(dir, e.name);
    if (e.isDirectory()) return walk(rel);
    return /\.(css|html|js|svg)$/.test(e.name) ? [rel] : [];
  });
}

test('web/ has no literal colour outside the token blocks', () => {
  const found = walk('web').flatMap((f) => colourLiterals(f, fs.readFileSync(path.join(root, f), 'utf8')));
  assert.deepEqual(found, []);
});

test('the colour check catches literals and allows token blocks', () => {
  assert.notDeepEqual(colourLiterals('web/a.css', 'a { color: #fff; }'), []);
  assert.notDeepEqual(colourLiterals('web/a.css', 'a { border: 1px solid rgb(1, 2, 3); }'), []);
  assert.notDeepEqual(colourLiterals('web/a.css', 'a { background: white; }'), []);
  assert.notDeepEqual(colourLiterals('web/a.js', "el.style.fill = 'x'; const c = 'hsl(0 0% 50%)';"), []);
  assert.notDeepEqual(colourLiterals('web/tokens.css', ':root { --a: #fff; }'), []);
  assert.deepEqual(colourLiterals('web/a.css', 'a { color: var(--text); background: transparent; }'), []);
  assert.deepEqual(
    colourLiterals('web/tokens.css', '/* tokens:begin palette */\n:root { --a: #fff; }\n/* tokens:end */\n'),
    [],
  );
});

test('isMod reads Cmd on macOS and Ctrl elsewhere', () => {
  assert.equal(isMod({ metaKey: true, ctrlKey: false }, 'MacIntel'), true);
  assert.equal(isMod({ metaKey: false, ctrlKey: true }, 'MacIntel'), false);
  assert.equal(isMod({ metaKey: false, ctrlKey: true }, 'Win32'), true);
  assert.equal(isMod({ metaKey: true, ctrlKey: false }, 'Win32'), false);
});

test('only web/shell/keys.js reads metaKey or ctrlKey', () => {
  const offenders = walk('web').filter(
    (f) => f !== 'web/shell/keys.js' && /\b(?:metaKey|ctrlKey)\b/.test(fs.readFileSync(path.join(root, f), 'utf8')),
  );
  assert.deepEqual(offenders, []);
});

test('wireframes write in the handwriting font and the chrome takes the paper tones', () => {
  const wf = fs.readFileSync(path.join(root, 'web/wireframe/wireframe.css'), 'utf8');
  assert.match(wf, /\.wf \{[^}]*font: [^;]*var\(--hand\)/);
  assert.doesNotMatch(wf, /system-ui|font-weight/);
  assert.doesNotMatch(wf, /background: var\(--accent\)/);
  const tokens = fs.readFileSync(path.join(root, 'web/tokens.css'), 'utf8');
  const roles = tokens.slice(tokens.indexOf('tokens:begin roles'));
  for (const role of ['--bg', '--surface', '--surface-raised', '--border', '--text', '--wire-stroke', '--wire-fill']) {
    const uses = [...roles.matchAll(new RegExp(`\\s${role}: var\\(--([a-z]+)-`, 'g'))].map((m) => m[1]);
    assert.equal(uses.length, 3, role);
    assert.ok(uses.every((family) => family !== 'grey'), `${role} still reads a grey: ${uses}`);
  }
});

test('positive and negative buttons are drawn from their own fill and line tokens, set in light and dark, with the line colour over the strokes', () => {
  const wf = fs.readFileSync(path.join(root, 'web/wireframe/wireframe.css'), 'utf8');
  assert.match(wf, /\.wf-positive \{[^}]*background: var\(--wf-positive-fill\)[^}]*border-color: var\(--wf-positive-line\)/);
  assert.match(wf, /\.wf-negative \{[^}]*background: var\(--wf-negative-fill\)[^}]*border-color: var\(--wf-negative-line\)/);
  assert.match(wf, /\.wf-pill \{[^}]*var\(--wf-line, var\(--wire-stroke\)\)/);
  const tokens = fs.readFileSync(path.join(root, 'web/tokens.css'), 'utf8');
  for (const token of ['--wf-positive-fill', '--wf-positive-line', '--wf-negative-fill', '--wf-negative-line']) {
    assert.equal([...tokens.matchAll(new RegExp(`\\s${token}: var\\(--`, 'g'))].length, 3, token);
  }
});
