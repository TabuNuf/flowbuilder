// Hide actions, with no DOM: the flow as a map of screens. Actions, conditions and the links touching them drop out, and each
// action becomes arrows from its screen to the screens it reaches. Screens, notes and areas stay; a note link to a hidden node goes.
import { screenArrows } from '/domain/flow/index.js';

const HIDDEN_TYPES = new Set(['action', 'condition']);

// The flow's nodes and links as they are shown (and hit): the same flow when `hide` is off.
export function shownFlow(flow, hide) {
  if (!hide) return flow;
  const nodes = flow.nodes.filter((n) => !HIDDEN_TYPES.has(n.type));
  const ids = new Set(nodes.map((n) => n.id));
  return { ...flow, nodes, links: flow.links.filter((l) => ids.has(l.from) && ids.has(l.to)) };
}

// The arrows to draw in place of the actions: solid one-way links with the action's name, never in the flow, so never selectable.
export const arrowLinks = (flow) => screenArrows(flow).map((a) => ({ id: `arrow:${a.actionId}:${a.to}`, from: a.from, to: a.to, label: a.label, arrow: true }));
