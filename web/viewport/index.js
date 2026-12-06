// The pan and zoom helpers Flow and Screens share. A view is {x, y, k, ...}; each editor keeps its own fit and zoom-at maths.

export const wheelFactor = (deltaY) => Math.exp(-deltaY * 0.0015);

// Pans by (dx, dy) screen pixels.
export const panBy = (view, dx, dy) => ({ ...view, x: view.x + dx, y: view.y + dy });

// What a zoom key asks for with Cmd/Ctrl held: a factor, 'fit', or null for any other key.
export function zoomKey(key) {
  if (key === '=' || key === '+') return 1.25;
  if (key === '-' || key === '_') return 1 / 1.25;
  return key === '0' ? 'fit' : null;
}
