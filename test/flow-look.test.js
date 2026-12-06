import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/web.js';

// A bare-bones document: enough to build the toolbar and the canvas and read them back.
function fakeDocument() {
  const make = (tag) => {
    const el = { tag, children: [], attrs: {}, listeners: {}, className: '', textContent: '' };
    el.append = (...kids) => { el.children.push(...kids); };
    el.replaceChildren = (...kids) => { el.children = kids; };
    el.setAttribute = (k, v) => { el.attrs[k] = v; if (k === 'class') el.className = v; };
    el.addEventListener = (type, fn) => { el.listeners[type] = fn; };
    return el;
  };
  return { createElement: make, createElementNS: (ns, tag) => make(tag) };
}
const find = (el, test) => {
  const out = [];
  (function walk(e) { if (test(e)) out.push(e); e.children.forEach(walk); })(el);
  return out;
};

async function withDocument(fn) {
  const real = globalThis.document;
  globalThis.document = fakeDocument();
  try { return await fn(); } finally { globalThis.document = real; }
}

const snap = (selectionId) => ({
  view: { x: 30, y: 40, k: 2 },
  nodes: [
    { id: 's1', type: 'screen', name: 'Main', x: 0, y: 0 },
    { id: 'a2', type: 'action', name: 'Go', x: 200, y: 0 },
    { id: 'c3', type: 'condition', name: 'Dev', condition: 'Dev', x: 400, y: 0 },
  ],
  links: [],
  selection: selectionId ? { kind: 'node', id: selectionId } : null,
  startScreenId: 's1',
  draft: null,
});

test('the toolbar is one column under the grip: six icon buttons, a separator, then the two switches', async () => {
  await withDocument(async () => {
    const { createToolbar } = await import('../web/flow-editor/chrome.js');
    const clicks = [];
    const bar = createToolbar({ onAdd: (t) => clicks.push(t), onArea: () => clicks.push('area'), onFit: () => clicks.push('fit'), onSwitch: (n) => clicks.push(n) });
    assert.equal(bar.children[0].className, 'flow-toolbar-grip');
    const tools = bar.children.filter((c) => c.tag === 'button');
    assert.deepEqual(tools.map((b) => b.attrs['aria-label']), ['Add screen', 'Add action', 'Add condition', 'Add note', 'Draw an area', 'Fit view', 'Hide actions', 'Animate links']);
    assert.deepEqual(tools.map((b) => b.title), ['Add screen (S)', 'Add action (A)', 'Add condition (C)', 'Add note (N)', 'Draw an area (R)', 'Fit view (F)', 'Hide actions (H)', 'Animate links']);
    assert.deepEqual(tools.map((b) => b.children[0].attrs['data-shape']), ['rect', 'circle', 'diamond', 'note', 'area', 'fit', 'hide', 'animate']);
    assert.ok(tools.every((b) => b.children.length === 1 && b.children[0].className === 'shape-icon' && b.children[0].attrs.width === '16'), 'icons only');
    assert.equal(bar.children.indexOf(bar.children.find((c) => c.attrs.role === 'separator')), 7, 'the separator sits before the switches');
    tools.forEach((b) => b.listeners.click());
    assert.deepEqual(clicks, ['screen', 'action', 'condition', 'note', 'area', 'fit', 'hideActions', 'animate']);
  });
});

test('the switches show aria-pressed from the state given to sync: Hide off and Animate on to start', async () => {
  await withDocument(async () => {
    const { createToolbar } = await import('../web/flow-editor/chrome.js');
    const bar = createToolbar({ onAdd() {}, onArea() {}, onFit() {} });
    const pressed = () => ['hideActions', 'animate'].map((k) => bar.children.find((c) => c.attrs?.['data-tool'] === k).attrs['aria-pressed']);
    assert.deepEqual(pressed(), ['false', 'true']);
    bar.sync({ hideActions: true, animate: false });
    assert.deepEqual(pressed(), ['true', 'false']);
  });
});

