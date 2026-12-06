// Reflows a screen saved before flex layout (flat `elements` with x, y, w, h, groupId) into the element tree.
// Pure: the caller passes the next free id number and gets the screen and the new seq back.

const byPosition = (a, b) => (a.y - b.y) || (a.x - b.x);

const toChild = (old) => {
  const { x, y, w, h, groupId, ...rest } = old;
  const style = {};
  if (Number.isFinite(w)) style.width = w;
  if (Number.isFinite(h)) style.height = h;
  return { ...rest, style, children: [] };
};

export const isOldScreen = (s) => !!s && Array.isArray(s.elements) && s.root === undefined;

// Each old group becomes one `visualElement` where its first member sorts; members keep y-then-x order inside it.
export function migrateScreen(screen, seq) {
  const sorted = [...screen.elements].sort(byPosition);
  const groups = new Map();
  const children = [];
  for (const old of sorted) {
    if (old.groupId === undefined) { children.push(toChild(old)); continue; }
    let group = groups.get(old.groupId);
    if (!group) {
      group = { id: `e${++seq}`, type: 'visualElement', label: 'Visual element', style: {}, children: [] };
      groups.set(old.groupId, group);
      children.push(group);
    }
    group.children.push(toChild(old));
  }
  return { screen: { size: { ...screen.size }, root: { id: 'root', type: 'screen', style: {}, children } }, seq };
}
