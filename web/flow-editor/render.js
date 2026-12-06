// Draws the flow as SVG from a controller snapshot. Names go in as text content, never as markup.
import { halfExtents, handlePoint, fitLabel, HANDLE_RADIUS } from './geometry.js';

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
  const g = svgEl('g', { class: `node node-${node.type}${selected ? ' selected' : ''}`, 'data-id': node.id });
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

// Builds the SVG once: a layer that pans and zooms, holding the nodes.
export function createCanvas() {
  const svg = svgEl('svg', { class: 'flow-canvas', role: 'img', 'aria-label': 'Flow diagram' });
  const world = svgEl('g', { class: 'world' });
  svg.append(world);
  return {
    svg,
    draw(snap) {
      const { x, y, k } = snap.view;
      world.setAttribute('transform', `translate(${x} ${y}) scale(${k})`);
      world.replaceChildren(...snap.nodes.map((n) => drawNode(n, snap)));
    },
  };
}
