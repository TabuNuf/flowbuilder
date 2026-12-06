import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers/web.js';

const { describeScreen, cssOf } = await import('../web/wireframe/index.js');

const el = (id, type, style = {}, children = [], extra = {}) => ({ id, type, label: id, style, children, ...extra });
const find = (shape, id) => (shape.data?.id === id ? shape : shape.children.map((c) => find(c, id)).find(Boolean));

test('cssOf turns px numbers into lengths and keeps keywords, percents and unitless grow and shrink', () => {
  assert.deepEqual(cssOf({ width: 120, height: 'auto', left: '50%', flexGrow: 1, flexShrink: 0, flexDirection: 'row', marginLeft: -4 }),
    { width: '120px', height: 'auto', left: '50%', flexGrow: '1', flexShrink: '0', flexDirection: 'row', marginLeft: '-4px' });
});

test('a screen draws as nested boxes, each carrying its own flex style and id', () => {
  const root = el('root', 'panel', { flexDirection: 'row', paddingLeft: 8 }, [
    el('a', 'panel', { width: 100, height: 50, flexGrow: 1 }, [el('b', 'button', { position: 'absolute', left: 4, top: 6, width: 40, height: 20 })]),
  ]);
  const shape = describeScreen(root);
  assert.match(shape.cls, /wf-root/);
  assert.deepEqual(shape.style, { flexDirection: 'row', paddingLeft: '8px' });
  const a = find(shape, 'a');
  assert.deepEqual(a.style, { width: '100px', height: '50px', flexGrow: '1' });
  const b = find(a, 'b');
  assert.ok(a.children.includes(b), 'b is nested in a');
  assert.deepEqual(b.style, { position: 'absolute', left: '4px', top: '6px', width: '40px', height: '20px' });
  assert.deepEqual(b.data, { id: 'b', type: 'button' });
});

test('parts sit in a layer before the children, so they draw behind them', () => {
  const shape = describeScreen(el('root', 'panel', {}, [el('p', 'panel', {}, [el('c', 'label')])]));
  const p = find(shape, 'p');
  assert.equal(p.children[0].cls, 'wf-parts');
  assert.equal(p.children[1].data.id, 'c');
  const css = fs.readFileSync(new URL('../web/wireframe/wireframe.css', import.meta.url), 'utf8');
  assert.match(css, /\.wf-parts \{[^}]*position: absolute; inset: 0/);
});

test('a visual element draws nothing, and gets its outline class only when editing', () => {
  const root = el('root', 'panel', {}, [el('g', 'visualElement', {}, [el('c', 'label')])]);
  const plain = find(describeScreen(root), 'g');
  assert.equal(plain.cls, 'wf wf-visualElement');
  assert.ok(!plain.children.some((c) => c.cls === 'wf-parts'));
  assert.equal(find(describeScreen(root, { editing: true }), 'g').cls, 'wf wf-visualElement wf-edit');
});

test('a linked element is marked wf-linked, and shows the link mark only when asked', () => {
  const root = el('root', 'panel', {}, [el('k', 'button', {}, [], { actionId: 'x' })]);
  const k = find(describeScreen(root), 'k');
  assert.match(k.cls, /wf-linked/);
  assert.ok(!JSON.stringify(k).includes('wf-link-mark'));
  assert.ok(JSON.stringify(find(describeScreen(root, { showLinkMark: true }), 'k')).includes('wf-link-mark'));
});

test('a visual element draws its background colour inline, and no other element type is special', () => {
  const root = el('root', 'panel', {}, [el('v', 'visualElement', { backgroundColor: '#ffcc00', width: 10 })]);
  assert.equal(find(describeScreen(root), 'v').style.backgroundColor, '#ffcc00');
});

test('fill, line and text colours are drawn inline over the component, and the line colour reaches its own strokes', () => {
  const root = el('root', 'panel', {}, [el('t', 'toggle', { backgroundColor: '#ffcc00', borderColor: '#aa0000', color: '#00bb00' }), el('p', 'positive', {})]);
  const t = find(describeScreen(root), 't');
  assert.deepEqual([t.style.backgroundColor, t.style.borderColor, t.style.color, t.style['--wf-line']], ['#ffcc00', '#aa0000', '#00bb00', '#aa0000']);
  assert.equal(find(describeScreen(root), 'p').style['--wf-line'], undefined, 'no line colour: the component draws its own');
});

test('a relative element is drawn without offsets', () => {
  const shape = describeScreen(el('root', 'panel', {}, [el('r', 'button', { left: 4, top: 6, width: 40 })]));
  assert.deepEqual(find(shape, 'r').style, { width: '40px' });
});

test('the renderer draws Play state: a toggle off, a checked box, the picked radio, tab and dropdown item, the open list, a slider value, typed text', () => {
  const all = (shape, out = []) => { out.push(shape); shape.children.forEach((c) => all(c, out)); return out; };
  const cls = (shape, id) => all(find(shape, id)).map((s) => s.cls);
  const root = el('r', 'panel', {}, [el('t', 'toggle'), el('c', 'checkbox'), el('g', 'radioGroup'), el('d', 'dropdown'), el('b', 'tabs'), el('s', 'slider'), el('f', 'textField')]);
  const rest = describeScreen(root);
  assert.ok(!cls(rest, 't').includes('wf-pill wf-off'));
  const state = { t: { checked: false }, c: { checked: true }, g: { index: 1 }, d: { open: true, index: 1 }, b: { index: 1 }, s: { value: 70 }, f: { text: 'hey', focus: true } };
  const shape = describeScreen(root, { state });
  assert.ok(cls(shape, 't').includes('wf-pill wf-off'));
  assert.ok(cls(shape, 'c').includes('wf-box wf-on'));
  const radios = all(find(shape, 'g')).filter((s) => /^wf-radio/.test(s.cls)).map((s) => s.cls);
  assert.deepEqual(radios, ['wf-radio', 'wf-radio wf-on', 'wf-radio']);
  assert.match(find(shape, 'd').cls, /wf-open/);
  const menu = all(find(shape, 'd')).find((s) => s.cls === 'wf-menu');
  assert.deepEqual(menu.children.map((s) => s.data.index), [0, 1]);
  assert.equal(all(find(shape, 'd')).find((s) => s.cls === 'wf-text').text, menu.children[1].text, 'the closed row shows the picked item');
  const tabs = all(find(shape, 'b')).filter((s) => /^wf-tab/.test(s.cls)).map((s) => s.cls);
  assert.deepEqual(tabs, ['wf-tab', 'wf-tab wf-on', 'wf-tab']);
  assert.equal(all(find(shape, 's')).find((s) => s.cls === 'wf-knob').style.left, '70%');
  assert.equal(all(find(shape, 'f')).find((s) => /^wf-text/.test(s.cls)).text, 'hey|');
});
