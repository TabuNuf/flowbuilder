import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Editor } from '../src/domain/editor/index.js';
import { next, startScreenId } from '../src/domain/flow/index.js';

// Menu --[Play]--> Game; Menu --[Options]--> (Dev?) true: Debug, false: Settings; Menu --[Unlock]--> sets Dev mode, to Menu.
function build() {
  const ed = new Editor();
  const id = (type, name, extra) => ed.addNode(type, { name, ...extra }).id;
  const n = {
    menu: id('screen', 'Menu'),
    game: id('screen', 'Game'),
    settings: id('screen', 'Settings'),
    debug: id('screen', 'Debug'),
    play: id('action', 'Play'),
    options: id('action', 'Options'),
    unlock: id('action', 'Unlock', { sets: ['Developer mode'] }),
    dev: id('condition', 'Dev?', { condition: 'Developer mode' }),
    dead: id('action', 'Nowhere'),
  };
  for (const a of ['play', 'options', 'unlock', 'dead']) ed.addLink(n.menu, n[a]);
  ed.addLink(n.play, n.game);
  ed.addLink(n.options, n.dev);
  ed.addLink(n.dev, n.debug, true);
  ed.addLink(n.dev, n.settings, false);
  ed.addLink(n.unlock, n.menu);
  return { ed, n, flow: () => ed.state().flow };
}

test('an action linked to a screen goes there and leaves the conditions alone', () => {
  const { n, flow } = build();
  assert.deepEqual(next(flow(), n.play, {}), { screenId: n.game, conditions: {} });
});

test('a condition picks its exit by the current value, a missing value being false', () => {
  const { n, flow } = build();
  assert.equal(next(flow(), n.options, {}).screenId, n.settings);
  assert.equal(next(flow(), n.options, { 'Developer mode': false }).screenId, n.settings);
  assert.equal(next(flow(), n.options, { 'Developer mode': true }).screenId, n.debug);
});

test('the clicked action sets its conditions to true first, and the result carries them', () => {
  const { n, flow } = build();
  const start = { 'Developer mode': false, Other: true };
  const res = next(flow(), n.unlock, start);
  assert.deepEqual(res, { screenId: n.menu, conditions: { 'Developer mode': true, Other: true } });
  assert.equal(start['Developer mode'], false, 'the input is not changed');
});

test('the sets apply before a condition on the way is read', () => {
  const ed = new Editor();
  const s = ed.addNode('screen', { name: 'A' }).id;
  const t = ed.addNode('screen', { name: 'B' }).id;
  const u = ed.addNode('screen', { name: 'C' }).id;
  const a = ed.addNode('action', { name: 'Go', sets: ['Flag'] }).id;
  const c = ed.addNode('condition', { name: 'Flag?', condition: 'Flag' }).id;
  ed.addLink(s, a);
  ed.addLink(a, c);
  ed.addLink(c, t, true);
  ed.addLink(c, u, false);
  assert.equal(next(ed.state().flow, a, {}).screenId, t);
});

test('a condition exit may lead through another action to a screen', () => {
  const { ed, n, flow } = build();
  const via = ed.addNode('action', { name: 'Via', sets: ['Ignored'] }).id;
  ed.removeLink(flow().links.find((l) => l.from === n.dev && l.exit === true).id);
  ed.addLink(n.dev, via, true);
  ed.addLink(via, n.debug);
  const res = next(flow(), n.options, { 'Developer mode': true });
  assert.equal(res.screenId, n.debug);
  assert.equal(res.conditions.Ignored, undefined, 'only the clicked action sets conditions');
});

test('a link that leads nowhere is a dead end that changes nothing', () => {
  const { ed, n, flow } = build();
  const res = next(flow(), n.dead, { X: false });
  assert.match(res.deadEnd, /"Nowhere" leads nowhere/);
  assert.deepEqual(res.conditions, { X: false });
  const lone = ed.addNode('action', { name: 'Sets', sets: ['Y'] }).id;
  const out = next(flow(), lone, {});
  assert.ok(out.deadEnd);
  assert.deepEqual(out.conditions, {}, 'a dead end does not apply the sets');
});

