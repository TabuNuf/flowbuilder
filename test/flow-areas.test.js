import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FlowGraph } from '../src/domain/flow/index.js';
import { Editor } from '../src/domain/editor/index.js';

test('areas get the names Area, Area 2, ... and keep a minimum size', () => {
  const g = new FlowGraph();
  const a = g.addArea({ x: 10, y: 20, w: 300, h: 200 }).id;
  const b = g.addArea({ x: 0, y: 0, w: 10, h: 10 }).id;
  assert.deepEqual(g.areas().map((x) => x.name), ['Area', 'Area 2']);
  assert.equal(g.areas()[1].w, 160);
  assert.equal(g.areas()[1].h, 100);
  g.removeArea(a);
  assert.equal(g.areas().find((x) => x.id === b).name, 'Area 2');
  assert.equal(g.addArea({ x: 0, y: 0, w: 200, h: 200 }).ok, true);
  assert.equal(g.areas().at(-1).name, 'Area');
  assert.equal(g.addArea({ x: NaN }).ok, false);
});

test('rename, resize and remove, with refusals', () => {
  const g = new FlowGraph();
  const a = g.addArea({ x: 0, y: 0, w: 300, h: 200 }).id;
  assert.equal(g.renameArea(a, ' Menus ').ok, true);
  assert.equal(g.areas()[0].name, 'Menus');
  assert.equal(g.renameArea(a, ' ').ok, false);
  assert.equal(g.resizeArea(a, 500, 400).ok, true);
  assert.equal(g.resizeArea(a, 100, 400).ok, false);
  assert.equal(g.resizeArea(a, 500, 50).ok, false);
  assert.equal(g.renameArea('nope', 'x').ok, false);
  assert.equal(g.removeArea(a).ok, true);
  assert.equal(g.removeArea(a).ok, false);
  assert.deepEqual(g.areas(), []);
});

test('moveArea moves the nodes whose centre is inside, and only those', () => {
  const g = new FlowGraph();
  const inside = g.addNode('screen', { x: 100, y: 100 }).id;
  const edge = g.addNode('action', { x: 300, y: 200 }).id;
  const outside = g.addNode('screen', { x: 400, y: 100 }).id;
  const a = g.addArea({ x: 0, y: 0, w: 300, h: 200 }).id;
  assert.equal(g.moveArea(a, 500, 10).ok, true);
  assert.deepEqual(g.areas()[0], { id: a, name: 'Area', x: 500, y: 10, w: 300, h: 200 });
  assert.equal(g.node(inside).x, 600);
  assert.equal(g.node(inside).y, 110);
  assert.equal(g.node(edge).x, 800);
  assert.equal(g.node(outside).x, 400);
  assert.equal(g.moveArea(a, NaN, 0).ok, false);
  assert.equal(g.moveArea('nope', 1, 1).ok, false);
});

test('removing an area leaves its nodes', () => {
  const g = new FlowGraph();
  const n = g.addNode('screen', { x: 5, y: 5 }).id;
  const a = g.addArea({ x: 0, y: 0, w: 300, h: 200 }).id;
  g.removeArea(a);
  assert.equal(g.node(n).x, 5);
});

test('areas round-trip; a flow without areas has no areas field', () => {
  const g = new FlowGraph();
  g.addNode('screen');
  assert.equal('areas' in g.toJSON(), false);
  g.addArea({ x: 1, y: 2, w: 300, h: 200 });
  const json = g.toJSON();
  assert.equal(json.areas.length, 1);
  assert.deepEqual(FlowGraph.fromJSON(JSON.parse(JSON.stringify(json))).toJSON(), json);
  assert.throws(() => FlowGraph.fromJSON({ ...json, areas: [{ id: 'x' }] }));
});

test('Editor: moveArea is one history entry that undoes the area and the nodes together', () => {
  const ed = new Editor();
  const n = ed.addNode('screen', { x: 100, y: 100 }).id;
  const a = ed.addArea({ x: 0, y: 0, w: 300, h: 200 }).id;
  const count = ed.entries().length;
  ed.moveArea(a, 40, 40);
  assert.equal(ed.entries().length, count + 1);
  assert.equal(ed.state().flow.nodes[0].x, 140);
  assert.equal(ed.state().flow.areas[0].x, 40);
  ed.undo();
  assert.equal(ed.state().flow.nodes[0].x, 100);
  assert.equal(ed.state().flow.areas[0].x, 0);
  assert.equal(ed.moveArea('nope', 1, 1).ok, false);
  assert.equal(ed.entries().length, count + 1);
  assert.equal(n.startsWith('s'), true);
});

test('node and area colours are set, cleared, refused when bad, and an old file loads unchanged', () => {
  const g = new FlowGraph();
  const s = g.addNode('screen').id;
  const a = g.addArea({}).id;
  const old = JSON.parse(JSON.stringify(g.toJSON()));
  assert.deepEqual(FlowGraph.fromJSON(old).toJSON(), old);
  assert.equal(g.setNodeColors(s, { fill: '#FFEEDD', line: '#000000' }).ok, true);
  assert.equal(g.setAreaColors(a, { line: '#123ABC' }).ok, true);
  assert.deepEqual([g.node(s).fill, g.node(s).line], ['#ffeedd', '#000000']);
  assert.deepEqual([g.areas()[0].fill, g.areas()[0].line], [undefined, '#123abc']);
  const back = FlowGraph.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
  assert.deepEqual(back.toJSON(), g.toJSON());
  for (const bad of [{ fill: 'blue' }, { line: '#12345' }, { fill: '#ffffff', line: 3 }]) {
    assert.equal(g.setNodeColors(s, bad).ok, false, JSON.stringify(bad));
    assert.equal(g.setAreaColors(a, bad).ok, false, JSON.stringify(bad));
  }
  assert.equal(g.node(s).fill, '#ffeedd', 'a refusal changes nothing');
  assert.equal(g.setNodeColors('nope', { fill: '#ffffff' }).ok, false);
  assert.equal(g.setAreaColors('nope', { fill: '#ffffff' }).ok, false);
  assert.equal(g.setNodeColors(s, { fill: null }).ok, true);
  assert.deepEqual([g.node(s).fill, g.node(s).line], [undefined, '#000000'], 'null clears one, a key left out stays');
  assert.equal(g.setAreaColors(a, { fill: null, line: null }).ok, true);
  assert.equal('line' in g.areas()[0], false);
});

test('colour commands are one undo step each', () => {
  const ed = new Editor();
  const s = ed.addNode('screen', { name: 'Home' }).id;
  ed.setNodeColors(s, { fill: '#ff0000' });
  assert.equal(ed.entries().at(-1), 'Colour "Home"');
  ed.undo();
  assert.equal(ed.state().flow.nodes[0].fill, undefined);
});
