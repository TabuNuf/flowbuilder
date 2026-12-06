// What the canvas draws: the flow with the running gesture shown where it would land. No DOM.
import { handlePoint, anchorPoints } from './geometry.js';
import { boxRect, groupMove } from './group.js';
import { shownFlow, arrowLinks } from './hide-actions.js';

// drag: the controller's current drag; areas and links: their gesture objects (they preview their own drags);
// sel: the SelectionSet; selection: the one selected item or null.
export function buildSnapshot({ flow, drag: d, areas: areaGestures, links: linkGestures, sel, selection, view, switches }) {
  const hide = !!switches?.hideActions;
  const shown = shownFlow(flow, hide);
  const group = d?.kind === 'node' && d.moved ? groupMove(flow.nodes, flow.areas ?? [], d.items, d.delta.dx, d.delta.dy, flow.links) : null;
  const to = new Map((group?.moves ?? []).map((m) => [m.id, m]));
  const shifted = new Map((group?.areaMoves ?? []).map((m) => [m.id, m]));
  const bends = new Map((group?.linkMoves ?? []).map((m) => [m.id, m.points]));
  const moved = shown.nodes.map((n) => {
    if (to.has(n.id)) return { ...n, x: to.get(n.id).x, y: to.get(n.id).y };
    if (d?.kind === 'resize' && d.moved && d.id === n.id) return { ...n, ...d.size };
    return n;
  });
  const placed = (flow.areas ?? []).map((a) => (shifted.has(a.id) ? { ...a, x: a.x + shifted.get(a.id).dx, y: a.y + shifted.get(a.id).dy } : a));
  const { areas, nodes } = areaGestures.preview(placed, moved);
  const links = linkGestures.preview(shown.links).map((l) => (bends.has(l.id) ? { ...l, points: bends.get(l.id) } : l));
  if (hide) links.push(...arrowLinks(flow));
  const draft0 = d?.kind === 'link' && d.moved ? { from: handlePoint(nodes.find((n) => n.id === d.from)), to: d.cursor, target: d.target, anchor: d.anchor ?? null } : null;
  const draft = draft0 ?? linkGestures.draft(nodes);
  // While an end is dragged the node under the pointer shows its anchors; one within reach takes the line's end.
  const over = draft?.target ? nodes.find((n) => n.id === draft.target) : null;
  const anchors = over ? { points: anchorPoints(over), active: draft.anchor } : null;
  if (anchors && Number.isInteger(draft.anchor)) draft.to = anchors.points[draft.anchor];
  const box = d?.kind === 'box' && d.moved ? boxRect(d.from, d.to) : null;
  return { nodes, areas, links, startScreenId: flow.startScreenId, selection, selectedIds: sel.ids(), count: sel.count, box, view, hideActions: hide, animate: switches?.animate !== false, draft, anchors, drawing: areaGestures.armed };
}
