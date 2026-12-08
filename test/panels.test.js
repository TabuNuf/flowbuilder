import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/web.js';
import { Editor } from '../src/domain/editor/index.js';
import { historyRows } from '../web/history-panel/rows.js';
import { binRows, restoreNote } from '../web/bin-panel/rows.js';
import { historyShortcut, isTyping, createHistoryKeys } from '../web/shell/keys.js';

const key = (k, extra = {}) => ({ key: k, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, preventDefault() { this.prevented = true; }, ...extra });

test('the history list is newest first and marks the current and the undone entries', () => {
  const ed = new Editor();
  ed.addNode('screen', { name: 'Menu' });
  ed.addNode('action', { name: 'Play' });
  ed.undo();
  const rows = historyRows(ed.entries(), ed.index);
  assert.deepEqual(rows.map((r) => r.label), ['Add action "Play"', 'Add screen "Menu"', 'New flow']);
  assert.deepEqual(rows.map((r) => r.index), [2, 1, 0]);
  assert.deepEqual(rows.map((r) => r.current), [false, true, false]);
  assert.deepEqual(rows.map((r) => r.undone), [true, false, false]);
});

test('clicking a history row returns to that entry', () => {
  const ed = new Editor();
  ed.addNode('screen', { name: 'A' });
  ed.addNode('screen', { name: 'B' });
  ed.addNode('screen', { name: 'C' });
  const rows = historyRows(ed.entries(), ed.index);
  ed.jumpTo(rows[2].index); // the "Add screen A" row
  assert.deepEqual(ed.state().flow.nodes.map((n) => n.name), ['A']);
  assert.equal(historyRows(ed.entries(), ed.index)[2].current, true);
});

test('the bin lists a deleted screen with its actions and restores it with its layout', () => {
  const ed = new Editor();
  const s = ed.addNode('screen', { name: 'Menu' }).id;
  ed.addNode('screen', { name: 'Other' });
  const a = ed.addNode('action', { name: 'Play' }).id;
  ed.addLink(s, a);
  ed.addElement(s, 'heading', { x: 8, y: 8, w: 200, h: 40, label: 'Title' });
  const before = ed.state().screens[s];
  ed.removeNode(s);
  const rows = binRows(ed.state().flow);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'Menu');
  assert.deepEqual(rows[0].actions, ['Play']);
  assert.equal(rows[0].hasLayout, true);
  assert.ok(!ed.state().screens[s]);
  const res = ed.restoreFromBin(rows[0].id);
  assert.equal(res.ok, true);
  assert.equal(restoreNote(res), 'Restored');
  assert.deepEqual(ed.state().screens[s], before);
  assert.deepEqual(binRows(ed.state().flow), []);
  assert.equal(ed.entries().at(-1), 'Restore "Menu"');
  ed.undo();
  assert.equal(binRows(ed.state().flow).length, 1);
});

test('the restore note names a refusal and dropped links', () => {
  assert.equal(restoreNote({ ok: false, reason: 'Nothing in the bin with that id' }), 'Nothing in the bin with that id');
  assert.match(restoreNote({ ok: true, droppedLinks: 2 }), /2 links/);
  assert.match(restoreNote({ ok: true, droppedLinks: 1 }), /1 link /);
});

test('undo and redo shortcuts follow the platform modifier only', () => {
  assert.equal(historyShortcut(key('z', { metaKey: true }), 'MacIntel'), 'undo');
  assert.equal(historyShortcut(key('Z', { metaKey: true, shiftKey: true }), 'MacIntel'), 'redo');
  assert.equal(historyShortcut(key('z', { ctrlKey: true }), 'MacIntel'), null);
  assert.equal(historyShortcut(key('z', { ctrlKey: true }), 'Win32'), 'undo');
  assert.equal(historyShortcut(key('z', { ctrlKey: true, shiftKey: true }), 'Win32'), 'redo');
  assert.equal(historyShortcut(key('z', { metaKey: true }), 'Win32'), null);
  assert.equal(historyShortcut(key('z'), 'Win32'), null);
  assert.equal(historyShortcut(key('x', { ctrlKey: true }), 'Win32'), null);
});

