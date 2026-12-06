// Area shapes and hit testing in world coordinates, with no DOM. An area's x and y are its top-left corner.
import { MIN_AREA } from '/domain/flow/index.js';

export const TITLE_H = 26;
export const DEFAULT_AREA = { w: 400, h: 260 };

// The topmost area (later is drawn on top) whose title bar is under the point, or null.
export function titleAt(areas, x, y) {
  for (let i = areas.length - 1; i >= 0; i--) {
    const a = areas[i];
    if (x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + TITLE_H) return a;
  }
  return null;
}

// True when the point is on the area's bottom-right resize handle; `k` is the zoom.
export function hitAreaCorner(area, x, y, k) {
  return Math.hypot(x - (area.x + area.w), y - (area.y + area.h)) <= 11 / k;
}

// The size a corner drag gives: the top-left stays, never below the minimum.
export function dragAreaSize(area, x, y) {
  return { w: Math.max(MIN_AREA.w, Math.round(x - area.x)), h: Math.max(MIN_AREA.h, Math.round(y - area.y)) };
}

// The rectangle a draw drag gives; one smaller than the minimum (or a plain click) gives the default size at the press point.
export function drawnRect(from, to, moved) {
  const w = Math.round(Math.abs(to.x - from.x));
  const h = Math.round(Math.abs(to.y - from.y));
  if (!moved || w < MIN_AREA.w || h < MIN_AREA.h) return { x: Math.round(from.x), y: Math.round(from.y), ...DEFAULT_AREA };
  return { x: Math.round(Math.min(from.x, to.x)), y: Math.round(Math.min(from.y, to.y)), w, h };
}

// True when a node's centre lies inside the area: the nodes that move with it.
export const holds = (area, node) => node.x >= area.x && node.x <= area.x + area.w && node.y >= area.y && node.y <= area.y + area.h;
