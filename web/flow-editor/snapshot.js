// What the canvas draws: the flow with the running gesture shown where it would land. No DOM.
import { handlePoint } from './geometry.js';
import { boxRect, groupMove } from './group.js';

// drag: the controller's current drag; areas and links: their gesture objects (they preview their own drags);
// sel: the SelectionSet; selection: the one selected item or null.
export function buildSnapshot({ flow, drag: d, areas: areaGestures, links: linkGestures, sel, selection, view, switches }) {
  const group = d?.kind === 'node' && d.moved ? groupMove(flow.nodes, flow.areas ?? [], d.items, d.delta.dx, d.delta.dy, flow.links) : null;
  const to = new Map((group?.moves ?? []).map((m) => [m.id, m]));
  const shifted = new Map((group?.areaMoves ?? []).map((m) => [m.id, m]));
  const bends = new Map((group?.linkMoves ?? []).map((m) => [m.id, m.points]));
  const moved = flow.nodes.map((n) => {
    if (to.has(n.id)) return { ...n, x: to.get(n.id).x, y: to.get(n.id).y };
    if (d?.kind === 'resize' && d.moved && d.id === n.id) return { ...n, ...d.size };
    return n;
  });
  const placed = (flow.areas ?? []).map((a) => (shifted.has(a.id) ? { ...a, x: a.x + shifted.get(a.id).dx, y: a.y + shifted.get(a.id).dy } : a));
  const { areas, nodes } = areaGestures.preview(placed, moved);
  const links = linkGestures.preview(flow.links).map((l) => (bends.has(l.id) ? { ...l, points: bends.get(l.id) } : l));
  const draft = d?.kind === 'link' && d.moved ? { from: handlePoint(nodes.find((n) => n.id === d.from)), to: d.cursor, target: d.target } : null;
  const box = d?.kind === 'box' && d.moved ? boxRect(d.from, d.to) : null;
  return { nodes, areas, links, startScreenId: flow.startScreenId, selection, selectedIds: sel.ids(), count: sel.count, box, view, hideActions: !!switches?.hideActions, animate: switches?.animate !== false, draft: draft ?? linkGestures.draft(nodes), drawing: areaGestures.armed };
}
