import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FlowGraph, allowedTargets } from '../src/domain/flow/index.js';
import { Editor } from '../src/domain/editor/index.js';

function build() {
  const g = new FlowGraph();
  const main = g.addNode('screen', { name: 'Main', x: 0, y: 0 }).id;
  const play = g.addNode('action', { name: 'Play' }).id;
  const game = g.addNode('screen', { name: 'Game' }).id;
  const cond = g.addNode('condition', { name: 'Dev' }).id;
  const l1 = g.addLink(main, play).id;
  const l2 = g.addLink(play, game).id;
  return { g, main, play, game, cond, l1, l2 };
}

test('resizeNode sets a screen size, refuses small sizes and non-screens', () => {
  const { g, main, play } = build();
  assert.equal(g.resizeNode(main, 200, 90).ok, true);
  assert.equal(g.node(main).w, 200);
  assert.equal(g.resizeNode(main, 100, 90).ok, false);
  assert.equal(g.resizeNode(main, 200, 40).ok, false);
  assert.equal(g.resizeNode(play, 200, 90).ok, false);
  assert.equal(g.resizeNode('nope', 200, 90).ok, false);
  assert.equal(g.node(main).h, 90);
  assert.equal(g.resizeNode(main, 220, 90, 5, 6).ok, true);
  assert.deepEqual([g.node(main).x, g.node(main).y], [5, 6]);
  assert.equal(g.resizeNode(main, 230, 90, NaN, 6).ok, false);
  assert.equal(g.node(main).w, 220);
});

test('resizeNode: an action stays a circle of at least 48, a condition is at least 64 x 48', () => {
  const g = new FlowGraph();
  const a = g.addNode('action', { name: 'Go' }).id;
  const c = g.addNode('condition', { name: 'Dev' }).id;
  assert.equal(g.resizeNode(a, 100, 100).ok, true);
  assert.equal(g.resizeNode(a, 48, 48, 3, 4).ok, true);
  assert.deepEqual([g.node(a).w, g.node(a).h, g.node(a).x, g.node(a).y], [48, 48, 3, 4]);
  assert.equal(g.resizeNode(a, 47, 47).ok, false);
  assert.equal(g.resizeNode(a, 100, 60).ok, false);
  assert.equal(g.resizeNode(c, 64, 48).ok, true);
  assert.equal(g.resizeNode(c, 63, 48).ok, false);
  assert.equal(g.resizeNode(c, 64, 47).ok, false);
  assert.equal(g.resizeNode(c, 300, 100).ok, true);
  assert.deepEqual([g.node(c).w, g.node(c).h], [300, 100]);
});

test('setLinkStyle sets fields, drops defaults and refuses bad values', () => {
  const { g, l1 } = build();
  assert.equal(g.setLinkStyle(l1, { both: true, line: 'dashed', weight: 'bold' }).ok, true);
  assert.deepEqual(g.link(l1), { id: l1, from: 's1', to: 'a2', both: true, line: 'dashed', weight: 'bold' });
  g.setLinkStyle(l1, { line: 'solid', weight: 'normal', both: false });
  assert.deepEqual(g.link(l1), { id: l1, from: 's1', to: 'a2' });
  assert.equal(g.setLinkStyle(l1, { line: 'wavy' }).ok, false);
  assert.equal(g.setLinkStyle(l1, { both: 'yes' }).ok, false);
  assert.equal(g.setLinkStyle(l1, { weight: 'heavy' }).ok, false);
  assert.equal(g.setLinkStyle('nope', {}).ok, false);
});

test('flipLink refuses with the rule reason and leaves the link as it was', () => {
  const { g, play, game, main, l1, l2 } = build();
  g.setLinkStyle(l2, { line: 'dotted' });
  assert.match(g.flipLink(l1).reason, /only one place/);
  assert.match(g.flipLink(l2).reason, /already leaves a screen/);
  assert.deepEqual(g.link(l2), { id: l2, from: play, to: game, line: 'dotted' });
  assert.equal(g.link(l1).from, main);
  assert.equal(g.flipLink('nope').ok, false);
});

