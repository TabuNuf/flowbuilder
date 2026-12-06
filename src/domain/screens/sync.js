// Brings the screens in line with the flow: a screen per screen node, a generated button per action leaving it that no
// element has yet. A generated element whose action is gone leaves its children in its place. `screens` is the set's own map.
import { flatten, locate } from './tree.js';

// `newScreen()` makes an empty screen; `makeButton(name)` a generated button without its action link.
export function reconcile(screens, flow, newScreen, makeButton) {
  const screenNodes = flow.nodes().filter((n) => n.type === 'screen');
  for (const id of Object.keys(screens)) {
    if (!screenNodes.some((n) => n.id === id)) delete screens[id];
  }
  for (const node of screenNodes) {
    const screen = (screens[node.id] ??= newScreen());
    const actions = flow.screenActions(node.id);
    for (const e of flatten(screen.root)) {
      if (e.actionId === undefined || actions.some((a) => a.id === e.actionId)) continue;
      const { parent } = locate(screen.root, e.id);
      parent.children.splice(parent.children.indexOf(e), 1, ...e.children);
    }
    const elements = flatten(screen.root);
    for (const action of actions) {
      const found = elements.find((e) => e.actionId === action.id);
      if (found) { found.label = action.name; continue; }
      screen.root.children.push({ ...makeButton(action.name), actionId: action.id });
    }
  }
}