test('a missing exit is named in the dead end', () => {
  const { ed, n, flow } = build();
  ed.removeLink(flow().links.find((l) => l.from === n.dev && l.exit === false).id);
  assert.match(next(flow(), n.options, {}).deadEnd, /false exit of "Dev\?"/);
  assert.equal(next(flow(), n.options, { 'Developer mode': true }).screenId, n.debug);
});

test('a loop through conditions and actions ends instead of hanging', () => {
  const ed = new Editor();
  const s = ed.addNode('screen', { name: 'A' }).id;
  const a = ed.addNode('action', { name: 'Go' }).id;
  const c = ed.addNode('condition', { name: 'C', condition: 'K' }).id;
  const b = ed.addNode('action', { name: 'Again' }).id;
  ed.addLink(s, a);
  ed.addLink(a, c);
  ed.addLink(c, b, false);
  ed.addLink(b, c);
  assert.match(next(ed.state().flow, a, {}).deadEnd, /loops/);
});

test('an id that is not an action is a dead end', () => {
  const { n, flow } = build();
  assert.ok(next(flow(), n.menu, {}).deadEnd);
  assert.ok(next(flow(), 'zzz', {}).deadEnd);
});

test('play starts at the selected screen, else the start screen, else the first screen', () => {
  const { ed, n, flow } = build();
  assert.equal(startScreenId(flow(), n.settings), n.settings);
  assert.equal(startScreenId(flow(), null), n.menu);
  assert.equal(startScreenId(flow(), n.play), n.menu, 'an action is not a screen');
  assert.equal(startScreenId(flow(), 'gone'), n.menu);
  ed.setStartScreen(n.game);
  assert.equal(startScreenId(flow(), null), n.game);
  assert.equal(startScreenId({ nodes: [], links: [] }, null), null);
});

test('Play never follows a note link', () => {
  const { ed, n, flow } = build();
  const note = ed.addNode('note', { name: 'Explains' }).id;
  const go = ed.addNode('action', { name: 'Go' }).id;
  ed.addLink(n.menu, go);
  ed.addLink(go, note);
  assert.ok(next(flow(), go, {}).deadEnd, 'a note link alone leads nowhere');
  ed.addLink(go, n.game);
  ed.addLink(n.dead, note);
  ed.addLink(n.dev, note);
  assert.equal(next(flow(), go, {}).screenId, n.game);
  assert.ok(next(flow(), n.dead, {}).deadEnd);
  assert.equal(next(flow(), n.options, {}).screenId, n.settings);
});

test('screenArrows gives one arrow per action and reached screen, through both exits of a condition, and stops on a loop', async () => {
  const { screenArrows } = await import('../src/domain/flow/index.js');
  const { n, flow } = build();
  const arrows = screenArrows(flow());
  const pick = (name) => arrows.filter((a) => a.label === name).map((a) => [a.from, a.to]).sort();
  assert.deepEqual(pick('Play'), [[n.menu, n.game]]);
  assert.deepEqual(pick('Options'), [[n.menu, n.debug], [n.menu, n.settings]].sort());
  assert.deepEqual(pick('Unlock'), [[n.menu, n.menu]]);
  assert.deepEqual(pick('Nowhere'), []);
  assert.ok(arrows.every((a) => a.actionId && a.label));
  const ed = new Editor();
  const s = ed.addNode('screen', { name: 'A' }).id;
  const a = ed.addNode('action', { name: 'Go' }).id;
  const c = ed.addNode('condition', { name: 'C', condition: 'K' }).id;
  const b = ed.addNode('action', { name: 'Again' }).id;
  ed.addLink(s, a);
  ed.addLink(a, c);
  ed.addLink(c, b, false);
  ed.addLink(b, c);
  assert.deepEqual(screenArrows(ed.state().flow), [], 'a loop with no screen ends');
});
