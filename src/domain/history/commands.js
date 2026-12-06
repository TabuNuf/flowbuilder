// The named changes the page can make. Each has a label for the history panel and an action on {flow, screens}.
// The label is built before the action runs, while the names it quotes still exist.

const nodeName = ({ flow }, id) => flow.node(id)?.name ?? id;
const elementLabel = ({ screens }, screenId, id) => screens.get(screenId)?.elements.find((e) => e.id === id)?.label || id;
const quote = (text) => `"${text}"`;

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
  insertPattern: {
    label: (m, screenId, patternId) => `Insert ${patternId} into ${quote(nodeName(m, screenId))}`,
    act: ({ screens }, screenId, patternId, x, y) => screens.insertPattern(screenId, patternId, x, y),
  },
  moveElement: {
    label: (m, screenId, id) => `Move ${quote(elementLabel(m, screenId, id))}`,
    act: ({ screens }, screenId, id, x, y) => screens.moveElement(screenId, id, x, y),
  },
  resizeElement: {
    label: (m, screenId, id) => `Resize ${quote(elementLabel(m, screenId, id))}`,
    act: ({ screens }, screenId, id, w, h) => screens.resizeElement(screenId, id, w, h),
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
    act: ({ screens }, screenId, id) => screens.removeElement(screenId, id),
  },
};
