import { halfExtents } from './geometry.js';

// Pan and zoom maths for the flow canvas. A view is {x, y, k}: screen = world * k + (x, y).
export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 3;

const clamp = (k) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k));

export const toWorld = (view, sx, sy) => ({ x: (sx - view.x) / view.k, y: (sy - view.y) / view.k });
export const toScreen = (view, wx, wy) => ({ x: wx * view.k + view.x, y: wy * view.k + view.y });

// Zooms by `factor` keeping the world point under (sx, sy) where it is.
export function zoomAt(view, sx, sy, factor) {
  const k = clamp(view.k * factor);
  const w = toWorld(view, sx, sy);
  return { k, x: sx - w.x * k, y: sy - w.y * k };
}

export const wheelFactor = (deltaY) => Math.exp(-deltaY * 0.0015);

// A view that shows every node, centred, never zoomed in past 1.
export function fitView(nodes, width, height, margin = 60) {
  if (nodes.length === 0 || width <= 0 || height <= 0) return { x: 0, y: 0, k: 1 };
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const n of nodes) {
    const { hw, hh } = halfExtents(n);
    left = Math.min(left, n.x - hw);
    right = Math.max(right, n.x + hw);
    top = Math.min(top, n.y - hh);
    bottom = Math.max(bottom, n.y + hh);
  }
  const k = clamp(Math.min(1, (width - 2 * margin) / (right - left), (height - 2 * margin) / (bottom - top)));
  return { k, x: width / 2 - ((left + right) / 2) * k, y: height / 2 - ((top + bottom) / 2) * k };
}

// Pans by (dx, dy) screen pixels.
export const panBy = (view, dx, dy) => ({ ...view, x: view.x + dx, y: view.y + dy });

// What a zoom key asks for with Cmd/Ctrl held: a factor, 'fit', or null for any other key.
export function zoomKey(key) {
  if (key === '=' || key === '+') return 1.25;
  if (key === '-' || key === '_') return 1 / 1.25;
  return key === '0' ? 'fit' : null;
}
