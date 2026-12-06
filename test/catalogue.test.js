import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers/web.js';
import { Editor } from '../src/domain/editor/index.js';
import { COMPONENTS, PATTERNS, flatten } from '../src/domain/screens/index.js';
import { layoutBoxes } from './helpers/boxes.js';

const { RENDERERS, describeElement } = await import('../web/wireframe/index.js');
const { GROUPS, paletteGroups, dragPayload, parsePayload } = await import('../web/screen-editor/palette.js');
const { ScreenController } = await import('../web/screen-editor/controller.js');
const { createSelection } = await import('../web/selection/index.js');
const { createEvents } = await import('../web/events/index.js');

const sample = (type) => ({ id: 'e1', type, label: COMPONENTS[type].label, x: 0, y: 0, w: COMPONENTS[type].w, h: COMPONENTS[type].h, ...(COMPONENTS[type].items ? { items: [...COMPONENTS[type].items] } : {}) });
const partsOf = (shape) => shape.children[0].children;
const classes = (shape) => [shape.cls, ...shape.children.flatMap(classes)].join(' ').split(' ');

test('every catalogue type has a renderer, and every renderer is for a catalogue type', () => {
  assert.deepEqual(Object.keys(RENDERERS).sort(), Object.keys(COMPONENTS).sort());
});

test('every type renders as a wireframe box carrying its own class, and the stylesheet styles it', () => {
  const css = fs.readFileSync(new URL('../web/wireframe/wireframe.css', import.meta.url), 'utf8');
  for (const type of Object.keys(COMPONENTS)) {
    const shape = describeElement(sample(type));
    assert.equal(shape.cls, `wf wf-${type}`);
    assert.ok(new RegExp(`\\.wf-${type}\\b`).test(css), `wireframe.css has no rule for wf-${type}`);
  }
  assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(/i.test(css), 'colours come from tokens');
});

test('the recognisable shapes: pill, box, chevron, knob, cross', () => {
  assert.ok(classes(describeElement(sample('toggle'))).includes('wf-pill'));
  assert.ok(classes(describeElement(sample('checkbox'))).includes('wf-box'));
  assert.ok(classes(describeElement(sample('dropdown'))).includes('wf-chevron'));
  assert.ok(classes(describeElement(sample('slider'))).includes('wf-knob'));
  assert.ok(classes(describeElement(sample('imagePlaceholder'))).includes('wf-cross'));
  assert.ok(classes(describeElement(sample('progressBar'))).includes('wf-fill'));
});

test('multi-item components draw one part per item, and follow an edited list', () => {
  for (const type of ['radioGroup', 'list', 'tabs']) {
    const shape = describeElement({ ...sample(type), items: ['A', 'B', 'C', 'D'] });
    assert.deepEqual(partsOf(shape).map((c) => c.text ?? c.children.at(-1).text), ['A', 'B', 'C', 'D'], type);
  }
  assert.equal(partsOf(describeElement({ ...sample('dropdown'), items: ['First', 'Second'] })).at(0).text, 'First');
  assert.equal(partsOf(describeElement({ ...sample('list'), items: [] })).length, COMPONENTS.list.items.length, 'no items falls back to the catalogue sample');
});

test('the palette lists exactly the catalogue components marked for it, once each, in the five groups', () => {
  assert.deepEqual(GROUPS.map((g) => g.id), ['text', 'buttons', 'inputs', 'display', 'layout']);
  const listed = paletteGroups().flatMap((g) => g.entries.map((e) => e.type));
  const expected = Object.keys(COMPONENTS).filter((t) => COMPONENTS[t].palette);
  assert.deepEqual([...listed].sort(), [...expected].sort());
  assert.equal(new Set(listed).size, listed.length);
  assert.equal(paletteGroups()[2].entries.find((e) => e.type === 'radioGroup').name, 'Radio group');
});

test('Design.md names every palette component', () => {
  const design = fs.readFileSync(new URL('../Docs/Design/Design.md', import.meta.url), 'utf8');
  const line = design.split('\n').find((l) => l.startsWith('- **Components**'));
  const names = line.match(/dragged from a palette: ([^.]+)\./)[1].split(', ').map((n) => n.replace(/^and /, '').toLowerCase());
  const have = paletteGroups().flatMap((g) => g.entries.map((e) => e.name.toLowerCase()));
  assert.deepEqual([...names].sort(), [...have].sort());
});