test('typing in a field or an open dialog is not a shortcut', () => {
  const none = { querySelector: () => null };
  const dialog = { querySelector: (sel) => (sel === 'dialog[open]' ? {} : null) };
  assert.equal(isTyping({ target: { tagName: 'INPUT' } }, none), true);
  assert.equal(isTyping({ target: { tagName: 'textarea' } }, none), true);
  assert.equal(isTyping({ target: { tagName: 'DIV', isContentEditable: true } }, none), true);
  assert.equal(isTyping({ target: { tagName: 'DIV' } }, none), false);
  assert.equal(isTyping({ target: { tagName: 'INPUT', type: 'text' } }, none), true);
  assert.equal(isTyping({ target: { tagName: 'INPUT', type: 'checkbox' } }, none), false, 'a switch is not a text field');
  assert.equal(isTyping({ target: { tagName: 'DIV' } }, dialog), true);
});

test('the history keys undo and redo on the editor, and leave a text field alone', () => {
  const ed = new Editor();
  ed.addNode('screen', { name: 'A' });
  const doc = { querySelector: () => null };
  const handle = createHistoryKeys(ed, { platform: 'MacIntel', doc });
  const undo = key('z', { metaKey: true, target: { tagName: 'BODY' } });
  assert.equal(handle(undo), true);
  assert.equal(undo.prevented, true);
  assert.equal(ed.state().flow.nodes.length, 0);
  assert.equal(handle(key('z', { metaKey: true, shiftKey: true, target: { tagName: 'BODY' } })), true);
  assert.equal(ed.state().flow.nodes.length, 1);
  const typing = key('z', { metaKey: true, target: { tagName: 'INPUT' } });
  assert.equal(handle(typing), false);
  assert.notEqual(typing.prevented, true);
  assert.equal(ed.state().flow.nodes.length, 1);
});

test('the shell exports isMod and isTyping, and the modes take isTyping instead of their own check', async () => {
  const shell = await import('../web/shell/index.js');
  assert.deepEqual(Object.keys(shell).sort(), ['createShell', 'hasModifier', 'isFree', 'isMod', 'isTyping', 'isZoomWheel']);
  const { readFileSync } = await import('node:fs');
  for (const file of ['../web/flow-editor/index.js', '../web/screen-editor/index.js']) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.match(source, /isTyping\(e\)/);
    assert.doesNotMatch(source, /dialog\[open\]/, `${file} keeps no typing check of its own`);
  }
});

