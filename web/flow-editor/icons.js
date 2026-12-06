// The small line pictures of the flow's toolbar and drop popup, drawn in the text colour on a 14 x 14 box.
import { svgEl } from './render.js';

const DRAW = {
  rect: () => [svgEl('rect', { x: 1.5, y: 3, width: 11, height: 8, rx: 1.5 })],
  circle: () => [svgEl('circle', { cx: 7, cy: 7, r: 5.5 })],
  diamond: () => [svgEl('polygon', { points: '7,1 13,7 7,13 1,7' })],
  // A sticky note: a square with its top-right corner folded.
  note: () => [svgEl('path', { d: 'M1.5 1.5 H9 L12.5 5 V12.5 H1.5 Z M9 1.5 V5 H12.5' })],
  area: () => [svgEl('rect', { x: 1.5, y: 2.5, width: 11, height: 9, rx: 1.5, 'stroke-dasharray': '2.5 2' })],
  fit: () => [svgEl('path', { d: 'M1.5 5 V1.5 H5 M9 1.5 H12.5 V5 M12.5 9 V12.5 H9 M5 12.5 H1.5 V9' })],
  // An eye with a slash through it: hide.
  hide: () => [svgEl('path', { d: 'M1 7 Q7 1 13 7 Q7 13 1 7 Z' }), svgEl('circle', { cx: 7, cy: 7, r: 1.8 }), svgEl('path', { d: 'M2 12 L12 2' })],
  // A dashed arrow: animate.
  animate: () => [svgEl('path', { d: 'M1 7 H3 M5 7 H7 M9 7 H12 M9 4 L12 7 L9 10' })],
};

export function shapeIcon(kind, size = 14) {
  const svg = svgEl('svg', { class: 'shape-icon', 'data-shape': kind, width: size, height: size, viewBox: '0 0 14 14', 'aria-hidden': 'true' });
  svg.append(...(DRAW[kind] ?? DRAW.rect)());
  return svg;
}
