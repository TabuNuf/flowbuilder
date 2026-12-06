// The extra drawings inside a node's outline, with no state: a screen's header and footer bars.
import { svgEl } from './render.js';
import { halfExtents } from './geometry.js';
import { bandHeight } from './label.js';

// A screen is drawn as a screen: a wash band at the top and bottom, each with a line towards the middle; nothing inside them.
export function screenBands(node) {
  if (node.type !== 'screen') return [];
  const { hw, hh } = halfExtents(node);
  const band = bandHeight(hh * 2);
  const left = node.x - hw;
  const top = node.y - hh;
  const bottom = node.y + hh;
  return [
    svgEl('path', { class: 'screen-band', d: `M${left} ${top + band} V${top + 6} Q${left} ${top} ${left + 6} ${top} H${left + hw * 2 - 6} Q${left + hw * 2} ${top} ${left + hw * 2} ${top + 6} V${top + band} Z` }),
    svgEl('path', { class: 'screen-band', d: `M${left} ${bottom - band} V${bottom - 6} Q${left} ${bottom} ${left + 6} ${bottom} H${left + hw * 2 - 6} Q${left + hw * 2} ${bottom} ${left + hw * 2} ${bottom - 6} V${bottom - band} Z` }),
    svgEl('line', { class: 'screen-rule', x1: left, y1: top + band, x2: left + hw * 2, y2: top + band }),
    svgEl('line', { class: 'screen-rule', x1: left, y1: bottom - band, x2: left + hw * 2, y2: bottom - band }),
  ];
}
