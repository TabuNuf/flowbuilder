// Copy, paste and duplicate in Screens, with no DOM. The copy is page state: plain subtrees kept for the session,
// across screens and mounts. The edits themselves are Editor commands (pasteElements, duplicateElements).
import { flatten } from '/domain/screens/index.js';

export function createClipboard() {
  let subtrees = [];
  return {
    set(next) { subtrees = JSON.parse(JSON.stringify(next)); },
    get() { return JSON.parse(JSON.stringify(subtrees)); },
    get filled() { return subtrees.length > 0; },
  };
}

// The element with its children as plain data, without the link to an action: a copy of a generated element is plain.
export function copyOf(root, id) {
  const found = flatten(root).find((e) => e.id === id);
  if (!found) return null;
  const plain = ({ actionId, ...rest }) => ({ ...rest, children: (rest.children ?? []).map(plain) });
  return plain(found);
}

// Where a paste lands: after the selected element as its next siblings, else last in the root.
export function pasteTarget(root, selectedId) {
  const parent = [root, ...flatten(root)].find((n) => n.children.some((c) => c.id === selectedId));
  return parent ? { parentId: parent.id, index: parent.children.findIndex((c) => c.id === selectedId) + 1 } : { parentId: root.id };
}
