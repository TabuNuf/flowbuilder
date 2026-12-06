// The named changes the page can make. Each has a label for the history panel and an action on {flow, screens}.
// The label is built before the action runs, while the names it quotes still exist.
import { linkElement } from './link-element.js';
import { COMPONENTS, PATTERNS, findElement } from '../screens/index.js';

const nodeName = ({ flow }, id) => flow.node(id)?.name ?? id;
const elementLabel = ({ screens }, screenId, id) => { const s = screens.get(screenId); return (s && findElement(s.root, id)?.label) || id; };
const areaName = ({ flow }, id) => flow.areas().find((a) => a.id === id)?.name ?? id;
const quote = (text) => `"${text}"`;

// Several elements in one entry: the first refusal stops the command, and the Editor rolls the rest back.
function each(items, fn) {
  for (const item of items) {
    const res = fn(item);
    if (!res.ok) return res;
  }
  return { ok: true };
}

// Deletes an element with its children and the action of every generated element among them, so the flow loses them too.
function removeWithActions({ flow, screens }, screenId, id) {
  const res = screens.removeElement(screenId, id);
  return res.ok ? each(res.actionIds, (actionId) => flow.removeNode(actionId)) : res;
}

export const COMMANDS = {
  addNode: {
    label: (m, type, props = {}) => `Add ${type}${props.name ? ' ' + quote(props.name) : ''}`,
    act: ({ flow }, type, props) => flow.addNode(type, props),
  },
  renameNode: {
    label: (m, id, name) => `Rename ${quote(nodeName(m, id))} to ${quote(name)}`,
    act: ({ flow }, id, name) => flow.renameNode(id, name),
  },
  moveNode: {
    label: (m, id) => `Move ${quote(nodeName(m, id))}`,
    act: ({ flow }, id, x, y) => flow.moveNode(id, x, y),
  },
  // A selection moved as one entry: `moves` is [{id, x, y}] for nodes, `areaMoves` [{id, dx, dy}] for areas moved without their nodes,
  // `linkMoves` [{id, points}] for the bends of links between moved nodes.
  moveNodes: {
    label: (m, moves, areaMoves = []) => (moves.length === 1 && !areaMoves.length ? `Move ${quote(nodeName(m, moves[0].id))}` : 'Move selection'),
    act: ({ flow }, moves, areaMoves = [], linkMoves = []) => {
      const done = each(areaMoves, (a) => flow.shiftArea(a.id, a.dx, a.dy));
      const nodes = done.ok ? each(moves, (n) => flow.moveNode(n.id, n.x, n.y)) : done;
      return nodes.ok ? each(linkMoves, (l) => flow.setLinkPoints(l.id, l.points)) : nodes;
    },
  },
  // A selection deleted as one entry; a node already gone with a screen's actions is skipped. Screens go to the bin.
  removeNodes: {
    label: (m, ids, areaIds = []) => (ids.length === 1 && !areaIds.length ? `Delete ${quote(nodeName(m, ids[0]))}` : 'Delete selection'),
    act: ({ flow, screens }, ids, areaIds = []) => {
      const done = each(ids.filter((id) => flow.node(id)), (id) => flow.removeNode(id, screens.get(id)));
      return done.ok ? each(areaIds, (id) => flow.removeArea(id)) : done;
    },
  },
  // A screen's size, as a corner handle sets it; x and y, when given, are its new centre.
  resizeNode: {
    label: (m, id) => `Resize ${quote(nodeName(m, id))}`,
    act: ({ flow }, id, w, h, x, y) => flow.resizeNode(id, w, h, x, y),
  },
  // A node made by dropping a link on empty canvas: added and linked in one entry.
  addLinkedNode: {
    label: (m, fromId, type) => `Add ${type} from ${quote(nodeName(m, fromId))}`,
    act: ({ flow }, fromId, type, x, y, exit) => flow.addLinkedNode(fromId, type, x, y, exit),
  },
  setLinkStyle: {
    label: () => 'Change link style',
    act: ({ flow }, id, style) => flow.setLinkStyle(id, style),
  },
  reconnectLink: {
    label: (m, id) => { const link = m.flow.link(id); return link ? `Reconnect link ${quote(nodeName(m, link.from))} to ${quote(nodeName(m, link.to))}` : 'Reconnect link'; },
    act: ({ flow }, id, end, nodeId) => flow.reconnectLink(id, end, nodeId),
  },
  setLinkPoints: {
    label: (m, id) => { const link = m.flow.link(id); return link ? `Bend link ${quote(nodeName(m, link.from))} to ${quote(nodeName(m, link.to))}` : 'Bend link'; },
    act: ({ flow }, id, points) => flow.setLinkPoints(id, points),
  },
  flipLink: {
    label: (m, id) => {
      const link = m.flow.link(id);
      return link ? `Flip link ${quote(nodeName(m, link.from))} to ${quote(nodeName(m, link.to))}` : 'Flip link';
    },
    act: ({ flow }, id) => flow.flipLink(id),
  },
  addArea: {
    label: () => 'Add area',
    act: ({ flow }, props) => flow.addArea(props),
  },
  renameArea: {
    label: (m, id, name) => `Rename area ${quote(areaName(m, id))} to ${quote(name)}`,
    act: ({ flow }, id, name) => flow.renameArea(id, name),
  },
  resizeArea: {
    label: (m, id) => `Resize area ${quote(areaName(m, id))}`,
    act: ({ flow }, id, w, h) => flow.resizeArea(id, w, h),
  },
  removeArea: {
    label: (m, id) => `Delete area ${quote(areaName(m, id))}`,
    act: ({ flow }, id) => flow.removeArea(id),
  },
  // The area and the nodes inside it move together, as one entry.
  moveArea: {
    label: (m, id) => `Move area ${quote(areaName(m, id))}`,
    act: ({ flow }, id, dx, dy) => flow.moveArea(id, dx, dy),
  },
  addLink: {
    label: (m, from, to) => `Link ${quote(nodeName(m, from))} to ${quote(nodeName(m, to))}`,
    act: ({ flow }, from, to, exit) => flow.addLink(from, to, exit),
  },
  removeLink: {
    label: (m, id) => {
      const link = m.flow.link(id);
      return link ? `Unlink ${quote(nodeName(m, link.from))} from ${quote(nodeName(m, link.to))}` : 'Unlink';
    },
    act: ({ flow }, id) => flow.removeLink(id),
  },
  removeNode: {
    label: (m, id) => `Delete ${quote(nodeName(m, id))}`,
    act: ({ flow, screens }, id) => flow.removeNode(id, screens.get(id)),
  },
  restoreFromBin: {
    label: (m, binId) => `Restore ${quote(m.flow.bin().find((b) => b.id === binId)?.screen.name ?? 'screen')}`,
    act: ({ flow, screens }, binId) => {
      const res = flow.restore(binId);
      if (res.ok && res.layout) screens.put(res.screenId, res.layout);
      return res;
    },
  },
  // A condition node that tests its own name keeps doing so when renamed: one entry for both.
  renameConditionNode: {
    label: (m, id, name) => `Rename ${quote(nodeName(m, id))} to ${quote(name)}`,
    act: ({ flow }, id, name) => {
      const res = flow.renameNode(id, name);
      return res.ok ? flow.setNodeCondition(id, name) : res;
    },
  },
  // Swaps true and false on a condition's exits (the links are made again); the result's `picked` is the new id of the link `linkId` was.
  swapExits: {
    label: (m, linkId) => `Swap true and false of ${quote(nodeName(m, m.flow.link(linkId)?.from))}`,
    act: ({ flow }, linkId) => {
      const link = flow.link(linkId);
      const cond = link && flow.node(link.from);
      if (cond?.type !== 'condition') return { ok: false, reason: 'Only a condition has true and false exits' };
      const exits = flow.outgoing(cond.id);
      let picked = null;
      for (const l of exits) flow.removeLink(l.id);
      for (const l of exits) {
        const made = flow.addLink(l.from, l.to, !l.exit);
        if (!made.ok) return made;
        if (l.id === linkId) picked = made.id;
      }
      return { ok: true, picked };
    },
  },
  // Play's click: the condition values an action's click changes, as one entry. `values` is {name: bool}.
  clickAction: {
    label: (m, actionId) => `Click ${quote(m.flow.node(actionId)?.name ?? 'action')}`,
    act: ({ flow }, actionId, values) => each(Object.entries(values), ([name, value]) => flow.setCondition(name, value === true)),
  },
  setStartScreen: {
    label: (m, id) => `Make ${quote(nodeName(m, id))} the start screen`,
    act: ({ flow }, id) => flow.setStartScreen(id),
  },
  setNodeCondition: {
    label: (m, id, name) => `Test ${quote(name)} in ${quote(nodeName(m, id))}`,
    act: ({ flow }, id, name) => flow.setNodeCondition(id, name),
  },
  setActionSets: {
    label: (m, id) => `Set conditions of ${quote(nodeName(m, id))}`,
    act: ({ flow }, id, names) => flow.setActionSets(id, names),
  },
  setCondition: {
    label: (m, name, value) => `Set ${quote(name)} to ${value}`,
    act: ({ flow }, name, value) => flow.setCondition(name, value),
  },
  removeCondition: {
    label: (m, name) => `Remove condition ${quote(name)}`,
    act: ({ flow }, name) => flow.removeCondition(name),
  },
  setCanvasSize: {
    label: (m, screenId, w, h) => `Canvas of ${quote(nodeName(m, screenId))} to ${w} x ${h}`,
    act: ({ screens }, screenId, w, h) => screens.setSize(screenId, w, h),
  },
  addElement: {
    label: (m, screenId, type) => `Add ${type} to ${quote(nodeName(m, screenId))}`,
    act: ({ screens }, screenId, type, props) => screens.addElement(screenId, type, props),
  },
  // `at` is {parentId, index}; the pattern goes in as one subtree.
  insertPattern: {
    label: (m, screenId, patternId) => `Add pattern ${PATTERNS[patternId]?.name ?? patternId}`,
    act: ({ screens }, screenId, patternId, at) => screens.insertPattern(screenId, patternId, at),
  },
  // `at` is {parentId, index}; the subtrees are plain copies, pasted as new elements.
  pasteElements: {
    label: (m, screenId, subtrees) => (subtrees?.length === 1 ? `Paste ${quote(subtrees[0].label || subtrees[0].type)}` : 'Paste group'),
    act: ({ screens }, screenId, subtrees, at) => screens.pasteElements(screenId, subtrees, at),
  },
  duplicateElements: {
    label: (m, screenId, ids) => (ids.length === 1 ? `Duplicate ${quote(elementLabel(m, screenId, ids[0]))}` : 'Duplicate group'),
    act: ({ screens }, screenId, ids) => screens.duplicateElements(screenId, ids),
  },
  placeElement: {
    label: (m, screenId, id) => `Move ${quote(elementLabel(m, screenId, id))}`,
    act: ({ screens }, screenId, id, parentId, index) => screens.placeElement(screenId, id, parentId, index),
  },
  setElementStyle: {
    label: (m, screenId, id) => `Change layout of ${quote(elementLabel(m, screenId, id))}`,
    act: ({ screens }, screenId, id, style) => screens.setElementStyle(screenId, id, style),
  },
  // One style change on several selected elements, as one entry.
  setElementsStyle: {
    label: (m, screenId, ids) => (ids.length === 1 ? `Change layout of ${quote(elementLabel(m, screenId, ids[0]))}` : 'Change layout of group'),
    act: ({ screens }, screenId, ids, style) => each(ids, (id) => screens.setElementStyle(screenId, id, style)),
  },
  // The arrow keys on several elements, as one entry: a step is {id, x, y} (an absolute element's offsets) or
  // {id, parentId, index} (a relative one's new place), applied in order.
  arrowElements: {
    label: () => 'Nudge group',
    act: ({ screens }, screenId, steps) => each(steps, (s) => (s.parentId !== undefined
      ? screens.placeElement(screenId, s.id, s.parentId, s.index)
      : screens.setElementStyle(screenId, s.id, { left: s.x, top: s.y }))),
  },
  resizeElement: {
    label: (m, screenId, id) => `Resize ${quote(elementLabel(m, screenId, id))}`,
    act: ({ screens }, screenId, id, w, h) => screens.resizeElement(screenId, id, w, h),
  },
  // Moves and nudges set the left and top offsets through setElementStyle; one element is named, several are "group".
  moveElements: {
    label: (m, screenId, moves) => (moves.length === 1 ? `Move ${quote(elementLabel(m, screenId, moves[0].id))}` : 'Move group'),
    act: ({ screens }, screenId, moves) => each(moves, (m) => screens.setElementStyle(screenId, m.id, { left: m.x, top: m.y })),
  },
  nudgeElements: {
    label: (m, screenId, moves) => (moves.length === 1 ? `Nudge ${quote(elementLabel(m, screenId, moves[0].id))}` : 'Nudge group'),
    act: ({ screens }, screenId, moves) => each(moves, (m) => screens.setElementStyle(screenId, m.id, { left: m.x, top: m.y })),
  },
  // Offsets and size together, as a corner handle changes them.
  setElementRect: {
    label: (m, screenId, id) => `Resize ${quote(elementLabel(m, screenId, id))}`,
    act: ({ screens }, screenId, id, rect) => {
      const moved = screens.setElementStyle(screenId, id, { left: rect.x, top: rect.y });
      return moved.ok ? screens.resizeElement(screenId, id, rect.w, rect.h) : moved;
    },
  },
  setTypeDefault: {
    label: (m, type) => `Use as default for ${COMPONENTS[type]?.name ?? type}`,
    act: ({ screens }, type, style) => screens.setTypeDefault(type, style),
  },
  clearTypeDefault: {
    label: (m, type) => `Reset default for ${COMPONENTS[type]?.name ?? type}`,
    act: ({ screens }, type) => screens.clearTypeDefault(type),
  },
  // `targetId` is a screen or null; a generated element moves or deletes its action, a plain one gets an action.
  linkElement: {
    label: (m, screenId, id, targetId) => (targetId ? `Link ${quote(elementLabel(m, screenId, id))} to ${quote(nodeName(m, targetId))}` : `Unlink ${quote(elementLabel(m, screenId, id))}`),
    act: ({ flow, screens }, screenId, id, targetId) => linkElement(flow, screens, screenId, id, targetId),
  },
  removeElements: {
    label: (m, screenId, ids) => (ids.length === 1 ? `Delete ${quote(elementLabel(m, screenId, ids[0]))}` : 'Delete group'),
    act: (m, screenId, ids) => each(ids, (id) => removeWithActions(m, screenId, id)),
  },
  setElementLabel: {
    label: (m, screenId, id, label) => `Relabel ${quote(elementLabel(m, screenId, id))} to ${quote(label)}`,
    act: ({ screens }, screenId, id, label) => screens.setElementLabel(screenId, id, label),
  },
  setElementItems: {
    label: (m, screenId, id) => `Change items of ${quote(elementLabel(m, screenId, id))}`,
    act: ({ screens }, screenId, id, items) => screens.setElementItems(screenId, id, items),
  },
  setElementType: {
    label: (m, screenId, id, type) => `Change ${quote(elementLabel(m, screenId, id))} to ${type}`,
    act: ({ screens }, screenId, id, type) => screens.setElementType(screenId, id, type),
  },
  removeElement: {
    label: (m, screenId, id) => `Delete ${quote(elementLabel(m, screenId, id))}`,
    act: (m, screenId, id) => removeWithActions(m, screenId, id),
  },
};