test('drag payloads round trip and refuse anything else', () => {
  assert.deepEqual(parsePayload(dragPayload('component', 'toggle')), { kind: 'component', id: 'toggle' });
  assert.deepEqual(parsePayload(dragPayload('pattern', 'popup')), { kind: 'pattern', id: 'popup' });
  assert.equal(parsePayload(''), null);
  assert.equal(parsePayload('text/plain'), null);
  assert.equal(parsePayload('other:x'), null);
  assert.equal(parsePayload(undefined), null);
});

function setup() {
  const editor = new Editor();
  const selection = createSelection({ editor, events: createEvents() });
  let boxes = {};
  const draw = () => {
    const snap = controller.snapshot();
    boxes = snap.root ? layoutBoxes(snap.root, snap.size) : {};
    controller.setBoxes(boxes);
  };
  const controller = new ScreenController({ editor, selection, getSize: () => ({ w: 960, h: 540 }), ui: { changed: draw, notify() {} } });
  editor.onChanged(() => controller.onModelChanged());
  const screen = editor.addNode('screen', { name: 'Main', x: 0, y: 0 }).id;
  const root = () => editor.state().screens[screen].root;
  return { editor, controller, screen, root, elements: () => flatten(root()), box: (id) => boxes[id] };
}

test('every palette component can be added by a drop, relabelled and deleted, each as one history entry', () => {
  const { editor, controller, elements } = setup();
  for (const type of paletteGroups().flatMap((g) => g.entries.map((e) => e.type))) {
    const before = editor.entries().length;
    const id = controller.addComponent(type, { x: 600, y: 400 });
    assert.ok(id, type);
    assert.equal(editor.entries().length, before + 1, `adding ${type} is one entry`);
    const e = elements().find((x) => x.id === id);
    assert.equal(e.type, type);
    assert.deepEqual(controller.selected, [id]);
    controller.setLabel(id, 'Renamed');
    assert.equal(elements().find((x) => x.id === id).label, 'Renamed');
    controller.removeSelection();
    assert.ok(!elements().some((x) => x.id === id));
  }
});

test('a click with nothing selected adds to the root; with a selection it nests inside it', () => {
  const { editor, controller, root } = setup();
  const start = editor.entries().length;
  const a = controller.addComponent('panel');
  controller.select(null);
  const b = controller.addComponent('button');
  assert.deepEqual(root().children.map((c) => c.id), [a, b]);
  const c = controller.addComponent('label');
  assert.deepEqual(root().children[1].children.map((x) => x.id), [c], 'inside the selected button');
  assert.deepEqual(controller.selected, [c]);
  assert.equal(editor.entries().length, start + 3, 'one entry each');
});

test('a drop puts the piece before or after a sibling by the insertion point and shows a line while over', () => {
  const { editor, controller, root, box } = setup();
  const a = controller.addComponent('panel');
  controller.select(null);
  const b = controller.addComponent('panel');
  controller.select(null);
  const at = { x: box(a).x + 100, y: box(a).y + 2 };
  controller.dragOver(at);
  assert.equal(controller.overlay().insertion.y, box(a).y, 'the line sits at the top of a');
  const entries = editor.entries().length;
  const c = controller.addComponent('button', at);
  assert.deepEqual(root().children.map((x) => x.id), [c, a, b]);
  assert.equal(editor.entries().length, entries + 1);
  assert.equal(controller.overlay().insertion, null, 'the line goes after the drop');
  controller.dragOver({ x: 100, y: 100 });
  controller.dragLeave();
  assert.equal(controller.overlay().insertion, null);
  editor.undo();
  assert.deepEqual(root().children.map((x) => x.id), [a, b]);
  assert.equal(controller.addComponent('nope'), null);
});