test('flipLink keeps the id and style of a link whose reverse is legal', () => {
  const m = new FlowGraph();
  const a = m.addNode('action').id, b = m.addNode('screen').id;
  const l = m.addLink(a, b).id;
  m.setLinkStyle(l, { line: 'dotted' });
  assert.equal(m.flipLink(l).ok, true);
  assert.deepEqual(m.link(l), { id: l, from: b, to: a, line: 'dotted' });
});

test('flipLink succeeds where the reversed link is legal', () => {
  const g = new FlowGraph();
  const a = g.addNode('action').id, c = g.addNode('condition').id;
  const l = g.addLink(a, c).id;
  assert.equal(g.flipLink(l).ok, false);
  const s = g.addNode('screen').id, a2 = g.addNode('action').id;
  const c2 = g.addNode('condition').id;
  const l2 = g.addLink(c2, a2, true).id;
  assert.equal(g.flipLink(l2).ok, true);
  assert.deepEqual(g.link(l2), { id: l2, from: a2, to: c2 });
  assert.equal(s.startsWith('s'), true);
});

test('addLinkedNode adds and links, or adds nothing', () => {
  const { g, main, game, cond } = build();
  const before = g.nodes().length;
  const res = g.addLinkedNode(main, 'action', 50, 60);
  assert.equal(res.ok, true);
  assert.deepEqual(g.link(res.linkId).from, main);
  assert.equal(g.node(res.id).x, 50);
  const bad = g.addLinkedNode(main, 'screen', 0, 0);
  assert.equal(bad.ok, false);
  assert.equal(g.nodes().length, before + 1);
  assert.equal(g.addLinkedNode(game, 'action', 0, 0).ok, true);
  assert.equal(g.addLinkedNode(cond, 'screen', 0, 0).ok, false);
  assert.equal(g.addLinkedNode(cond, 'screen', 0, 0, true).ok, true);
  assert.equal(g.addLinkedNode(cond, 'screen', 0, 0, true).ok, false);
  assert.equal(g.addLinkedNode(cond, 'triangle', 0, 0, false).ok, false);
});

test('allowedTargets lists the types the rules allow', () => {
  const { g, main, play, game, cond } = build();
  assert.deepEqual(allowedTargets(g, main), ['action']);
  assert.deepEqual(allowedTargets(g.toJSON(), play), []);
  assert.deepEqual(allowedTargets(g, game), ['action']);
  assert.deepEqual(allowedTargets(g, cond), ['screen', 'action']);
  g.addLink(cond, game, true);
  g.addLink(cond, game, false);
  assert.deepEqual(allowedTargets(g, cond), []);
  assert.deepEqual(allowedTargets(g, 'nope'), []);
});

test('an old flow file without the new fields round-trips unchanged', () => {
  const old = { version: 1, seq: 3, startScreenId: 's1', nodes: [{ id: 's1', type: 'screen', name: 'A', x: 1, y: 2 }, { id: 'a2', type: 'action', name: 'Go', x: 3, y: 4 }], links: [{ id: 'l3', from: 's1', to: 'a2' }], conditions: {}, bin: [] };
  assert.deepEqual(FlowGraph.fromJSON(old).toJSON(), old);
});

test('Editor commands for size, style, flip and linked nodes undo in one step', () => {
  const ed = new Editor();
  const s = ed.addNode('screen', { name: 'A' }).id;
  const n = ed.entries().length;
  const made = ed.addLinkedNode(s, 'action', 10, 10);
  assert.equal(made.ok, true);
  assert.equal(ed.entries().length, n + 1);
  assert.equal(ed.addLinkedNode(s, 'screen', 0, 0).ok, false);
  assert.equal(ed.entries().length, n + 1);
  ed.resizeNode(s, 300, 100);
  ed.setLinkStyle(made.linkId, { both: true });
  assert.equal(ed.state().flow.nodes[0].w, 300);
  ed.undo(); ed.undo();
  assert.equal(ed.state().flow.nodes[0].w, undefined);
  ed.undo();
  assert.equal(ed.state().flow.nodes.length, 1);
});
