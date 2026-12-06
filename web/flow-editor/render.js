// Draws the flow as SVG from a controller snapshot. Names go in as text content, never as markup.
import { halfExtents, handlePoint, resizePoint, fitLabel, HANDLE_RADIUS, DOT_SPACING } from './geometry.js';
import { TITLE_H } from './area-geometry.js';
import { wrapLabel, wrapNote, labelBox, textMeasure, LINE_HEIGHT, LABEL_SIZE, NOTE_PAD } from './label.js';
import { screenBands, noteShape, noteFold } from './node-shapes.js';
import { linkCurve, curvePoint, isCurved, linkLabel, polyline, polylineMid, linkEnds } from './links.js';

const NS = 'http://www.w3.org/2000/svg';

export function svgEl(tag, attrs = {}, text) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

// The node's outline shape, grown by `pad` on every side (0 for the shape itself).
function shape(node, cls = 'shape', pad = 0) {
  const { hw, hh } = halfExtents(node);
  if (node.type === 'note' && pad === 0) return noteShape(node, cls);
  if (node.type === 'action') return svgEl('circle', { class: cls, cx: node.x, cy: node.y, r: hw + pad });
  if (node.type === 'condition') {
    const grow = 1 + (pad * Math.hypot(hw, hh)) / (hw * hh);
    const w = hw * grow, h = hh * grow;
    const pts = [[node.x, node.y - h], [node.x + w, node.y], [node.x, node.y + h], [node.x - w, node.y]];
    return svgEl('polygon', { class: cls, points: pts.map((p) => p.join(',')).join(' ') });
  }
  return svgEl('rect', { class: cls, x: node.x - hw - pad, y: node.y - hh - pad, width: (hw + pad) * 2, height: (hh + pad) * 2, rx: 6 + pad });
}

export const OUTLINE_GAP = 4;

// Centred lines of text around the node's middle; the lines from `subFrom` on are the small second kind.
function drawLines(g, lines, node, subFrom, size = LABEL_SIZE) {
  lines.forEach((line, i) => {
    const attrs = { x: node.x, y: node.y + (i - (lines.length - 1) / 2) * LINE_HEIGHT };
    if (i >= subFrom) attrs.class = 'sub';
    else if (size !== LABEL_SIZE) attrs.style = `font-size: ${size}px`;
    g.append(svgEl('text', attrs, line));
  });
}

// A note's lines, left-aligned from the top-left corner with a small padding.
function drawNoteLines(g, lines, node, size) {
  const { hw, hh } = halfExtents(node);
  lines.forEach((line, i) => {
    g.append(svgEl('text', { class: 'note-text', x: node.x - hw + NOTE_PAD, y: node.y - hh + NOTE_PAD + (i + 0.5) * LINE_HEIGHT, style: `font-size: ${size}px` }, line));
  });
}

// The colours an object carries as CSS custom properties, so hover and selection can still draw over them; '' when none is set.
const colourVars = (vars) => Object.entries(vars).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('; ');

// Selected as one of several, or alone.
const isSelected = (snap, kind, id) => (snap.selectedIds ? snap.selectedIds.has(id) : snap.selection?.kind === kind && snap.selection.id === id);

function drawNode(node, snap) {
  const selected = isSelected(snap, 'node', node.id);
  const alone = selected && (snap.count ?? 1) === 1;
  const g = svgEl('g', { class: `node node-${node.type}${selected ? ' selected' : ''}${snap.draft?.target === node.id ? ' link-target' : ''}${node.line ? ' has-line' : ''}`, 'data-id': node.id });
  const colours = colourVars({ '--node-fill': node.fill, '--node-line': node.line });
  if (colours) g.setAttribute('style', colours);
  g.append(svgEl('title', {}, node.name), shape(node), ...screenBands(node));
  if (node.type === 'note') g.append(noteFold(node));
  if (selected) g.append(shape(node, 'outline', OUTLINE_GAP));
  const { hw, hh } = halfExtents(node);
  const box = labelBox(node.type, hw, hh);
  const measure = textMeasure();
  if (node.type === 'note') {
    const { lines, size } = wrapNote(node.name, box.width, box.lines, measure);
    drawNoteLines(g, lines, node, size);
  } else if (node.type === 'condition') {
    // The condition's test is one line under the name, which gets the lines left over.
    const { lines, size } = wrapLabel(node.name, box.width, box.lines - 1, measure);
    const sub = wrapLabel(`if ${node.condition}`, box.width, 1, measure).lines[0];
    drawLines(g, [...lines, sub], node, lines.length, size);
  } else {
    const { lines, size } = wrapLabel(node.name, box.width, box.lines, measure);
    drawLines(g, lines, node, Infinity, size);
  }
  if (node.type === 'screen' && snap.startScreenId === node.id) {
    const x = node.x - hw;
    g.append(svgEl('path', { class: 'start-marker', d: `M${x - 22} ${node.y - 9} L${x - 6} ${node.y} L${x - 22} ${node.y + 9} Z` }));
    g.append(svgEl('text', { class: 'sub start-label', x: x - 26, y: node.y, 'text-anchor': 'end' }, 'Start'));
  }
  const h = handlePoint(node);
  if (!snap.hideActions) g.append(svgEl('circle', { class: 'handle', cx: h.x, cy: h.y, r: HANDLE_RADIUS }));
  if (alone) {
    const c = resizePoint(node);
    g.append(svgEl('rect', { class: 'resize-handle', x: c.x - 5, y: c.y - 5, width: 10, height: 10 }));
  }
  return g;
}

