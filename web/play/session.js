// One Play session with no DOM: the current screen, the stack Back walks, and the note a dead end leaves.
// The current screen is also the page's selected screen, so Flow highlights it and Screens opens it.
// Play never changes the layout or the flow; a click only changes condition values, through the Editor so they are saved.
import { next, startScreenId } from '/domain/flow/index.js';
import { flatten, findElement } from '/domain/screens/index.js';

export class PlaySession {
  #editor;
  #selection;
  #stack = [];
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
    if (!node || !layout) return { screen: null, canBack: this.canBack, note: this.note };
    // `elements` flattens the tree for the flat drawing until T-005.5 draws the tree itself.
    return { screen: { id: node.id, name: node.name, size: layout.size, root: layout.root, elements: flatten(layout.root) }, canBack: this.canBack, note: this.note };
  }

  // A click on an element: nothing unless an action drives it. Returns 'moved', 'dead-end' or 'ignored'.
  click(elementId) {
    const state = this.#editor.state();
    const layout = state.screens[this.screenId];
    const element = layout ? findElement(layout.root, elementId) : null;
    if (!element || element.actionId === undefined) return 'ignored';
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
