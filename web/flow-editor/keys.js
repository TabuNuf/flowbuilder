// The flow's hotkeys with no DOM: which key does what. A Mod or Alt combination belongs to the shell (undo, zoom) and the selection
// keys, so it maps to nothing; so does any key while a text field has focus.
const MAP = {
  s: 'addScreen', a: 'addAction', c: 'addCondition', n: 'addNote', h: 'hideActions', r: 'area', f: 'fit',
  Delete: 'remove', Backspace: 'remove', Escape: 'clear',
};

// The keys shown in the toolbar tooltips.
export const HOTKEY = { addScreen: 'S', addAction: 'A', addCondition: 'C', addNote: 'N', hideActions: 'H', area: 'R', fit: 'F' };

export const tooltip = (label, action) => (HOTKEY[action] ? `${label} (${HOTKEY[action]})` : label);

// The action a key press asks for, or null. `typing`: a text field has focus; `modified`: Mod, Ctrl or Alt is held.
export function flowKey(event, { typing = false, modified = false } = {}) {
  if (typing || modified) return null;
  const key = String(event.key);
  return MAP[key.length === 1 ? key.toLowerCase() : key] ?? null;
}

// Carries an action out on the controller; `closePopups()` shuts any open menu or box first on Escape.
export function runFlowKey(action, controller, closePopups = () => {}) {
  if (action === 'addScreen') controller.startAdd('screen');
  else if (action === 'addAction') controller.startAdd('action');
  else if (action === 'addCondition') controller.startAdd('condition');
  else if (action === 'addNote') controller.startAdd('note');
  else if (action === 'hideActions') controller.toggleSwitch('hideActions');
  else if (action === 'area') controller.startArea();
  else if (action === 'fit') controller.fit();
  else if (action === 'remove') controller.removeSelection();
  else if (action === 'clear') { closePopups(); controller.clearSelection(); }
}

// Cmd-D (Mod, no Alt): duplicates the selection. `mod` is the shell's isMod answer for the event.
export const isDuplicateKey = (event, mod) => mod && !event.altKey && String(event.key).toLowerCase() === 'd';