test('the dotted paper sits inside the world group, under everything, and moves with its transform', async () => {
  await withDocument(async () => {
    const { createCanvas } = await import('../web/flow-editor/render.js');
    const canvas = createCanvas();
    canvas.draw(snap(null));
    const world = find(canvas.svg, (e) => e.className === 'world')[0];
    assert.equal(world.attrs.transform, 'translate(30 40) scale(2)');
    assert.equal(world.children[0].className, 'paper');
    assert.equal(world.children[0].attrs.fill, 'url(#flow-dots)');
    const pattern = find(canvas.svg, (e) => e.tag === 'pattern')[0];
    assert.equal(pattern.attrs.id, 'flow-dots');
    assert.equal(pattern.attrs.width, '20');
    assert.equal(find(pattern, (e) => e.className === 'paper-dot').length, 1);
    canvas.draw(snap(null));
    assert.equal(find(world, (e) => e.className === 'paper').length, 1, 'redrawing keeps one paper');
  });
});

test('only the selected node gets a dashed outline, a few pixels outside its shape', async () => {
  await withDocument(async () => {
    const { createCanvas, OUTLINE_GAP } = await import('../web/flow-editor/render.js');
    const canvas = createCanvas();
    canvas.draw(snap(null));
    assert.equal(find(canvas.svg, (e) => e.className === 'outline').length, 0);
    for (const [id, tag] of [['s1', 'rect'], ['a2', 'circle'], ['c3', 'polygon']]) {
      canvas.draw(snap(id));
      const outlines = find(canvas.svg, (e) => e.className === 'outline');
      assert.equal(outlines.length, 1, id);
      assert.equal(outlines[0].tag, tag);
      const group = find(canvas.svg, (e) => e.attrs['data-id'] === id)[0];
      const shapeEl = group.children.find((e) => e.className === 'shape');
      if (tag === 'rect') assert.equal(Number(outlines[0].attrs.width), Number(shapeEl.attrs.width) + 2 * OUTLINE_GAP);
      if (tag === 'circle') assert.equal(Number(outlines[0].attrs.r), Number(shapeEl.attrs.r) + OUTLINE_GAP);
    }
    assert.equal(OUTLINE_GAP, 4);
  });
});

test('the stylesheet dashes the outline in the accent and drops the thick selected border', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = (await readFile(new URL('../web/styles.css', import.meta.url), 'utf8')) + (await readFile(new URL('../web/flow-editor/flow-editor.css', import.meta.url), 'utf8'));
  assert.match(css, /\.node \.outline \{[^}]*stroke: var\(--accent\)[^}]*stroke-dasharray/);
  assert.doesNotMatch(css, /\.node\.selected \.shape \{[^}]*stroke-width/);
  assert.match(css, /\.paper-dot \{ fill: var\(--[a-z-]+\)/);
});

