// Draws the flow as SVG from a controller snapshot. Names go in as text content, never as markup.
import { halfExtents, handlePoint, fitLabel, HANDLE_RADIUS } from './geometry.js';
import { linkCurve, curvePoint, isCurved, linkLabel } from './links.js';

const NS = 'http://www.w3.org/2000/svg';

export function svgEl(tag, attrs = {}, text) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

function shape(node) {
  const { hw, hh } = halfExtents(node);
  if (node.type === 'action') return svgEl('circle', { class: 'shape', cx: node.x, cy: node.y, r: hw });
  if (node.type === 'condition') {
    const pts = [[node.x, node.y - hh], [node.x + hw, node.y], [node.x, node.y + hh], [node.x - hw, node.y]];
    return svgEl('polygon', { class: 'shape', points: pts.map((p) => p.join(',')).join(' ') });
  }
  return svgEl('rect', { class: 'shape', x: node.x - hw, y: node.y - hh, width: hw * 2, height: hh * 2, rx: 6 });
}

function drawNode(node, snap) {
  const selected = snap.selection?.kind === 'node' && snap.selection.id === node.id;
  const g = svgEl('g', { class: `node node-${node.type}${selected ? ' selected' : ''}${snap.draft?.target === node.id ? ' link-target' : ''}`, 'data-id': node.id });
  g.append(svgEl('title', {}, node.name), shape(node));
  const { hw, hh } = halfExtents(node);
  if (node.type === 'condition') {
    g.append(svgEl('text', { x: node.x, y: node.y - 8 }, fitLabel(node.name, 16)));
    g.append(svgEl('text', { class: 'sub', x: node.x, y: node.y + 12 }, fitLabel(`if ${node.condition}`, 18)));
  } else {
    g.append(svgEl('text', { x: node.x, y: node.y }, fitLabel(node.name, node.type === 'action' ? 11 : 22)));
  }
  if (node.type === 'screen' && snap.startScreenId === node.id) {
    const x = node.x - hw;
    g.append(svgEl('path', { class: 'start-marker', d: `M${x - 22} ${node.y - 9} L${x - 6} ${node.y} L${x - 22} ${node.y + 9} Z` }));
    g.append(svgEl('text', { class: 'sub', x: x - 14, y: node.y - hh + 4 }, 'Start'));
  }
  const h = handlePoint(node);
  g.append(svgEl('circle', { class: 'handle', cx: h.x, cy: h.y, r: HANDLE_RADIUS }));
  return g;
}

const curvePath = ({ p0, c, p1 }) => `M${p0.x} ${p0.y} Q${c.x} ${c.y} ${p1.x} ${p1.y}`;

function drawLink(link, snap, byId) {
  const from = byId.get(link.from);
  const to = byId.get(link.to);
  if (!from || !to) return null;
  const selected = snap.selection?.kind === 'link' && snap.selection.id === link.id;
  const curve = linkCurve(from, to, isCurved(link, snap.links));
  const g = svgEl('g', { class: `link${selected ? ' selected' : ''}`, 'data-id': link.id });
  g.append(svgEl('path', { class: 'line', d: curvePath(curve), 'marker-end': `url(#${selected ? 'flow-arrow-selected' : 'flow-arrow'})` }));
  const label = linkLabel(link);
  if (label) {
    const mid = curvePoint(curve, 0.5);
    g.append(svgEl('text', { class: `link-label exit-${label}`, x: mid.x, y: mid.y - 10 }, label));
  }
  return g;
}

function arrowMarker(id, cls) {
  const marker = svgEl('marker', { id, markerWidth: 12, markerHeight: 12, refX: 11, refY: 6, orient: 'auto', markerUnits: 'userSpaceOnUse' });
  marker.append(svgEl('path', { class: cls, d: 'M0 0 L12 6 L0 12 Z' }));
  return marker;
}

// Builds the SVG once: a layer that pans and zooms, holding the links (under) and the nodes.
export function createCanvas() {
  const svg = svgEl('svg', { class: 'flow-canvas', role: 'img', 'aria-label': 'Flow diagram' });
  const defs = svgEl('defs');
  defs.append(arrowMarker('flow-arrow', 'arrow'), arrowMarker('flow-arrow-selected', 'arrow arrow-selected'));
  const world = svgEl('g', { class: 'world' });
  svg.append(defs, world);
  return {
    svg,
    draw(snap) {
      const { x, y, k } = snap.view;
      world.setAttribute('transform', `translate(${x} ${y}) scale(${k})`);
      const byId = new Map(snap.nodes.map((n) => [n.id, n]));
      const layers = [
        ...snap.links.map((l) => drawLink(l, snap, byId)).filter(Boolean),
        ...snap.nodes.map((n) => drawNode(n, snap)),
      ];
      if (snap.draft) {
        layers.push(svgEl('line', { class: 'draft', x1: snap.draft.from.x, y1: snap.draft.from.y, x2: snap.draft.to.x, y2: snap.draft.to.y }));
      }
      world.replaceChildren(...layers);
    },
  };
}
