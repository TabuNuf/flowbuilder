// Keeps the share rule across a change that restyles elements in place (a standard set or cleared, a reset to standard):
// a container that turned between row and column swaps its shares; an element that joined or left its parent's shares is added, or the rest refill.
import { locate } from './tree.js';
import { isRow, isShare, addShares, fillShares, swapShares } from './shares.js';

// Records `targets` (elements under `root`) before the change; the returned function settles the shares after it.
export function watchShares(root, targets, r) {
  const before = targets.map((e) => ({ e, row: isRow(e, r), share: isShare(e, r) }));
  return () => {
    for (const { e, row, share } of before) {
      if (isRow(e, r) !== row) swapShares(e, r);
      const now = isShare(e, r);
      const parent = now === share ? null : locate(root, e.id)?.parent;
      if (parent && now) addShares(parent, [e], {}, r);
      else if (parent) fillShares(parent, r);
    }
  };
}

const KEPT_ON_RESET = ['position', 'left', 'top', 'right', 'bottom'];

// Reset to standard: clears every own setting of `targets` but position and offsets. One that stays a % share keeps its own size, so the split holds.
export function resetOwn(root, targets, r) {
  const settle = watchShares(root, targets, r);
  for (const e of targets) {
    const share = isShare(e, r);
    const { width, height } = e.style;
    e.style = Object.fromEntries(KEPT_ON_RESET.filter((k) => Object.hasOwn(e.style, k)).map((k) => [k, e.style[k]]));
    delete e.unit;
    if (share && isShare(e, r)) Object.assign(e.style, width === undefined ? {} : { width }, height === undefined ? {} : { height });
  }
  settle();
}