test('items of a multi-item component are edited as lines', () => {
  const { controller, elements } = setup();
  const id = controller.addComponent('radioGroup');
  assert.equal(controller.properties().items.length, 3);
  controller.setItems(id, 'Yes\nNo');
  assert.deepEqual(elements().find((e) => e.id === id).items, ['Yes', 'No']);
  assert.equal(controller.properties().items.length, 2);
  const noItems = controller.addComponent('toggle');
  assert.equal(controller.properties().items, null, `${noItems} has no items`);
});

test('with no screen, adding does nothing', () => {
  const { editor, controller } = setup();
  editor.reset();
  assert.equal(controller.addComponent('button'), null);
});

test('the palette has a thumbnail plan for every component and pattern, fitted inside 40 by 24', async () => {
  const { thumbnailPlan, THUMB } = await import('../web/screen-editor/thumbnail.js');
  const { patternList } = await import('../web/screen-editor/palette.js');
  const pieces = [
    ...paletteGroups().flatMap((g) => g.entries.map((e) => ['component', e.type])),
    ...patternList().map((p) => ['pattern', p.id]),
  ];
  for (const [kind, id] of pieces) {
    const plan = thumbnailPlan(kind, id);
    assert.ok(plan && plan.elements.length > 0, `${kind} ${id}`);
    assert.ok(plan.w * plan.scale <= THUMB.w + 1e-9 && plan.h * plan.scale <= THUMB.h + 1e-9, `${kind} ${id} fits`);
  }
  assert.equal(thumbnailPlan('pattern', 'popup').elements.length, 6);
  assert.equal(thumbnailPlan('pattern', 'popup').root.children[0].id, PATTERNS.popup.root.id, 'a pattern is drawn from its tree');
  assert.equal(thumbnailPlan('component', 'nope'), null);
});

// A bare-bones document: enough for the palette to build, click and read back.
function fakeDocument() {
  const make = (tag) => {
    const el = { tag, children: [], style: {}, dataset: {}, attrs: {}, listeners: {}, hidden: false, className: '', textContent: '' };
    el.append = (...kids) => { el.children.push(...kids); };
    el.setAttribute = (k, v) => { el.attrs[k] = v; };
    el.addEventListener = (type, fn) => { el.listeners[type] = fn; };
    return el;
  };
  return { createElement: make };
}
const walk = (el, fn) => { fn(el); el.children.forEach((c) => walk(c, fn)); };

test('a palette group folds and unfolds from its heading, and a remount keeps the state', async () => {
  const { createPalette, createFoldState } = await import('../web/screen-editor/palette.js');
  const realDocument = globalThis.document;
  globalThis.document = fakeDocument();
  try {
    const fold = createFoldState();
    const mount = () => {
      const host = fakeDocument().createElement('div');
      createPalette(host, { onAddComponent() {}, onAddPattern() {}, fold });
      const sections = host.children[0].children;
      const body = (i) => sections[i].children[1];
      const toggle = (i) => { let found; walk(sections[i].children[0], (e) => { if (e.className === 'se-fold') found = e; }); return found; };
      return { sections, body, toggle };
    };
    const first = mount();
    assert.equal(first.sections.length, 6, 'five groups and Patterns');
    assert.ok(first.sections.every((_, i) => first.body(i).hidden === false), 'all start open');
    first.toggle(1).listeners.click();
    assert.equal(first.body(1).hidden, true);
    assert.equal(first.toggle(1).attrs['aria-expanded'], 'false');
    assert.equal(first.body(0).hidden, false);
    const second = mount();
    assert.equal(second.body(1).hidden, true, 'still folded after a remount');
    second.toggle(1).listeners.click();
    assert.equal(second.body(1).hidden, false);
    assert.equal(mount().body(1).hidden, false);
  } finally {
    globalThis.document = realDocument;
  }
});

test('the palette groups and the renderer table are frozen', async () => {
  const { GROUPS } = await import('../web/screen-editor/palette.js');
  const { RENDERERS } = await import('../web/wireframe/index.js');
  assert.ok(Object.isFrozen(GROUPS) && Object.isFrozen(GROUPS[0]) && Object.isFrozen(GROUPS[0].types));
  assert.ok(Object.isFrozen(RENDERERS));
});