// An area: a tinted rounded rectangle with its name in a title bar; selected, the dashed outline and a corner handle.
function drawArea(area, snap) {
  const selected = isSelected(snap, 'area', area.id);
  const alone = selected && (snap.count ?? 1) === 1;
  const g = svgEl('g', { class: `area${selected ? ' selected' : ''}${area.line ? ' has-line' : ''}`, 'data-id': area.id });
  const colours = colourVars({ '--area-fill': area.fill, '--area-line': area.line });
  if (colours) g.setAttribute('style', colours);
  g.append(svgEl('rect', { class: 'area-body', x: area.x, y: area.y, width: area.w, height: area.h, rx: 10 }));
  g.append(svgEl('rect', { class: 'area-title', x: area.x, y: area.y, width: area.w, height: TITLE_H, rx: 10 }));
  g.append(svgEl('text', { class: 'area-name', x: area.x + 12, y: area.y + TITLE_H / 2 }, fitLabel(area.name, Math.max(4, Math.floor(area.w / 8)))));
  if (selected) {
    g.append(svgEl('rect', { class: 'outline', x: area.x - OUTLINE_GAP, y: area.y - OUTLINE_GAP, width: area.w + OUTLINE_GAP * 2, height: area.h + OUTLINE_GAP * 2, rx: 12 }));
    if (alone) g.append(svgEl('rect', { class: 'resize-handle', x: area.x + area.w - 5, y: area.y + area.h - 5, width: 10, height: 10 }));
  }
  return g;
}

const curvePath = ({ p0, c, p1 }) => `M${p0.x} ${p0.y} Q${c.x} ${c.y} ${p1.x} ${p1.y}`;
const polyPath = (path) => path.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ');

const LINK_LABEL_SIZE = 13;
const DASHES = { dashed: '8 4', dotted: '2 4' };

function drawLink(link, snap, byId) {
  const from = byId.get(link.from);
  const to = byId.get(link.to);
  if (!from || !to) return null;
  const selected = snap.selection?.kind === 'link' && snap.selection.id === link.id;
  const curve = linkCurve(from, to, isCurved(link, snap.links), link);
  // Only a one-way link that has Animate on moves, and only while the toolbar switch is on; notes and both-ways links stay still.
  const animated = !link.note && !link.both && link.animate !== false && snap.animate !== false;
  const g = svgEl('g', { class: `link${link.note ? ' note-link' : ''}${selected ? ' selected' : ''}${link.weight === 'bold' ? ' bold' : ''}${link.color ? ' coloured' : ''}${animated ? ' flow-link--animated' : ''}`, 'data-id': link.id });
  const arrow = link.note ? null : `url(#${selected ? 'flow-arrow-selected' : link.color ? markerId(link.color) : 'flow-arrow'})`;
  if (link.color) g.setAttribute('style', `--link-line: ${link.color}`);
  const bent = link.points?.length ? polyline(from, to, link.points, link) : null;
  const attrs = { class: 'line', d: bent ? polyPath(bent) : curvePath(curve) };
  if (arrow) attrs['marker-end'] = arrow;
  if (arrow && link.both) attrs['marker-start'] = arrow;
  // A note link is always dotted, with no arrowhead.
  const dash = link.note ? DASHES.dotted : DASHES[link.line];
  if (dash) attrs['stroke-dasharray'] = dash;
  g.append(svgEl('path', attrs));
  // A solid line shows its direction with a lighter dash drawn over it, moving the same way.
  if (animated && !dash) g.append(svgEl('path', { class: 'line-flow', d: attrs.d }));
  if (selected) {
    const { start, end } = linkEnds(from, to, link, snap.links);
    for (const pt of [start, end]) g.append(svgEl('circle', { class: 'end-handle', cx: pt.x, cy: pt.y, r: HANDLE_RADIUS - 1 }));
  }
  if (selected) for (const pt of link.points ?? []) g.append(svgEl('circle', { class: 'bend-handle', cx: pt.x, cy: pt.y, r: HANDLE_RADIUS - 1 }));
  const label = linkLabel(link);
  if (label) {
    const mid = bent ? polylineMid(bent) : curvePoint(curve, 0.5);
    // The words sit on a paper-coloured rounded patch, so the line does not run through them.
    const w = textMeasure()(label, LINK_LABEL_SIZE) + 12;
    g.append(svgEl('rect', { class: 'link-label-patch', x: mid.x - w / 2, y: mid.y - 10, width: w, height: 20, rx: 6 }));
    g.append(svgEl('text', { class: 'link-label', x: mid.x, y: mid.y }, label));
  }
  return g;
}

