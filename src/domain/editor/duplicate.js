// Duplicate in Flow: nodes and areas copied with the links among them, and a copied screen with its layout, as one Editor step.
import { ROOT_ID, flatten } from '../screens/index.js';
import { each } from './labels.js';

const STEP = 20; // one grid step down and right

// Gives a remade link everything the old one had but its ends and exit: style, label, colour, bends shifted by `shift`, anchors.
export function carryLink(flow, old, id, shift = 0) {
  const style = Object.fromEntries(['both', 'line', 'weight', 'label', 'animate', 'color'].filter((k) => k in old).map((k) => [k, old[k]]));
  const points = (old.points ?? []).map((p) => ({ x: p.x + shift, y: p.y + shift }));
  const steps = [() => flow.setLinkStyle(id, style), () => flow.setLinkPoints(id, points)];
  for (const end of ['from', 'to']) steps.push(() => flow.setLinkAnchor(id, end, old[`${end}Anchor`] ?? null));
  return each(steps, (step) => step());
}

// Copies `ids` (nodes) and `areaIds` one grid step down and right, with every link whose two ends are copied. An action copied
// without its screen is linked from that screen, so sync gives it a button there. Returns {ok, ids, areaIds}: the copies, in order.
export function duplicateNodes(flow, screens, ids = [], areaIds = []) {
  if (!ids.length && !areaIds.length) return { ok: false, reason: 'Nothing to duplicate' };
  const map = {};
  for (const id of ids) {
    const made = flow.copyNode(id, STEP, STEP);
    if (!made.ok) return made;
    map[id] = made.id;
  }
  const newAreas = [];
  for (const id of areaIds) {
    const made = flow.copyArea(id, STEP, STEP);
    if (!made.ok) return made;
    newAreas.push(made.id);
  }
  for (const link of flow.links().filter((l) => map[l.from] && map[l.to])) {
    const made = flow.addLink(map[link.from], map[link.to], link.exit);
    const carried = made.ok ? carryLink(flow, link, made.id, STEP) : made;
    if (!carried.ok) return carried;
  }
  for (const id of ids.filter((x) => flow.node(x).type === 'action')) {
    const screenId = flow.actionScreenId(id);
    if (!screenId || map[screenId]) continue;
    const made = flow.addLink(screenId, map[id]);
    if (!made.ok) return made;
  }
  for (const id of ids.filter((x) => flow.node(x).type === 'screen')) {
    const copied = copyLayout(screens, id, map[id], map);
    if (!copied.ok) return copied;
  }
  return { ok: true, ids: ids.map((id) => map[id]), areaIds: newAreas };
}

// The screen's layout under the copy's id: elements pasted with new ids, then a generated element given back the copy of its
// action. One whose action was not copied stays plain, as a paste leaves it.
function copyLayout(screens, fromId, toId, map) {
  const layout = screens.layout(fromId);
  if (!layout) return { ok: true };
  const put = screens.put(toId, { size: layout.size, root: { ...layout.root, children: [] } });
  if (!put.ok || !layout.root.children.length) return put;
  const pasted = screens.pasteElements(toId, layout.root.children, { parentId: ROOT_ID });
  if (!pasted.ok) return pasted;
  const before = flatten(layout.root), after = flatten(screens.layout(toId).root);
  return each(before.map((e, i) => [e, after[i]]).filter(([e]) => map[e.actionId]), ([e, made]) => screens.setElementAction(toId, made.id, map[e.actionId]));
}
