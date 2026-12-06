import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/web.js';
import { Editor } from '../src/domain/editor/index.js';
import { FlowGraph, conditionEntries } from '../src/domain/flow/index.js';
import { createSelection } from '../web/selection/index.js';

const { conditionRows } = await import('../web/conditions-panel/rows.js');
const { nodeProperties, nextSets, showConditions } = await import('../web/flow-editor/properties.js');
const { CanvasController } = await import('../web/flow-editor/controller.js');

function flowWithCondition() {
  const ed = new Editor();
  ed.addNode('screen', { name: 'Menu' });
  const cond = ed.addNode('condition', { name: 'Dev', condition: 'Developer mode' }).id;
  const act = ed.addNode('action', { name: 'Unlock', sets: ['Unlocked'] }).id;
  return { ed, cond, act };
}

test('the condition list holds every name used, sorted, with its value', () => {
  const { ed } = flowWithCondition();
  ed.setCondition('Unlocked', true);
  assert.deepEqual(conditionRows(ed.state().flow), [
    { name: 'Developer mode', value: false, used: true, greyed: false },
    { name: 'Unlocked', value: true, used: true, greyed: false },
  ]);
});

test('a name no node uses stays listed greyed with its value until removed', () => {
  const { ed, cond } = flowWithCondition();
  ed.setCondition('Developer mode', true);
  ed.setNodeCondition(cond, 'Other');
  const rows = conditionRows(ed.state().flow);
  const old = rows.find((r) => r.name === 'Developer mode');
  assert.deepEqual([old.used, old.greyed, old.value], [false, true, true]);
  assert.equal(ed.setCondition('Developer mode', false).ok, false, 'an unused name has no switch');
  assert.equal(ed.removeCondition('Other').ok, false, 'a used name cannot be removed');
  assert.equal(ed.removeCondition('Developer mode').ok, true);
  assert.deepEqual(conditionRows(ed.state().flow).map((r) => r.name), ['Other', 'Unlocked']);
  assert.equal(ed.entries().at(-1), 'Remove condition "Developer mode"');
  ed.undo();
  assert.ok(conditionRows(ed.state().flow).some((r) => r.name === 'Developer mode'));
  assert.equal(ed.removeCondition('Nope').ok, false);
});

test('a switch changes the value through the editor, as one undoable entry, and the value is saved in the file', () => {
  const { ed } = flowWithCondition();
  const before = ed.entries().length;
  ed.setCondition('Developer mode', true);
  assert.equal(ed.entries().length, before + 1);
  assert.equal(ed.entries().at(-1), 'Set "Developer mode" to true');
  const saved = JSON.parse(JSON.stringify(ed.toJSON()));
  assert.equal(saved.flow.conditions['Developer mode'], true);
  const fresh = new Editor();
  fresh.load(saved);
  assert.equal(conditionEntries(fresh.state().flow).find((c) => c.name === 'Developer mode').value, true);
  ed.undo();
  assert.equal(ed.state().flow.conditions['Developer mode'], false);
});

test('an unused name and its value survive a save and open', () => {
  const g = new FlowGraph();
  const c = g.addNode('condition', { condition: 'Old' }).id;
  g.setCondition('Old', true);
  g.setNodeCondition(c, 'New');
  const again = FlowGraph.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
  assert.deepEqual(conditionEntries(again.toJSON()).map((e) => [e.name, e.value, e.used]), [['New', false, true], ['Old', true, false]]);
});

test('the action properties list every name with the ones the action sets checked', () => {
  const { ed, act, cond } = flowWithCondition();
  const flow = ed.state().flow;
  assert.equal(nodeProperties(flow, null), null);
  assert.equal(nodeProperties(flow, { kind: 'node', id: cond }).options, null);
  assert.equal(nodeProperties(flow, { kind: 'link', id: act }), null);
  assert.deepEqual(nodeProperties(flow, { kind: 'node', id: act }), {
    id: act,
    type: 'action',
    name: 'Unlock',
    options: [{ name: 'Developer mode', checked: false }, { name: 'Unlocked', checked: true }],
  });
  assert.deepEqual(nextSets(['A'], 'B', true), ['A', 'B']);
  assert.deepEqual(nextSets(['A', 'B'], 'A', false), ['B']);
  assert.deepEqual(nextSets(undefined, 'A', true), ['A']);
  assert.deepEqual(nextSets(['A'], 'A', true), ['A']);
});

test('ticking a box in the action properties stores it in the action\'s sets', () => {
  const { ed, act } = flowWithCondition();
  const controller = new CanvasController({
    editor: ed,
    selection: createSelection({ editor: ed }),
    getSize: () => ({ w: 800, h: 600 }),
    ui: { changed() {}, notify() {}, edit() {}, menu() {} },
  });
  controller.toggleSet(act, 'Developer mode', true);
  assert.deepEqual(ed.state().flow.nodes.find((n) => n.id === act).sets, ['Unlocked', 'Developer mode']);
  controller.toggleSet(act, 'Unlocked', false);
  controller.toggleSet(act, 'Developer mode', false);
  assert.equal(ed.state().flow.nodes.find((n) => n.id === act).sets, undefined);
  assert.equal(ed.entries().at(-1), 'Set conditions of "Unlock"');
});

test('the Flow panel lists the conditions only with nothing selected', () => {
  assert.equal(showConditions(0), true);
  assert.equal(showConditions(1), false, 'a node, link or area');
  assert.equal(showConditions(3), false, 'a group');
});
