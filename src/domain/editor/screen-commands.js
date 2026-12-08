// The named changes to a screen's elements, canvas and type standards. Each has a label for the history panel and an action on {flow, screens}.
import { linkElement } from './link-element.js';
import { COMPONENTS, PATTERNS } from '../screens/index.js';
import { nodeName, elementLabel, quote, each } from './labels.js';

// Deletes an element with its children and the action of every generated element among them, so the flow loses them too.
function removeWithActions({ flow, screens }, screenId, id) {
  const res = screens.removeElement(screenId, id);
  return res.ok ? each(res.actionIds, (actionId) => flow.removeNode(actionId)) : res;
}

export const SCREEN_COMMANDS = {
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
  // `measure` is {box, parent}: the element's measured size and its parent's content size, in screen px.
  setElementUnit: {
    label: (m, screenId, id, unit) => `Set unit of ${quote(elementLabel(m, screenId, id))} to ${unit}`,
    act: ({ screens }, screenId, id, unit, measure) => screens.setElementUnit(screenId, id, unit, measure),
  },
  // Several selected elements at once, as one entry; `items` is [{id, measure}].
  setElementsUnit: {
    label: (m, screenId, items, unit) => (items.length === 1 ? `Set unit of ${quote(elementLabel(m, screenId, items[0].id))} to ${unit}` : `Set unit of group to ${unit}`),
    act: ({ screens }, screenId, items, unit) => each(items, (i) => screens.setElementUnit(screenId, i.id, unit, i.measure)),
  },
  // The split handle: `steps` is [{id, style}], the two siblings' new sizes, as one entry.
  resizeSplit: {
    label: () => 'Resize split',
    act: ({ screens }, screenId, steps) => each(steps, (s) => screens.setElementStyle(screenId, s.id, s.style)),
  },
  // A standard restyles every element of its type in every screen, as one entry.
  setStandard: {
    label: (m, type) => `Set as standard for ${COMPONENTS[type]?.name ?? type}`,
    act: ({ screens }, type, element) => screens.setStandard(type, element),
  },
  clearStandard: {
    label: (m, type) => `Reset standard for ${COMPONENTS[type]?.name ?? type}`,
    act: ({ screens }, type) => screens.clearStandard(type),
  },
  resetToStandard: {
    label: () => 'Reset to standard',
    act: ({ screens }, screenId, ids) => screens.resetToStandard(screenId, ids),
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