test('the canvas is marker on paper: darker hover, accent selection, system-font labels', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = (await readFile(new URL('../web/styles.css', import.meta.url), 'utf8')) + (await readFile(new URL('../web/flow-editor/flow-editor.css', import.meta.url), 'utf8'));
  const tokens = await readFile(new URL('../web/tokens.css', import.meta.url), 'utf8');
  assert.match(css, /@font-face \{[^}]*'Patrick Hand'[^}]*\/fonts\/PatrickHand-Regular\.ttf/);
  assert.match(css, /\.node:hover \.shape \{ stroke: var\(--node-line-hover, var\(--marker-strong\)\)/);
  assert.match(css, /\.link:hover \.line \{ stroke: var\(--marker-strong\)/);
  assert.match(css, /\.node\.selected \.shape \{ stroke: var\(--accent\)/);
  for (const sel of ['\\.node text', '\\.link-label', '\\.area \\.area-name']) {
    assert.match(css, new RegExp(`${sel} \\{[^}]*font: [^;]*var\\(--flow-font\\)`), sel);
  }
  assert.match(css, /\.flow-canvas-wrap \{[^}]*background: var\(--paper\)/);
  for (const role of ['--paper', '--marker', '--marker-strong']) {
    assert.equal(tokens.match(new RegExp(`\\s${role}:`, 'g'))?.length, 3, role);
  }
});

test('a both-ways link has an arrowhead at each end, and line and weight show as dash pattern and class', async () => {
  await withDocument(async () => {
    const { createCanvas } = await import('../web/flow-editor/render.js');
    const canvas = createCanvas();
    const nodes = [{ id: 's1', type: 'screen', name: 'A', x: 0, y: 0 }, { id: 's2', type: 'screen', name: 'B', x: 300, y: 0 }];
    const line = (link) => {
      canvas.draw({ ...snap(null), nodes, links: [{ id: 'l1', from: 's1', to: 's2', ...link }] });
      const g = find(canvas.svg, (e) => e.className.startsWith('link'))[0];
      return { g, path: find(g, (e) => e.className === 'line')[0] };
    };
    const plain = line({}).path.attrs;
    assert.ok(plain['marker-end'] && !plain['marker-start'] && !plain['stroke-dasharray']);
    const both = line({ both: true }).path.attrs;
    assert.equal(both['marker-start'], both['marker-end']);
    assert.equal(line({ line: 'dashed' }).path.attrs['stroke-dasharray'], '8 4');
    assert.equal(line({ line: 'dotted' }).path.attrs['stroke-dasharray'], '2 4');
    assert.match(line({ weight: 'bold' }).g.className, /\bbold\b/);
  });
});

test('"Start" is drawn left of the start triangle on the node middle line, outside the node, anchored at its end', async () => {
  await withDocument(async () => {
    const { createCanvas } = await import('../web/flow-editor/render.js');
    const canvas = createCanvas();
    canvas.draw(snap(null));
    const label = find(canvas.svg, (e) => e.textContent === 'Start')[0];
    const marker = find(canvas.svg, (e) => e.className === 'node-start-marker' || /start-marker/.test(e.className))[0];
    assert.equal(label.attrs['text-anchor'], 'end');
    assert.equal(label.attrs.y, '0', 'the node middle line');
    const tipX = Number(/M(-?\d+) /.exec(marker.attrs.d)[1]);
    assert.ok(Number(label.attrs.x) < tipX, 'left of the triangle');
    const node = find(canvas.svg, (e) => e.attrs['data-id'] === 's1')[0];
    assert.ok(node);
  });
});

test('a too-wide word shrinks the label font one px at a time and breaks only at 12 px', async () => {
  const { wrapLabel } = await import('../web/flow-editor/label.js');
  const half = (t, size = 17) => t.length * size * 0.5;
  const fit = wrapLabel('Settings', 64, 2, half);
  assert.deepEqual([fit.lines, fit.size], [['Settings'], 16]);
  const big = wrapLabel('Supercalifragilistic', 64, 4, half);
  assert.equal(big.size, 12);
  assert.ok(big.lines.length > 1);
  assert.equal(wrapLabel('Go on', 200, 2, half).size, 17);
});

test('a screen node is drawn with a header bar and a footer bar and its label inside the middle band', async () => {
  await withDocument(async () => {
    const { createCanvas } = await import('../web/flow-editor/render.js');
    const { labelBox, bandHeight } = await import('../web/flow-editor/label.js');
    const canvas = createCanvas();
    canvas.draw(snap(null));
    const screen = find(canvas.svg, (e) => e.attrs['data-id'] === 's1')[0];
    assert.equal(screen.children.filter((e) => e.className === 'shape').length, 1);
    assert.equal(screen.children.filter((e) => e.className === 'screen-band').length, 2);
    assert.equal(screen.children.filter((e) => e.className === 'screen-rule').length, 2);
    const action = find(canvas.svg, (e) => e.attrs['data-id'] === 'a2')[0];
    assert.equal(find(action, (e) => /screen-/.test(e.className)).length, 0, 'action shapes are unchanged');
    assert.ok(Math.abs(bandHeight(64) - 8.96) < 1e-9); // 14 % clamped to 8..18
    assert.equal(bandHeight(40), 8);
    assert.equal(bandHeight(400), 18);
    assert.ok(labelBox('screen', 80, 60).lines < Math.floor((120 - 8) / 20), 'the bands take lines off');
  });
});

test('a note is a sticky note with a folded corner and left-aligned lines from a top-left padding', async () => {
  await withDocument(async () => {
    const { createCanvas } = await import('../web/flow-editor/render.js');
    const canvas = createCanvas();
    const note = { id: 'n1', type: 'note', name: 'First\nSecond', x: 100, y: 50, w: 160, h: 96 };
    canvas.draw({ ...snap(null), nodes: [note] });
    const g = find(canvas.svg, (e) => e.attrs['data-id'] === 'n1')[0];
    assert.match(g.className, /node-note/);
    assert.equal(g.children.find((e) => e.className === 'shape').tag, 'path');
    assert.equal(g.children.filter((e) => e.className === 'note-fold').length, 1);
    const lines = g.children.filter((e) => e.className === 'note-text');
    assert.deepEqual(lines.map((l) => l.textContent), ['First', 'Second']);
    assert.equal(lines[0].attrs.x, '28', 'left edge 20 plus 8');
    assert.equal(Number(lines[1].attrs.y) - Number(lines[0].attrs.y), 20);
    assert.equal(Number(lines[0].attrs.y), 2 + 8 + 10, 'top edge plus padding plus half a line');
  });
});

test('a note link is dotted, has no arrowhead and no animation, even when its style says otherwise', async () => {
  await withDocument(async () => {
    const { createCanvas } = await import('../web/flow-editor/render.js');
    const canvas = createCanvas();
    const nodes = [{ id: 'n1', type: 'note', name: 'Hint', x: 0, y: 0 }, { id: 's1', type: 'screen', name: 'A', x: 300, y: 0 }];
    canvas.draw({ ...snap(null), nodes, links: [{ id: 'l1', from: 'n1', to: 's1', note: true, line: 'solid', both: true }] });
    const path = find(canvas.svg, (e) => e.className === 'line')[0];
    assert.equal(path.attrs['stroke-dasharray'], '2 4');
    assert.ok(!path.attrs['marker-end'] && !path.attrs['marker-start']);
  });
});

test('the note colour is a token in light and dark', async () => {
  const { readFile } = await import('node:fs/promises');
  const tokens = await readFile(new URL('../web/tokens.css', import.meta.url), 'utf8');
  assert.equal(tokens.match(/\s--flow-note: var\(--yellow-/g)?.length, 3);
  const css = await readFile(new URL('../web/flow-editor/flow-editor.css', import.meta.url), 'utf8');
  assert.match(css, /\.node-note \.shape \{ fill: var\(--node-fill, var\(--flow-note\)\)/);
});

test('a link label sits at the line middle on a paper patch in 13 px; a condition exit reads true until renamed', async () => {
  await withDocument(async () => {
    const { createCanvas } = await import('../web/flow-editor/render.js');
    const canvas = createCanvas();
    const nodes = [{ id: 'c1', type: 'condition', name: 'Dev', condition: 'Dev', x: 0, y: 0 }, { id: 's1', type: 'screen', name: 'A', x: 400, y: 0 }];
    const label = (link) => {
      canvas.draw({ ...snap(null), nodes, links: [{ id: 'l1', from: 'c1', to: 's1', ...link }] });
      return { text: find(canvas.svg, (e) => e.className === 'link-label')[0], patch: find(canvas.svg, (e) => e.className === 'link-label-patch')[0] };
    };
    assert.equal(label({ exit: true }).text.textContent, 'true');
    const named = label({ exit: true, label: 'yes' });
    assert.equal(named.text.textContent, 'yes');
    assert.equal(named.patch.attrs.rx, '6');
    assert.equal(Number(named.patch.attrs.x) + Number(named.patch.attrs.width) / 2, Number(named.text.attrs.x), 'the patch is centred on the words');
    canvas.draw({ ...snap(null), nodes, links: [{ id: 'l1', from: 'c1', to: 's1' }] });
    assert.equal(find(canvas.svg, (e) => e.className === 'link-label').length, 0);
  });
});

test('the colour panel model offers Fill and Line for a node or area and Line for a link, resting on the default look', async () => {
  const { colourModel, colourCommand } = await import('../web/flow-editor/colour-panel.js');
  const flow = {
    nodes: [{ id: 's1', type: 'screen', fill: '#aabbcc' }, { id: 'n2', type: 'note' }],
    areas: [{ id: 'g1', line: '#112233' }],
    links: [{ id: 'l1', color: '#ff0000' }, { id: 'l2' }],
  };
  assert.deepEqual(colourModel(flow, { kind: 'node', id: 's1' }), { kind: 'node', id: 's1', fields: [{ key: 'fill', name: 'Fill', stored: '#aabbcc', rest: '--paper' }, { key: 'line', name: 'Line', stored: null, rest: '--marker' }] });
  assert.equal(colourModel(flow, { kind: 'node', id: 'n2' }).fields[0].rest, '--flow-note');
  assert.equal(colourModel(flow, { kind: 'area', id: 'g1' }).fields[1].stored, '#112233');
  assert.deepEqual(colourModel(flow, { kind: 'link', id: 'l1' }).fields, [{ key: 'line', name: 'Line', stored: '#ff0000', rest: '--marker' }]);
  assert.equal(colourModel(flow, null), null);
  assert.equal(colourModel(flow, { kind: 'node', id: 'gone' }), null);
  assert.deepEqual(colourCommand('node', 's1', 'fill', '#000000'), ['setNodeColors', 's1', { fill: '#000000' }]);
  assert.deepEqual(colourCommand('area', 'g1', 'line', null), ['setAreaColors', 'g1', { line: null }]);
  assert.deepEqual(colourCommand('link', 'l1', 'line', '#00ff00'), ['setLinkStyle', 'l1', { color: '#00ff00' }]);
});

test('the drawing uses node, area and link colours as custom properties and gives a coloured link its own arrowhead', async () => {
  await withDocument(async () => {
    const { createCanvas } = await import('../web/flow-editor/render.js');
    const canvas = createCanvas();
    const s = snap(null);
    s.nodes[0].fill = '#ffeeaa';
    s.nodes[0].line = '#336699';
    s.areas = [{ id: 'g1', name: 'Area', x: -50, y: -50, w: 100, h: 100, fill: '#eeffee' }];
    s.nodes.push({ id: 's9', type: 'screen', name: 'Other', x: 0, y: 300 });
    s.links = [{ id: 'l1', from: 's1', to: 's9', color: '#cc3300' }];
    canvas.draw(s);
    const byId = (id) => find(canvas.svg, (e) => e.attrs['data-id'] === id)[0];
    assert.equal(byId('s1').attrs.style, '--node-fill: #ffeeaa; --node-line: #336699');
    assert.match(byId('s1').className, /has-line/);
    assert.equal(byId('a2').attrs.style, undefined);
    assert.equal(byId('g1').attrs.style, '--area-fill: #eeffee');
    const line = find(byId('l1'), (e) => e.className === 'line')[0];
    assert.equal(byId('l1').attrs.style, '--link-line: #cc3300');
    assert.equal(line.attrs['marker-end'], 'url(#flow-arrow-cc3300)');
    const marker = find(canvas.svg, (e) => e.attrs.id === 'flow-arrow-cc3300');
    assert.equal(marker.length, 1);
    canvas.draw(s);
    assert.equal(find(canvas.svg, (e) => e.attrs.id === 'flow-arrow-cc3300').length, 1, 'one marker per colour');
  });
});

test('one-way links animate while Animate is on; both-ways, note, switched-off links and the off switch stay still', async () => {
  await withDocument(async () => {
    const { createCanvas } = await import('../web/flow-editor/render.js');
    const canvas = createCanvas();
    const nodes = [{ id: 's1', type: 'screen', name: 'A', x: 0, y: 0 }, { id: 'n1', type: 'note', name: 'Hint', x: 0, y: 200 }, { id: 's2', type: 'screen', name: 'B', x: 300, y: 0 }];
    const draw = (link, animate = true) => {
      canvas.draw({ ...snap(null), nodes, animate, links: [{ id: 'l1', from: link.note ? 'n1' : 's1', to: 's2', ...link }] });
      const g = find(canvas.svg, (e) => e.className.startsWith('link'))[0];
      return { moves: /flow-link--animated/.test(g.className), over: find(g, (e) => e.className === 'line-flow').length };
    };
    assert.deepEqual(draw({}), { moves: true, over: 1 }, 'a solid line gets a lighter dash over it');
    assert.deepEqual(draw({ line: 'dashed' }), { moves: true, over: 0 }, 'a dashed line moves its own dashes');
    assert.equal(draw({ both: true }).moves, false);
    assert.equal(draw({ note: true }).moves, false);
    assert.equal(draw({ animate: false }).moves, false);
    assert.equal(draw({}, false).moves, false);
    assert.equal(draw({}, false).over, 0);
  });
});

test('the stylesheet moves the dashes towards the end and stops for reduced motion', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile(new URL('../web/flow-editor/flow-editor.css', import.meta.url), 'utf8');
  assert.match(css, /@keyframes flow-dash \{ to \{ stroke-dashoffset: calc\(-1 \* var\(--dash-len\)\)/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{[^}]*animation: none/);
});
