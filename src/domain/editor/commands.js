// The named changes the page can make. Each has a label for the history panel and an action on {flow, screens}.
// The label is built before the action runs, while the names it quotes still exist.
import { SCREEN_COMMANDS } from './screen-commands.js';
import { nodeName, areaName, quote, each } from './labels.js';
import { duplicateNodes, carryLink } from './duplicate.js';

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
      const done = each(ids.filter((id) => flow.node(id)), (id) => flow.removeNode(id, screens.layout(id)));
      return done.ok ? each(areaIds, (id) => flow.removeArea(id)) : done;
    },
  },
  // Cmd-D in Flow: copies of the nodes and areas, the links among them and the copied screens' layouts, as one entry.
  duplicateNodes: {
    label: (m, ids = [], areaIds = []) => (ids.length === 1 && !areaIds.length ? `Duplicate ${quote(nodeName(m, ids[0]))}` : 'Duplicate selection'),
    act: ({ flow, screens }, ids, areaIds) => duplicateNodes(flow, screens, ids, areaIds),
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
  // `anchor` is 0 to 7 (0 the top-left, then clockwise), or null for a free end.
  setLinkAnchor: {
    label: (m, id) => { const link = m.flow.link(id); return link ? `Anchor link ${quote(nodeName(m, link.from))} to ${quote(nodeName(m, link.to))}` : 'Anchor link'; },
    act: ({ flow }, id, end, anchor) => flow.setLinkAnchor(id, end, anchor),
  },
  // `colours` is {fill, line}: #rrggbb, or null for none.
  setNodeColors: {
    label: (m, id) => `Colour ${quote(nodeName(m, id))}`,
    act: ({ flow }, id, colours) => flow.setNodeColors(id, colours),
  },
  setAreaColors: {
    label: (m, id) => `Colour area ${quote(areaName(m, id))}`,
    act: ({ flow }, id, colours) => flow.setAreaColors(id, colours),
  },
  reconnectLink: {
    label: (m, id) => { const link = m.flow.link(id); return link ? `Reconnect link ${quote(nodeName(m, link.from))} to ${quote(nodeName(m, link.to))}` : 'Reconnect link'; },
    // `anchor` (0 to 7) attaches the moved end in the same step.
    act: ({ flow }, id, end, nodeId, anchor) => {
      const res = flow.reconnectLink(id, end, nodeId);
      if (res.ok && Number.isInteger(anchor)) flow.setLinkAnchor(id, end, anchor);
      return res;
    },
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
    // `anchor` (0 to 7) attaches the new link's "to" end in the same step.
    act: ({ flow }, from, to, exit, anchor) => {
      const res = flow.addLink(from, to, exit);
      if (res.ok && Number.isInteger(anchor)) flow.setLinkAnchor(res.id, 'to', anchor);
      return res;
    },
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
    act: ({ flow, screens }, id) => flow.removeNode(id, screens.layout(id)),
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
  // Swaps true and false on a condition's exits (the links are made again, keeping label, style and bends); the result's
  // `picked` is the new id of the link `linkId` was.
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
        const carried = carryLink(flow, l, made.id);
        if (!carried.ok) return carried;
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
  ...SCREEN_COMMANDS,
};
