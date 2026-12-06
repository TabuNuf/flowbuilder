import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FlowGraph } from '../src/domain/flow/index.js';

function build() {
  const g = new FlowGraph();
  const main = g.addNode('screen', { name: 'Main menu', x: 10, y: 20 }).id;
  const play = g.addNode('action', { name: 'Play now' }).id;
  const game = g.addNode('screen', { name: 'Game' }).id;
  return { g, main, play, game };
}

test('adding nodes gives ids, names and defaults; the first screen is the start', () => {
  const { g, main, game } = build();
  assert.equal(g.startScreenId, main);
  assert.notEqual(main, game);
  assert.deepEqual(g.node(main), { id: main, type: 'screen', name: 'Main menu', x: 10, y: 20 });
  assert.equal(g.addNode('action').ok, true);
  assert.equal(g.node(g.nodes().at(-1).id).name, 'New action');
  assert.equal(g.addNode('triangle').ok, false);
  assert.equal(g.addNode('screen', { name: '  ' }).ok, false);
});

test('marking another start screen moves the start; only a screen can be the start', () => {
  const { g, play, game } = build();
  assert.equal(g.setStartScreen(play).ok, false);
  assert.equal(g.setStartScreen(game).ok, true);
  assert.equal(g.startScreenId, game);
});

test('renaming and moving', () => {
  const { g, main } = build();
  assert.deepEqual(g.renameNode(main, ' Home '), { ok: true });
  assert.equal(g.node(main).name, 'Home');
  assert.equal(g.renameNode(main, '').ok, false);
  assert.equal(g.renameNode('nope', 'x').ok, false);
  assert.equal(g.moveNode(main, 100, 200).ok, true);
  assert.deepEqual([g.node(main).x, g.node(main).y], [100, 200]);
  assert.equal(g.moveNode(main, NaN, 1).ok, false);
});

test('linking a screen to an action and the action to a screen', () => {
  const { g, main, play, game } = build();
  assert.equal(g.addLink(main, play).ok, true);
  assert.equal(g.addLink(play, game).ok, true);
  assert.equal(g.actionScreenId(play), main);
  assert.deepEqual(g.screenActions(main).map((a) => a.id), [play]);
  assert.equal(g.outgoing(play)[0].to, game);
});

test('an action has one incoming screen and one outgoing link', () => {
  const { g, main, play, game } = build();
  g.addLink(main, play);
  assert.match(g.addLink(game, play).reason, /already leaves a screen/);
  g.addLink(play, game);
  assert.match(g.addLink(play, main).reason, /only one place/);
  assert.equal(g.addLink(main, play).ok, false);
});

test('screens link to actions only; actions never link to actions; no self links', () => {
  const { g, main, play, game } = build();
  const other = g.addNode('action').id;
  assert.equal(g.addLink(main, game).ok, false);
  assert.equal(g.addLink(play, other).ok, false);
  assert.equal(g.addLink(play, play).ok, false);
  assert.equal(g.addLink(main, 'missing').ok, false);
  assert.equal(g.addLink(main, play, true).ok, false);
});

test('a condition has one true and one false exit, to a screen or an action', () => {
  const { g, main, play, game } = build();
  const cond = g.addNode('condition', { name: 'Developer mode?', condition: 'Developer mode' }).id;
  assert.equal(g.addLink(play, cond).ok, true);
  assert.equal(g.addLink(cond, game).ok, false, 'an exit needs true or false');
  assert.equal(g.addLink(cond, game, true).ok, true);
  assert.match(g.addLink(cond, main, true).reason, /true exit is already used/);
  assert.equal(g.addLink(cond, main, false).ok, true);
  assert.equal(g.addLink(cond, play, false).ok, false, 'both exits are taken');
  const other = g.addNode('condition').id;
  assert.equal(g.addLink(cond, other, true).ok, false);
  assert.deepEqual(g.outgoing(cond).map((l) => l.exit), [true, false]);
});

test('removing a link frees the slot', () => {
  const { g, main, play, game } = build();
  g.addLink(main, play);
  const l = g.addLink(play, game).id;
  assert.equal(g.removeLink(l).ok, true);
  assert.equal(g.removeLink(l).ok, false);
  assert.equal(g.addLink(play, main).ok, true);
});

test('deleting an action removes it and its links', () => {
  const { g, main, play, game } = build();
  g.addLink(main, play);
  g.addLink(play, game);
  assert.equal(g.removeNode(play).ok, true);
  assert.equal(g.node(play), null);
  assert.deepEqual(g.links(), []);
  assert.deepEqual(g.bin(), []);
});

