// The properties panel's content and edits for the open screen: what it shows for the selection, and each field committed
// as one Editor command. host: {editor, screenId(), screen(), selected(), element(id), elements(), boxes(), apply(result), changed()}.
import { SIZE_PRESETS, ROOT_ID } from '/domain/screens/index.js';
import { elementProps, leadsTo, groupProps, sharedStyle, sharedUnit, ownKeys } from './props-model.js';
import { parentContent } from './hits.js';

export class PropertyEdits {
  #h;

  constructor(host) { this.#h = host; }

  // The panel's content for the selection; null when nothing is selected, the shared fields for several.
  properties() {
    const h = this.#h;
    if (h.selected().length > 1) return groupProps(h.elements());
    const e = h.element(h.selected()[0] ?? null);
    if (!e) return null;
    return elementProps(e, h.boxes()[e.id], leadsTo(h.editor.state().flow, h.screenId(), e));
  }

  // The layout section's content: the selection's style, or the screen root's with nothing selected.
  layout() {
    const h = this.#h;
    if (h.selected().length > 1) return { id: [...h.selected()], ...sharedStyle(h.elements()), ...sharedUnit(h.elements()), isRoot: false };
    const e = h.element(h.selected()[0] ?? null);
    const root = h.screen()?.root;
    return e ? { id: e.id, style: e.style ?? {}, own: ownKeys(e), unit: e.unit ?? 'px', isRoot: false } : root ? { id: ROOT_ID, style: root.style ?? {}, own: ownKeys(root), isRoot: true } : null;
  }

  // One layout field committed: a partial style for the element, the root, or a list of ids (several selected).
  setStyle(id, partial) {
    const h = this.#h;
    if (Array.isArray(id)) h.apply(h.editor.setElementsStyle(h.screenId(), id.filter((x) => h.element(x)), partial));
    else if (id === ROOT_ID || h.element(id)) h.apply(h.editor.setElementStyle(h.screenId(), id, partial));
    h.changed();
  }

  // The Unit field committed on one element or a list of ids: width and height convert from the measured boxes, one entry.
  setUnit(id, unit) {
    const h = this.#h;
    const root = h.screen()?.root;
    const items = (Array.isArray(id) ? id : [id]).filter((x) => h.element(x))
      .map((x) => ({ id: x, measure: { box: h.boxes()[x], parent: parentContent(root, h.boxes(), x) } }));
    if (items.length === 1) h.apply(h.editor.setElementUnit(h.screenId(), items[0].id, unit, items[0].measure));
    else if (items.length) h.apply(h.editor.setElementsUnit(h.screenId(), items, unit));
    h.changed();
  }

  setLabel(id, text) {
    const h = this.#h;
    const e = h.element(id);
    if (e && text !== e.label) h.apply(h.editor.setElementLabel(h.screenId(), id, text));
    h.changed();
  }

  setType(id, type) {
    const h = this.#h;
    const e = h.element(id);
    if (e && type !== e.type) h.apply(h.editor.setElementType(h.screenId(), id, type));
    h.changed();
  }

  // One line per item; empty lines are dropped.
  setItems(id, text) {
    const h = this.#h;
    const items = String(text).split('\n').map((line) => line.trim()).filter(Boolean);
    const e = h.element(id);
    if (e && JSON.stringify(items) !== JSON.stringify(e.items)) h.apply(h.editor.setElementItems(h.screenId(), id, items));
    h.changed();
  }

  setSize(value) {
    const h = this.#h;
    const preset = SIZE_PRESETS.find((s) => s.id === value);
    const size = h.screen()?.size;
    if (preset && size && (preset.w !== size.w || preset.h !== size.h)) h.apply(h.editor.setCanvasSize(h.screenId(), preset.w, preset.h));
    h.changed();
  }
}
