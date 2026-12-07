// What the keys and the element menu do to the selection, as Editor commands: copy, paste, duplicate and the type default.
import { copyOf, pasteTarget } from './clipboard.js';

// `ctx`: {screenId, root, id, ids, element, clipboard}; copy and duplicate take every id in `ids`, the rest the one `id`; `arg` is {id, targetId} for 'linkTo' (the Leads to list; none is a null target). Returns the command's result, or nothing when the name does not apply.
export function elementCommand(editor, { screenId, root, id, ids = id ? [id] : [], element, clipboard }, name, arg) {
  if (name === 'copy' && ids.length) clipboard.set(ids.map((x) => copyOf(root, x)));
  else if (name === 'paste' && clipboard.filled) return editor.pasteElements(screenId, clipboard.get(), pasteTarget(root, id));
  else if (name === 'duplicate' && ids.length) return editor.duplicateElements(screenId, ids);
  else if (name === 'useDefault' && element) return editor.setTypeDefault(element.type, { ...element.style, unit: element.unit });
  else if (name === 'resetDefault' && element) return editor.clearTypeDefault(element.type);
  else if (name === 'linkTo' && element) return editor.linkElement(screenId, id, arg.targetId);
  return undefined;
}
