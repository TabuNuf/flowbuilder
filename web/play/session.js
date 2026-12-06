// One Play session with no DOM: the current screen, the stack Back walks, and the note a dead end leaves.
// The current screen is also the page's selected screen, so Flow highlights it and Screens opens it.
// Play never changes the layout or the flow; a click only changes condition values, through the Editor so they are saved,
// and the inputs' state (inputs.js), which is kept here only.
import { next, startScreenId } from '/domain/flow/index.js';
import { findElement } from '/domain/screens/index.js';
import { InputState } from './inputs.js';

export class PlaySession {
  #editor;
  #selection;
  #stack = [];
  #inputs = new InputState(); // the inputs' look while Play is open; never saved
  screenId = null;
  note = '';

  constructor({ editor, selection }) {
    this.#editor = editor;
    this.#selection = selection;
  }

  // Begins on the selected screen, else the start screen; Back has nothing to go to yet.
  start() {
    this.#stack = [];
    this.note = '';
    this.#go(startScreenId(this.#editor.state().flow, this.#selection.get()));
  }

  get canBack() { return this.#stack.length > 0; }

  // What to draw: the screen with its size and elements, which elements are linked, the Back state and the note.
  snapshot() {
    const state = this.#editor.state();
    const node = state.flow.nodes.find((n) => n.id === this.screenId);
    const layout = state.screens[this.screenId];
    if (!node || !layout) return { screen: null, canBack: this.canBack, note: this.note, inputs: {} };
    return { screen: { id: node.id, name: node.name, size: layout.size, root: layout.root }, canBack: this.canBack, note: this.note, inputs: this.#inputs.map() };
  }

  // A click on an element: an input changes its state first (`hit.index` is the item pressed), then an action, if one
  // drives it, is followed. Returns 'moved', 'dead-end', 'changed' (an input only) or 'ignored'.
  click(elementId, hit = {}) {
    const state = this.#editor.state();
    const layout = state.screens[this.screenId];
    const element = layout ? findElement(layout.root, elementId) : null;
    if (!element) return 'ignored';
    const isInput = this.#inputs.press(element, hit);
    if (element.actionId === undefined) return isInput ? 'changed' : 'ignored';
    const result = next(state.flow, element.actionId, state.flow.conditions);
    if (result.deadEnd) {
      this.note = result.deadEnd;
      return 'dead-end';
    }
    const changed = Object.keys(result.conditions).filter((name) => (state.flow.conditions[name] === true) !== (result.conditions[name] === true));
    if (changed.length > 0) {
      const values = Object.fromEntries(changed.map((name) => [name, result.conditions[name] === true]));
      this.#editor.clickAction(element.actionId, values);
    }
    this.#stack.push(this.screenId);
    this.note = '';
    this.#go(result.screenId);
    return 'moved';
  }

  // A slider's knob dragged to `fraction` (0 to 1) of its track.
  drag(id, fraction) { this.#inputs.drag(id, fraction); }

  // A key for the focused text field; true when it was used.
  type(key) { return this.#inputs.type(key); }

  // Returns to the previous screen, skipping any that is gone (deleted or undone meanwhile).
  back() {
    const flow = this.#editor.state().flow;
    while (this.#stack.length > 0) {
      const id = this.#stack.pop();
      if (flow.nodes.some((n) => n.id === id && n.type === 'screen')) {
        this.note = '';
        this.#go(id);
        return true;
      }
    }
    return false;
  }

  // After a change elsewhere (undo, a screen deleted): start again if the current screen is gone.
  onModelChanged() {
    const flow = this.#editor.state().flow;
    if (this.screenId && !flow.nodes.some((n) => n.id === this.screenId && n.type === 'screen')) this.start();
  }

  #go(id) {
    this.screenId = id;
    this.#selection.select(id);
  }
}
