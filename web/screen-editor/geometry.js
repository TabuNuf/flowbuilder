// The screen canvas's maths with no DOM: grid snapping, scale to fit, corner handles, move and resize, nudging.
export const GRID = 8;
export const MIN_SIZE = 8;
const HANDLE_REACH = 7; // pixels on the page around a corner that still grab it

export const snap = (value, grid = GRID) => Math.round(value / grid) * grid;

// The scale that shows the whole canvas inside the pane; never above 1, never zero.
export function fitScale(size, avail) {
  const k = Math.min(1, avail.w / size.w, avail.h / size.h);
  return Number.isFinite(k) && k > 0 ? k : 0.05;
}

export const contains = (rect, x, y) => x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;

const CORNERS = { nw: (r) => [r.x, r.y], ne: (r) => [r.x + r.w, r.y], sw: (r) => [r.x, r.y + r.h], se: (r) => [r.x + r.w, r.y + r.h] };
export const HANDLES = Object.keys(CORNERS);

export function handlePoints(rect) {
  return HANDLES.map((handle) => { const [x, y] = CORNERS[handle](rect); return { handle, x, y }; });
}

// The corner under a point, if any; k is the scale, so the reach stays the same size on the page.
export function hitHandle(rect, x, y, k) {
  const reach = HANDLE_REACH / k;
  let best = null;
  let bestD = reach;
  for (const p of handlePoints(rect)) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= bestD) { best = p.handle; bestD = d; }
  }
  return best;
}

// Drags one corner: width and height follow it (the west and north corners grow the other way), on the grid, at least min.
export function resizeBox(size, handle, dx, dy, { grid = GRID, min = MIN_SIZE } = {}) {
  const w = size.w + (handle.includes('w') ? -dx : dx);
  const h = size.h + (handle.includes('n') ? -dy : dy);
  return { w: Math.max(snap(w, grid), min), h: Math.max(snap(h, grid), min) };
}

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

// An arrow key's step: 1, or 10 with Shift; null for any other key.
export function nudgeStep(key, shift) {
  const dir = ARROWS[key];
  if (!dir) return null;
  const n = shift ? 10 : 1;
  return { dx: dir[0] * n, dy: dir[1] * n };
}

// Where a page point lands on the canvas, given the canvas's page rectangle and scale.
export function toCanvas(client, rect, k) {
  return { x: (client.x - rect.left) / k, y: (client.y - rect.top) / k };
}

// The top-left that puts a w x h piece centred on a point, on the grid.
export function centredAt(point, w, h) {
  return { x: snap(point.x - w / 2), y: snap(point.y - h / 2) };
}

// Keeps a piece's top-left so the piece stays inside the canvas when it fits.
export function clampTo(size, pos, w, h) {
  return { x: Math.min(Math.max(pos.x, 0), Math.max(size.w - w, 0)), y: Math.min(Math.max(pos.y, 0), Math.max(size.h - h, 0)) };
}
