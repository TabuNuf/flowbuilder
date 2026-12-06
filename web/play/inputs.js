// What Play's inputs show while it is open, with no DOM: state by element id ({checked, index, open, value, text, focus}),
// changed by a press, a drag or typing. Never an Editor command and never saved; the session that owns it is dropped with Play.
export class InputState {
  #by = new Map();
  #focus = null;

  // The state as a plain object by element id, the wireframe renderer's `state` option.
  map() {
    const out = {};
    for (const [id, st] of this.#by) out[id] = { ...st, ...(id === this.#focus ? { focus: true } : {}) };
    if (this.#focus && !out[this.#focus]) out[this.#focus] = { focus: true };
    return out;
  }

  #set(id, patch) { this.#by.set(id, { ...(this.#by.get(id) ?? {}), ...patch }); }
  #get(id) { return this.#by.get(id) ?? {}; }

  // A press on an element; `hit.index` is the item pressed in a multi-item component. True when the element is an input.
  press(element, hit = {}) {
    const { id, type } = element;
    if (type !== 'textField') this.#focus = null;
    const st = this.#get(id);
    switch (type) {
      case 'toggle': this.#set(id, { checked: st.checked === false }); return true;
      case 'checkbox': this.#set(id, { checked: !st.checked }); return true;
      case 'radioGroup':
      case 'tabs':
        if (Number.isInteger(hit.index)) this.#set(id, { index: hit.index });
        return true;
      case 'dropdown':
        if (Number.isInteger(hit.index)) this.#set(id, { index: hit.index, open: false });
        else this.#set(id, { open: !st.open });
        return true;
      case 'textField': this.#focus = id; return true;
      case 'slider': return true;
      default: return false;
    }
  }

  // A slider's knob at `fraction` (0 to 1) along its track: 0 to 100.
  drag(id, fraction) { this.#set(id, { value: Math.round(Math.min(1, Math.max(0, fraction)) * 100) }); }

  get typing() { return this.#focus !== null; }

  // A key for the focused text field; true when it was used.
  type(key) {
    if (!this.#focus) return false;
    const text = this.#get(this.#focus).text ?? '';
    if (key === 'Backspace') this.#set(this.#focus, { text: text.slice(0, -1) });
    else if (key.length === 1) this.#set(this.#focus, { text: text + key });
    else if (key === 'Enter' || key === 'Escape') this.#focus = null;
    else return false;
    return true;
  }
}