test('deleting a screen bins it with its actions, links and the layout passed in', () => {
  const { g, main, play, game } = build();
  g.addLink(main, play);
  g.addLink(play, game);
  const res = g.removeNode(main, { size: { w: 1920, h: 1080 }, elements: [] });
  assert.equal(res.ok, true);
  assert.deepEqual(g.nodes().map((n) => n.id), [game]);
  assert.deepEqual(g.links(), []);
  assert.equal(g.startScreenId, game);
  const [entry] = g.bin();
  assert.equal(entry.screen.id, main);
  assert.deepEqual(entry.actions.map((a) => a.id), [play]);
  assert.equal(entry.links.length, 2);
  assert.deepEqual(entry.layout.size, { w: 1920, h: 1080 });
});

test('restoring puts the screen, actions and links back and returns the layout', () => {
  const { g, main, play, game } = build();
  g.addLink(main, play);
  g.addLink(play, game);
  const { binId } = g.removeNode(main, { elements: [1] });
  const res = g.restore(binId);
  assert.equal(res.ok, true);
  assert.equal(res.screenId, main);
  assert.deepEqual(res.layout, { elements: [1] });
  assert.equal(res.droppedLinks, 0);
  assert.equal(g.nodes().length, 3);
  assert.equal(g.links().length, 2);
  assert.deepEqual(g.bin(), []);
  assert.equal(g.restore(binId).ok, false);
});

test('restoring drops links to nodes that no longer exist', () => {
  const { g, main, play, game } = build();
  g.addLink(main, play);
  g.addLink(play, game);
  const { binId } = g.removeNode(main);
  g.removeNode(game);
  const res = g.restore(binId);
  assert.equal(res.droppedLinks, 1);
  assert.deepEqual(g.links().map((l) => [l.from, l.to]), [[main, play]]);
  assert.equal(g.startScreenId, main);
});

test('restoring drops a link that now breaks a rule', () => {
  const { g, main, play, game } = build();
  const cond = g.addNode('condition').id;
  g.addLink(main, play);
  g.addLink(play, game);
  const { binId } = g.removeNode(game);
  g.addLink(play, cond);
  assert.equal(g.restore(binId).droppedLinks, 1);
  assert.deepEqual(g.outgoing(play).map((l) => l.to), [cond]);
});

test('conditions: names come from condition nodes and actions, values stay', () => {
  const { g, play } = build();
  const cond = g.addNode('condition', { name: 'Dev?', condition: 'Developer mode' }).id;
  g.setActionSets(play, ['Seen intro', 'Seen intro', ' ']);
  assert.deepEqual(g.node(play).sets, ['Seen intro']);
  assert.deepEqual(g.conditionList(), [
    { name: 'Developer mode', value: false },
    { name: 'Seen intro', value: false },
  ]);
  assert.equal(g.setCondition('Developer mode', true).ok, true);
  assert.equal(g.setCondition('Unused', true).ok, false);
  assert.equal(g.setCondition('Developer mode', 'yes').ok, false);
  g.removeNode(cond);
  g.addNode('condition', { condition: 'Developer mode' });
  assert.equal(g.conditionList().find((c) => c.name === 'Developer mode').value, true);
  g.setActionSets(play, []);
  assert.equal('sets' in g.node(play), false);
  assert.equal(g.setActionSets(cond, ['x']).ok, false);
});

test('JSON round trip keeps nodes, links, bin, conditions and start; ids carry on', () => {
  const { g, main, play, game } = build();
  const cond = g.addNode('condition', { condition: 'Developer mode' }).id;
  g.addLink(main, play);
  g.addLink(play, cond);
  g.addLink(cond, game, true);
  g.setCondition('Developer mode', true);
  g.setStartScreen(game);
  const extra = g.addNode('screen', { name: 'Extra' }).id;
  g.removeNode(extra, { size: { w: 1, h: 2 }, elements: [] });
  const json = g.toJSON();
  assert.equal(json.version, 1);
  const text = JSON.stringify(json);
  const back = FlowGraph.fromJSON(JSON.parse(text));
  assert.deepEqual(back.toJSON(), json);
  assert.equal(back.startScreenId, game);
  const nextOld = g.addNode('action').id;
  const nextNew = back.addNode('action').id;
  assert.equal(nextOld, nextNew);
});

test('queries return copies, so callers cannot change the graph', () => {
  const { g, main } = build();
  g.node(main).name = 'Changed';
  g.nodes()[0].x = 999;
  assert.equal(g.node(main).name, 'Main menu');
  assert.equal(g.node(main).x, 10);
});