// An arrowhead per link colour, added to the defs as links use it.
const markerId = (hex) => `flow-arrow-${hex.slice(1)}`;

function arrowMarker(id, cls, fill) {
  const marker = svgEl('marker', { id, markerWidth: 12, markerHeight: 12, refX: 11, refY: 6, orient: 'auto-start-reverse', markerUnits: 'userSpaceOnUse' });
  marker.append(svgEl('path', cls ? { class: cls, d: 'M0 0 L12 6 L0 12 Z' } : { fill, d: 'M0 0 L12 6 L0 12 Z' }));
  return marker;
}

// Adds the marker of any link colour not yet in the defs; `made` remembers them (a handful at most).
function syncMarkers(defs, made, links) {
  for (const link of links) {
    if (!link.color || link.note || made.has(link.color)) continue;
    made.add(link.color);
    defs.append(arrowMarker(markerId(link.color), null, link.color));
  }
}

const DOTS_ID = 'flow-dots';
const PAPER = 50000;

function dotPattern() {
  const pattern = svgEl('pattern', { id: DOTS_ID, width: DOT_SPACING, height: DOT_SPACING, patternUnits: 'userSpaceOnUse' });
  pattern.append(svgEl('circle', { class: 'paper-dot', cx: DOT_SPACING / 2, cy: DOT_SPACING / 2, r: 1.2 }));
  return pattern;
}

// Builds the SVG once: a layer that pans and zooms, holding the areas (lowest), the links and the nodes.
export function createCanvas() {
  const svg = svgEl('svg', { class: 'flow-canvas', role: 'img', 'aria-label': 'Flow diagram' });
  const defs = svgEl('defs');
  defs.append(arrowMarker('flow-arrow', 'arrow'), arrowMarker('flow-arrow-selected', 'arrow arrow-selected'));
  defs.append(dotPattern());
  const made = new Set();
  const world = svgEl('g', { class: 'world' });
  // Inside the world group, so the dots pan and zoom with the flow.
  const paper = svgEl('rect', { class: 'paper', x: -PAPER, y: -PAPER, width: PAPER * 2, height: PAPER * 2, fill: `url(#${DOTS_ID})` });
  svg.append(defs, world);
  return {
    svg,
    draw(snap) {
      const { x, y, k } = snap.view;
      svg.setAttribute('class', snap.drawing ? 'flow-canvas drawing-area' : 'flow-canvas');
      world.setAttribute('transform', `translate(${x} ${y}) scale(${k})`);
      syncMarkers(defs, made, snap.links);
      const byId = new Map(snap.nodes.map((n) => [n.id, n]));
      const layers = [
        paper,
        ...(snap.areas ?? []).map((a) => drawArea(a, snap)),
        ...snap.links.map((l) => drawLink(l, snap, byId)).filter(Boolean),
        ...snap.nodes.map((n) => drawNode(n, snap)),
      ];
      for (const [i, pt] of (snap.anchors?.points ?? []).entries()) {
        layers.push(svgEl('circle', { class: `anchor-dot${snap.anchors.active === i ? ' active' : ''}`, cx: pt.x, cy: pt.y, r: 5 }));
      }
      if (snap.draft) {
        layers.push(svgEl('line', { class: 'draft', x1: snap.draft.from.x, y1: snap.draft.from.y, x2: snap.draft.to.x, y2: snap.draft.to.y }));
      }
      if (snap.box) layers.push(svgEl('rect', { class: 'select-box', x: snap.box.x, y: snap.box.y, width: snap.box.w, height: snap.box.h }));
      world.replaceChildren(...layers);
    },
  };
}