test('the Electron shell denies permissions, guards the navigation URL and opens outside links in the browser', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../electron/main.js', import.meta.url), 'utf8');
  assert.match(source, /session\.defaultSession\.setPermissionRequestHandler\(.*callback\(false\)/);
  assert.match(source, /try \{\s*parsed = new URL\(target\)/);
  assert.match(source, /will-navigate[\s\S]*shell\.openExternal/);
});

// The layer tree: rows, the drop rule, and the controller's one-step move.
function layerSetup() {
  const editor = new Editor();
  const screen = editor.addNode('screen', { name: 'Main' }).id;
  const box = editor.addElement(screen, 'panel').id;
  const inner = editor.addElement(screen, 'button', { parentId: box }).id;
  const other = editor.addElement(screen, 'label').id;
  editor.setElementStyle(screen, other, { position: 'absolute' });
  return { editor, screen, box, inner, other, root: () => editor.state().screens[screen].root };
}

test('the layer rows list the tree indented, with the position mark and the selection', async () => {
  const { layerRows } = await import('../web/screen-editor/layers.js');
  const { root, box, inner, other } = layerSetup();
  const rows = layerRows(root(), inner);
  assert.deepEqual(rows.map((r) => [r.id === 'root' ? 'root' : r.id, r.depth]), [['root', 0], [box, 1], [inner, 2], [other, 1]]);
  assert.deepEqual(rows.map((r) => r.position), [null, 'relative', 'relative', 'absolute']);
  assert.deepEqual(rows.map((r) => r.selected), [false, false, true, false]);
  assert.equal(layerRows(root(), null)[0].selected, true, 'the root row is selected with nothing else');
});

test('a row drop is before on the upper third, after on the lower, and inside in the middle', async () => {
  const { layerDrop } = await import('../web/screen-editor/layers.js');
  const { root, box, inner, other } = layerSetup();
  assert.deepEqual(layerDrop(root(), box, 0.1, other), { parentId: 'root', index: 0 });
  assert.deepEqual(layerDrop(root(), box, 0.9, other), { parentId: 'root', index: 1 });
  assert.deepEqual(layerDrop(root(), other, 0.1, box), { parentId: 'root', index: 0 }, 'the dragged one is out of the siblings');
  assert.deepEqual(layerDrop(root(), box, 0.5, other), { parentId: box, index: 1 });
  assert.deepEqual(layerDrop(root(), inner, 0.9, other), { parentId: box, index: 1 });
  assert.deepEqual(layerDrop(root(), 'root', 0.1, other), { parentId: 'root', index: 1 }, 'the root row takes children only');
  assert.equal(layerDrop(root(), 'nope', 0.5, other), null);
});

test('a click on a row selects through the controller; the root row clears; a row drag is one undo step; a bad move shows the reason', async () => {
  const { ScreenController } = await import('../web/screen-editor/controller.js');
  const { createSelection } = await import('../web/selection/index.js');
  const { layerDrop } = await import('../web/screen-editor/layers.js');
  const { editor, box, inner, other, root } = layerSetup();
  const notes = [];
  const controller = new ScreenController({ editor, selection: createSelection({ editor }), getSize: () => ({ w: 960, h: 540 }), ui: { changed() {}, notify: (t) => notes.push(t) } });
  controller.select(inner);
  assert.deepEqual(controller.selected, [inner]);
  controller.select(null);
  assert.deepEqual(controller.selected, []);
  const entries = editor.entries().length;
  const to = layerDrop(root(), box, 0.5, other);
  controller.moveElement(other, to.parentId, to.index);
  assert.deepEqual(root().children[0].children.map((c) => c.id), [inner, other]);
  assert.equal(editor.entries().length, entries + 1);
  editor.undo();
  assert.deepEqual(root().children.map((c) => c.id), [box, other]);
  const into = layerDrop(root(), inner, 0.5, box);
  const count = editor.entries().length;
  controller.moveElement(box, into.parentId, into.index);
  assert.equal(notes.length, 1, 'the refusal is shown');
  assert.equal(editor.entries().length, count, 'a refused move records nothing');
});

test('the layout model groups the settings in order, shows offsets only when absolute, greys defaults, and the root takes few', async () => {
  const { layoutModel, styleChange } = await import('../web/screen-editor/layout-panel.js');
  const names = (m) => m.map((g) => g.name);
  const rel = layoutModel({ width: 200, flexDirection: 'row' });
  assert.deepEqual(names(rel), ['Position', 'Size', 'Children', 'Item', 'Spacing']);
  assert.deepEqual(rel[0].fields.map((f) => f.key), ['position']);
  assert.equal(rel[1].fields.find((f) => f.key === 'width').value, '200');
  assert.equal(rel[1].fields.find((f) => f.key === 'width').isDefault, false);
  assert.equal(rel[1].fields.find((f) => f.key === 'height').isDefault, true);
  assert.equal(rel[2].fields.find((f) => f.key === 'flexDirection').value, 'row');
  assert.equal(rel[4].fields.length, 8, 'four margins and four paddings');
  const abs = layoutModel({ position: 'absolute', left: 8 });
  assert.deepEqual(abs[0].fields.map((f) => f.key), ['position', 'left', 'top', 'right', 'bottom']);
  const root = layoutModel({}, { isRoot: true });
  assert.deepEqual(names(root), ['Children', 'Spacing']);
  assert.equal(root[1].fields.length, 4, 'padding only');
  assert.deepEqual(styleChange('width', ''), { width: null });
  assert.deepEqual(styleChange('width', '50%'), { width: '50%' });
  assert.deepEqual(rel[1].fields.map((f) => f.key).slice(0, 2), ['unit', 'width'], 'the Unit select comes first in Size');
  assert.deepEqual([rel[1].fields[0].value, rel[1].fields[0].options], ['px', ['px', '%']]);
  assert.equal(layoutModel({}, { unit: '%' })[1].fields[0].value, '%');
  const mixedUnit = layoutModel({}, { mixedUnit: true })[1].fields[0];
  assert.deepEqual([mixedUnit.value, mixedUnit.mixed], ['', true]);
  assert.equal(root[0].fields.some((f) => f.key === 'unit') || root.flatMap((g) => g.fields).some((f) => f.key === 'unit'), false, 'the screen root has no unit');
  assert.deepEqual(styleChange('unit', '%'), { unit: '%' });
});

test('the layout model greys a key the element does not own and shows its resolved value; own keys are plain', async () => {
  const { layoutModel } = await import('../web/screen-editor/layout-panel.js');
  const fields = (m) => Object.fromEntries(m.flatMap((g) => g.fields).map((f) => [f.key, f]));
  const f = fields(layoutModel({ width: 120, flexDirection: 'row' }, { own: ['flexDirection'] }));
  assert.deepEqual([f.width.value, f.width.isDefault], ['120', true], 'the standard gave the width: greyed, value shown');
  assert.deepEqual([f.flexDirection.value, f.flexDirection.isDefault], ['row', false], 'own: plain');
  assert.equal(fields(layoutModel({}, { own: ['unit'] })).unit.isDefault, false, 'an own unit is plain');
  assert.equal(fields(layoutModel({}, { own: [] })).unit.isDefault, true);
});

test('the panel reads own from the editor: standard keys grey, own keys plain, several selected grey only when none owns it', async () => {
  const { propertiesModel, elementProps, groupProps, sharedStyle } = await import('../web/screen-editor/props-model.js');
  const a = { id: 'a', type: 'button', label: 'A', style: { backgroundColor: '#ff0000', width: 100 }, own: ['width'] };
  const b = { id: 'b', type: 'button', label: 'B', style: { backgroundColor: '#ff0000', width: 100 }, own: [] };
  const p = elementProps(a);
  assert.deepEqual([p.ownColours.backgroundColor, p.colours.backgroundColor], [false, '#ff0000'], 'colour from the standard: greyed, value kept');
  assert.equal(elementProps({ ...a, own: ['backgroundColor'] }).ownColours.backgroundColor, true);
  assert.deepEqual(sharedStyle([a, b]).own, ['width'], 'one owns it: plain');
  assert.deepEqual(sharedStyle([b, { ...b, id: 'c' }]).own, [], 'none owns it: greyed');
  assert.equal(groupProps([a, { ...b, own: ['backgroundColor'] }]).ownColours.backgroundColor, true);
  assert.equal(groupProps([a, b]).ownColours.backgroundColor, false);
  assert.ok(propertiesModel({ screenId: 's', props: p }).sections.includes('colour'));
});

test('each layout change is one setElementStyle, an empty selection edits the root, and a bad length shows the reason', async () => {
  const { ScreenController } = await import('../web/screen-editor/controller.js');
  const { createSelection } = await import('../web/selection/index.js');
  const { styleChange } = await import('../web/screen-editor/layout-panel.js');
  const { editor, screen, box, root } = layerSetup();
  const notes = [];
  const controller = new ScreenController({ editor, selection: createSelection({ editor }), getSize: () => ({ w: 960, h: 540 }), ui: { changed() {}, notify: (t) => notes.push(t) } });
  const find = () => root().children.find((c) => c.id === box);
  controller.select(box);
  assert.equal(controller.layout().id, box);
  const set = (key, text) => controller.setStyle(controller.layout().id, styleChange(key, text));
  const before = editor.entries().length;
  const changes = [['position', 'absolute'], ['left', '24'], ['top', '10%'], ['width', '300'], ['minWidth', '100'], ['flexDirection', 'row'], ['flexWrap', 'wrap'], ['justifyContent', 'center'], ['alignSelf', 'center'], ['flexGrow', '1'], ['flexBasis', '50%'], ['marginLeft', '4'], ['paddingTop', '8']];
  changes.forEach(([key, text], i) => {
    set(key, text);
    assert.equal(editor.entries().length, before + i + 1, `${key} is one entry`);
  });
  assert.deepEqual([find().style.position, find().style.left, find().style.top, find().style.flexGrow, find().style.flexBasis], ['absolute', 24, '10%', 1, '50%']);
  assert.match(editor.entries().at(-1), /^Change layout of/);
  set('left', '');
  assert.equal(find().style.left, undefined, 'an empty field clears it');
  assert.equal(notes.length, 0);
  const count = editor.entries().length;
  set('width', 'wide');
  assert.equal(notes.length, 1);
  assert.match(notes[0], /Width/);
  assert.equal(editor.entries().length, count, 'a refused length records nothing');
  controller.select(null);
  assert.deepEqual(controller.layout(), { id: 'root', style: {}, own: [], isRoot: true });
  set('flexDirection', 'row');
  set('paddingLeft', '16');
  assert.deepEqual([root().style.flexDirection, root().style.paddingLeft], ['row', 16]);
  set('width', '10');
  assert.equal(notes.length, 2, 'the root has no width setting');
  assert.ok(screen);
});

test('the panel shows only the element with an element selected, and the screen properties otherwise', async () => {
  const { propertiesModel, colourField, rgbToHex } = await import('../web/screen-editor/props-model.js');
  const el = { id: 'e1', type: 'button', typeName: 'Button', items: null };
  assert.deepEqual(propertiesModel({ screenId: 's', props: el }), { mode: 'element', heading: 'Button', sections: ['label', 'type', 'layout', 'colour', 'delete'] });
  assert.ok(!propertiesModel({ screenId: 's', props: el }).sections.includes('size'), 'no canvas size with an element selected');
  assert.deepEqual(propertiesModel({ screenId: 's', props: { ...el, items: ['a'], type: 'list', typeName: 'List' } }).sections, ['label', 'type', 'items', 'layout', 'colour', 'delete'], 'every element has its colours');
  assert.deepEqual(propertiesModel({ screenId: 's', props: null }), { mode: 'screen', heading: 'Screen', sections: ['size', 'layout'] });
  assert.equal(propertiesModel({ screenId: null, props: null }).mode, 'none');
  const ve = propertiesModel({ screenId: 's', props: { ...el, type: 'visualElement', typeName: 'Visual element' } });
  assert.deepEqual(ve.sections, ['label', 'type', 'layout', 'colour', 'delete']);
  assert.deepEqual(colourField(null, '#fdfbf6'), { value: null, shown: '#fdfbf6', isNone: true });
  assert.deepEqual(colourField('#aabbcc', '#fdfbf6'), { value: '#aabbcc', shown: '#aabbcc', isNone: false });
  assert.equal(rgbToHex('rgb(253, 251, 246)'), '#fdfbf6');
  assert.equal(rgbToHex('rgba(0, 0, 0, 0.5)'), '#000000');
  assert.equal(rgbToHex('transparent'), null);
});

test('the controller gives the type name and colour, and a colour change or None is one undo step', async () => {
  const { ScreenController } = await import('../web/screen-editor/controller.js');
  const { createSelection } = await import('../web/selection/index.js');
  const { editor, screen, root } = layerSetup();
  const ve = editor.addElement(screen, 'visualElement').id;
  const controller = new ScreenController({ editor, selection: createSelection({ editor }), getSize: () => ({ w: 960, h: 540 }), ui: { changed() {}, notify() {} } });
  controller.select(ve);
  assert.deepEqual([controller.properties().typeName, controller.properties().color], ['Visual element', null]);
  const before = editor.entries().length;
  controller.setStyle(ve, { backgroundColor: '#ffcc00' });
  assert.equal(editor.entries().length, before + 1);
  assert.equal(controller.properties().color, '#ffcc00');
  controller.setStyle(ve, { backgroundColor: null });
  assert.equal(editor.entries().length, before + 2);
  assert.equal(controller.properties().color, null);
  editor.undo();
  assert.equal(controller.properties().color, '#ffcc00');
  controller.select(null);
  assert.equal(controller.properties(), null, 'nothing selected: the screen properties');
  assert.equal(controller.layout().isRoot, true);
  assert.ok(root());
});

test('Tab and Shift-Tab step through the panel fields in reading order and stay in the panel after a commit rebuilds it', async () => {
  const { nextField, createPanelFocus } = await import('../web/screen-editor/panel-focus.js');
  const keys = ['label', 'type', 'layout:width', 'layout:height', 'delete'];
  assert.equal(nextField(keys, 'type'), 'layout:width');
  assert.equal(nextField(keys, 'layout:width', true), 'type');
  assert.equal(nextField(keys, 'delete'), 'label', 'wraps inside the panel');
  assert.equal(nextField(keys, 'label', true), 'delete');
  assert.equal(nextField([], 'label'), null);
  // A fake panel: a commit on blur rebuilds every control, as the real one does.
  const doc = { activeElement: null };
  let listener = null;
  let fields = [];
  const box = {
    addEventListener: (type, fn) => { listener = fn; },
    querySelectorAll: () => fields,
    contains: (n) => fields.includes(n),
  };
  const focus = createPanelFocus(box, doc);
  const rebuild = () => {
    focus.before();
    fields = keys.map((k) => ({ dataset: { field: k }, disabled: false, focus() { doc.activeElement = this; }, blur() {}, closest() { return this; } }));
    fields[0].blur = () => rebuild(); // the label's value changed: leaving it commits and redraws
    focus.after();
  };
  rebuild();
  fields[0].focus();
  const tab = (shiftKey = false) => listener({ key: 'Tab', shiftKey, target: doc.activeElement, preventDefault() { this.prevented = true; } });
  tab();
  assert.equal(doc.activeElement.dataset.field, 'type', 'the next field, after the commit rebuilt the panel');
  assert.ok(fields.includes(doc.activeElement), 'a field of the new panel');
  tab();
  tab(true);
  assert.equal(doc.activeElement.dataset.field, 'type');
  rebuild();
  assert.equal(doc.activeElement.dataset.field, 'type', 'a rebuild keeps the focused field (Enter commits)');
});

test('colour field splits #rrggbbaa into picker hex and opacity percent, and combines them back', async () => {
  const { splitColour, combineColour, colourField } = await import('../web/colour-field/index.js');
  assert.deepEqual(splitColour('#aabbcc'), { hex: '#aabbcc', opacity: 100 });
  assert.deepEqual(splitColour('#aabbcc80'), { hex: '#aabbcc', opacity: 50 });
  assert.deepEqual(splitColour('#aabbcc00'), { hex: '#aabbcc', opacity: 0 });
  assert.deepEqual(splitColour(null), { hex: null, opacity: 100 });
  assert.equal(combineColour('#AABBCC', 100), '#aabbcc');
  assert.equal(combineColour('#aabbcc', 50), '#aabbcc7f');
  assert.equal(combineColour('#aabbcc', 0), '#aabbcc00');
  assert.equal(combineColour('#aabbcc', '40'), '#aabbcc66');
  assert.equal(colourField('#aabbcc80', '#fdfbf6').shown, '#aabbcc');
  assert.equal(combineColour(splitColour('#aabbcc33').hex, splitColour('#aabbcc33').opacity), '#aabbcc33');
});

test('a folded layer row hides its descendants, only rows with children show an arrow, and a selection unfolds its ancestors', async () => {
  const { layerRows, ancestorIds, createLayerFolds } = await import('../web/screen-editor/layers.js');
  const { root, box, inner, other } = layerSetup();
  const rows = layerRows(root(), null, new Set([box]));
  assert.deepEqual(rows.map((r) => r.id).slice(1), [box, other], 'the folded row keeps itself, loses its child');
  assert.deepEqual(rows.map((r) => r.hasChildren), [false, true, false]);
  assert.deepEqual(rows.map((r) => r.folded), [false, true, false]);
  assert.equal(layerRows(root(), null, new Set([other])).find((r) => r.id === other).folded, false, 'no children, nothing to fold');
  assert.deepEqual(ancestorIds(root(), inner), [box]);
  assert.deepEqual(ancestorIds(root(), box), []);
  const folds = createLayerFolds();
  folds.toggle(box);
  assert.ok(folds.folded.has(box));
  folds.open(ancestorIds(root(), inner));
  assert.equal(layerRows(root(), inner, folds.folded).length, 4, 'selecting the hidden element opens its row');
});

test('the left column is three boxes (screen list, Layers, palette) and the right holds the properties box', async () => {
  const { createColumns } = await import('../web/screen-editor/columns.js');
  const make = () => ({ children: [], className: '', append(...k) { this.children.push(...k); }, replaceChildren(...k) { this.children = k; } });
  const cols = createColumns({ createElement: make });
  assert.equal(cols.left.className, 'se-col', 'the column has no box of its own');
  assert.deepEqual(cols.left.children.map((b) => b.className.split(' ')[0]), ['se-box', 'se-box', 'se-box']);
  assert.deepEqual(cols.left.children, [cols.list, cols.layers, cols.palette]);
  assert.deepEqual(cols.right.children, [cols.props]);
});

test('the dock rule picks the column under the drop point, and the Layers box moves with a marker at its slot', async () => {
  const { dockSide } = await import('../web/screen-editor/layers.js');
  const { createColumns } = await import('../web/screen-editor/columns.js');
  const rects = { left: { x: 0, y: 0, w: 220, h: 600 }, right: { x: 700, y: 0, w: 260, h: 600 } };
  assert.equal(dockSide({ x: 100, y: 300 }, rects), 'left');
  assert.equal(dockSide({ x: 800, y: 10 }, rects), 'right');
  assert.equal(dockSide({ x: 400, y: 300 }, rects), null, 'the canvas leaves it in place');
  const make = () => ({ children: [], className: '', append(...k) { this.children.push(...k); }, replaceChildren(...k) { this.children = k; } });
  const cols = createColumns({ createElement: make });
  assert.deepEqual(cols.left.children, [cols.list, cols.layers, cols.palette]);
  cols.mark('right');
  assert.equal(cols.right.children.at(-1).className, 'se-dock-marker', 'the marker sits below the properties box');
  cols.dock('right');
  assert.deepEqual(cols.right.children, [cols.props, cols.layers]);
  assert.deepEqual(cols.left.children, [cols.list, cols.palette]);
  cols.mark('left');
  assert.deepEqual(cols.left.children.map((c) => c.className), ['se-box se-box-list', 'se-dock-marker', 'se-box se-box-palette'], 'between the list and the palette');
  assert.equal(createColumns({ createElement: make }, { dock: 'right' }).docked, 'right', 'read on mount');
});