test('fromJSON refuses a wrong version, a bad node and a link to nothing', () => {
  assert.throws(() => FlowGraph.fromJSON(null));
  assert.throws(() => FlowGraph.fromJSON({ version: 2, nodes: [], links: [] }));
  assert.throws(() => FlowGraph.fromJSON({ version: 1, nodes: [{ id: 'x', type: 'blob', name: 'x' }], links: [] }));
  assert.throws(() => FlowGraph.fromJSON({ version: 1, nodes: [], links: [{ id: 'l1', from: 'a', to: 'b' }] }));
  assert.throws(() => FlowGraph.fromJSON({ version: 1, nodes: [], links: [], startScreenId: 's9' }));
  assert.equal(FlowGraph.fromJSON({ version: 1, nodes: [], links: [] }).nodes().length, 0);
});

test('link bend points round-trip through JSON and are saved only when there are some', () => {
  const g = new FlowGraph();
  const s = g.addNode('screen', { name: 'A' }).id;
  const a = g.addNode('action', { name: 'Go' }).id;
  const l = g.addLink(s, a).id;
  assert.equal('points' in JSON.parse(JSON.stringify(g.toJSON())).links[0], false);
  assert.equal(g.setLinkPoints(l, [{ x: 5, y: 6 }, { x: 7, y: 8 }]).ok, true);
  const back = FlowGraph.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
  assert.deepEqual(back.link(l).points, [{ x: 5, y: 6 }, { x: 7, y: 8 }]);
  assert.equal(g.setLinkPoints(l, [{ x: 'a', y: 1 }]).ok, false);
  assert.equal(g.setLinkPoints('nope', []).ok, false);
  g.setLinkPoints(l, []);
  assert.equal('points' in g.link(l), false);
});

test('reconnectLink moves one end under the link rules and keeps the points and the exit', () => {
  const g = new FlowGraph();
  const c = g.addNode('condition', { name: 'Ok' }).id;
  const a = g.addNode('action', { name: 'A' }).id;
  const b = g.addNode('action', { name: 'B' }).id;
  const s = g.addNode('screen', { name: 'S' }).id;
  const l = g.addLink(c, a, true).id;
  g.setLinkPoints(l, [{ x: 1, y: 2 }]);
  assert.equal(g.reconnectLink(l, 'to', b).ok, true);
  assert.deepEqual([g.link(l).to, g.link(l).exit, g.link(l).points.length], [b, true, 1]);
  const refused = g.reconnectLink(l, 'to', c);
  assert.equal(refused.ok, false);
  assert.equal(g.link(l).to, b, 'a refused move leaves the link');
  assert.equal(g.reconnectLink(l, 'from', s).ok, true);
  assert.equal('exit' in g.link(l), false, 'a start moved off a condition loses its exit');
  assert.equal(g.reconnectLink(l, 'side', s).ok, false);
  assert.equal(g.reconnectLink('nope', 'to', s).ok, false);
});

test('a note keeps its multi-line text, starts at 200 x 120 and is at least 120 x 64', () => {
  const g = new FlowGraph();
  const id = g.addNode('note', { name: '  First line\nSecond line  ', x: 5, y: 6 }).id;
  assert.match(id, /^n\d+$/);
  assert.deepEqual(g.node(id), { id, type: 'note', name: 'First line\nSecond line', x: 5, y: 6, w: 200, h: 120 });
  assert.equal(g.renameNode(id, 'One\n\nThree').ok, true);
  assert.equal(g.node(id).name, 'One\n\nThree');
  assert.equal(g.resizeNode(id, 119, 64).ok, false);
  assert.equal(g.resizeNode(id, 120, 63).ok, false);
  assert.equal(g.resizeNode(id, 120, 64).ok, true);
  assert.equal(g.startScreenId, null, 'a note is never the start');
  assert.equal(g.addNode('note').ok, true);
});

test('a note and its note links round-trip through JSON', () => {
  const { g, main, play } = build();
  const note = g.addNode('note', { name: 'Why\nthis' }).id;
  g.addLink(main, play);
  const linkId = g.addLink(note, play).id;
  const back = FlowGraph.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
  assert.deepEqual(back.toJSON(), g.toJSON());
  assert.equal(back.node(note).name, 'Why\nthis');
  assert.equal(back.link(linkId).note, true);
});

test('removing a node removes its note links; a binned screen keeps them and restores them', () => {
  const { g, main, play } = build();
  g.addLink(main, play);
  const note = g.addNode('note', { name: 'Hint' }).id;
  const toAction = g.addLink(note, play).id;
  const toScreen = g.addLink(main, note).id;
  const bin = g.removeNode(main).binId;
  assert.equal(g.link(toAction), null);
  assert.equal(g.link(toScreen), null);
  assert.deepEqual(g.bin()[0].links.map((l) => l.id).sort(), [toAction, toScreen, g.bin()[0].links.find((l) => !l.note).id].sort());
  g.restore(bin);
  assert.equal(g.link(toAction)?.note, true);
  assert.equal(g.link(toScreen)?.note, true);
  g.removeNode(note);
  assert.equal(g.links().some((l) => l.note), false);
});
