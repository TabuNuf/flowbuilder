// The editor facade: the one place the page changes the flow and screens, so every change is recorded and undoable.
// History is kept for the session only; toJSON() never includes it.
import { FlowGraph } from '../flow/index.js';
import { ScreenSet } from '../screens/index.js';
import { COMMANDS } from './commands.js';

const CAP = 200;

export class Editor {
  #flow = new FlowGraph();
  #screens = new ScreenSet();
  #entries = [];
  #index = 0;
  #listeners = new Set();

  constructor() {
    for (const name of Object.keys(COMMANDS)) {
      this[name] = (...args) => {
        const command = COMMANDS[name];
        const label = command.label({ flow: this.#flow, screens: this.#screens }, ...args);
        return this.#run(label, (model) => command.act(model, ...args));
      };
    }
    this.#startHistory('New flow');
  }

  get index() { return this.#index; }
  get canUndo() { return this.#index > 0; }
  get canRedo() { return this.#index < this.#entries.length - 1; }

  // Plain data for the page to draw from: never the model itself. Screens are resolved, each element with `own`, the keys it sets itself.
  state() {
    return {
      flow: this.#flow.toJSON(),
      screens: Object.fromEntries(this.#screens.ids().map((id) => [id, this.#screens.get(id)])),
      standards: this.#screens.standards(),
      conditions: this.#flow.conditionList(),
    };
  }

  // Applies a change, brings the screens in step with the flow and records it unless it was refused or changed nothing.
  #run(label, fn) {
    const result = fn({ flow: this.#flow, screens: this.#screens });
    if (result && result.ok === false) {
      this.#restore(this.#entries[this.#index].json);
      return result;
    }
    this.#screens.sync(this.#flow);
    const json = this.#snapshot();
    if (json === this.#entries[this.#index].json) return result;
    this.#entries.length = this.#index + 1;
    this.#entries.push({ label, json });
    if (this.#entries.length > CAP) this.#entries.shift();
    this.#index = this.#entries.length - 1;
    this.#emit('change', label);
    return result;
  }

  undo() { return this.canUndo ? this.jumpTo(this.#index - 1) : false; }
  redo() { return this.canRedo ? this.jumpTo(this.#index + 1) : false; }

  // The labels in order, oldest first; the first is the state the session began with.
  entries() { return this.#entries.map((e) => e.label); }

  jumpTo(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.#entries.length) return false;
    const kind = index < this.#index ? 'undo' : index > this.#index ? 'redo' : 'jump';
    this.#index = index;
    this.#restore(this.#entries[index].json);
    this.#emit(kind, this.#entries[index].label);
    return true;
  }

  // Replaces everything with a flow file and starts a new history. Throws on a file that is not a flow, changing nothing.
  load(data) {
    if (!data || typeof data !== 'object') throw new Error('Not a Flow Builder file');
    const flow = FlowGraph.fromJSON(data.flow);
    const screens = data.screens === undefined ? new ScreenSet() : ScreenSet.fromJSON(data.screens);
    screens.sync(flow);
    this.#flow = flow;
    this.#screens = screens;
    this.#startHistory('Opened');
    this.#emit('load', 'Opened');
  }

  // New empty flow, history cleared.
  reset() {
    this.#flow = new FlowGraph();
    this.#screens = new ScreenSet();
    this.#startHistory('New flow');
    this.#emit('load', 'New flow');
  }

  // The library's standards (type to flat entry) as the current flow's starting state: the library wins per type, types
  // only the flow has stay. History restarts here, so it is no undo step; emits `standards`. Returns the merged set.
  adoptStandards(standards) {
    const current = this.#screens.standards();
    for (const [type, entry] of Object.entries(standards ?? {})) {
      if (!entry || typeof entry !== 'object' || JSON.stringify(entry) === JSON.stringify(current[type])) continue;
      const { label, items, children, unit, ...style } = entry;
      this.#screens.setStandard(type, { style, unit, label, items, children }); // a refused entry keeps the flow's
    }
    this.#startHistory(this.#entries[0].label);
    this.#emit('standards', 'Standards from the library');
    return this.#screens.standards();
  }

  toJSON() {
    return JSON.parse(JSON.stringify({ version: 1, flow: this.#flow.toJSON(), screens: this.#screens.toJSON() }));
  }

  // Calls handler({kind, label, state}) after every change: kind is change, undo, redo, jump, load or standards. Returns an unsubscribe function.
  onChanged(handler) {
    this.#listeners.add(handler);
    return () => this.#listeners.delete(handler);
  }

  #snapshot() { return JSON.stringify({ flow: this.#flow.toJSON(), screens: this.#screens.toJSON() }); }

  #restore(json) {
    const data = JSON.parse(json);
    this.#flow = FlowGraph.fromJSON(data.flow);
    this.#screens = ScreenSet.fromJSON(data.screens);
  }

  #startHistory(label) {
    this.#entries = [{ label, json: this.#snapshot() }];
    this.#index = 0;
  }

  #emit(kind, label) {
    const event = { kind, label, state: this.state() };
    for (const handler of [...this.#listeners]) handler(event);
  }
}
