// The share rule: relative children of one container that are in % fill its main axis between them (width in a row,
// height in a column). Pure edits of the container's children, run by ScreenSet inside the command that caused them.
import { STYLE_KEYS, resolveStyle } from './layout.js';

const round2 = (n) => Math.round(n * 100) / 100;
export const isRow = (container) => resolveStyle(container.style).flexDirection.startsWith('row');
const mainKey = (container) => (isRow(container) ? 'width' : 'height');
const crossKey = (container) => (isRow(container) ? 'height' : 'width');

// A child that takes part: relative, and written in %.
export const isShare = (e) => e.style?.position !== 'absolute' && e.unit === '%';
export const shareSiblings = (container) => (container.children ?? []).filter(isShare);

const percent = (value) => (typeof value === 'string' && value.endsWith('%') ? parseFloat(value) : 0);

// Gives `values` (any scale) to `siblings` as shares of 100, to two decimals, the last taking the remainder.
function distribute(siblings, key, weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  let given = 0;
  siblings.forEach((e, i) => {
    const last = i === siblings.length - 1;
    const share = last ? round2(100 - given) : round2((weights[i] / total) * 100);
    given = round2(given + share);
    e.style = { ...e.style, [key]: `${share}%` };
  });
}

// Newcomers (`joined`, elements already among the children) join: every share sibling gets an equal part of the main
// axis, and with `cross` each newcomer fills the cross axis. Nothing changes unless a newcomer is a share sibling.
export function addShares(container, joined, { cross = true } = {}) {
  const added = joined.filter(isShare);
  if (added.length === 0) return;
  const siblings = shareSiblings(container);
  distribute(siblings, mainKey(container), siblings.map(() => 1));
  if (cross) for (const e of added) e.style = { ...e.style, [crossKey(container)]: '100%' };
}

// One left (deleted, or moved out): the rest scale in proportion to fill the axis again.
export function fillShares(container) {
  const siblings = shareSiblings(container);
  if (siblings.length === 0) return;
  const key = mainKey(container);
  const weights = siblings.map((e) => percent(e.style[key]));
  distribute(siblings, key, weights.some((w) => w > 0) ? weights : weights.map(() => 1));
}

// The container turned between row and column: its share siblings swap width and height, so the split turns with it.
export function swapShares(container) {
  for (const e of shareSiblings(container)) {
    const { width, height } = e.style;
    const next = { ...e.style, width: height, height: width };
    e.style = Object.fromEntries(STYLE_KEYS.filter((k) => next[k] !== undefined).map((k) => [k, next[k]]));
  }
}
