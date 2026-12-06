// The screen canvas's pan and zoom, with no DOM. A view is {x, y, k}: the canvas's top-left in the canvas area's page
// pixels, and k times the fit scale. Null means fitted: centred, k 1. Measured boxes stay in canvas units; only the
// scale the page draws and divides by changes.
import { panBy } from '../viewport/index.js';

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4;
export const PAD = 16; // the room around the canvas at fit, on each side

// The whole canvas area from the room inside the padding.
export const areaOf = (room) => ({ w: room.w + 2 * PAD, h: room.h + 2 * PAD });

const clamp = (k) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k));

// The fitted view: the screen's size at `fit`, centred in an area of the given page size.
export function fitView(size, area, fit) {
  return { x: (area.w - size.w * fit) / 2, y: (area.h - size.h * fit) / 2, k: 1 };
}

// Zooms by `factor` (k stays within 0.25 to 4) keeping the canvas point under (px, py) where it is.
export function zoomAt(view, fit, px, py, factor) {
  const k = clamp(view.k * factor);
  const cx = (px - view.x) / (fit * view.k);
  const cy = (py - view.y) / (fit * view.k);
  return { k, x: px - cx * fit * k, y: py - cy * fit * k };
}

// The state the controller keeps: the view of the open screen, fitted until the user pans or zooms.
// context() gives {screenId, size, area, fit}: the open screen, its size, the canvas area's page size and the fit scale.
export class ScreenView {
  #context;
  #view = null;
  #screenId = null;

  constructor(context) { this.#context = context; }

  // The current view; a different screen than last time opens fitted.
  get view() {
    const { screenId, size, area, fit } = this.#context();
    if (screenId !== this.#screenId) { this.#screenId = screenId; this.#view = null; }
    return this.#view ?? (size ? fitView(size, area, fit) : { x: 0, y: 0, k: 1 });
  }

  // Canvas units to page pixels.
  get scale() { return this.#context().fit * this.view.k; }

  get percent() { return Math.round(this.scale * 100); }

  // Wheel or two-finger scroll: pan by the deltas.
  pan(dx, dy) { this.#view = panBy(this.view, -dx, -dy); }

  // A pan drag (middle button or Space): the canvas follows the pointer by its page-pixel move.
  drag(dx, dy) { this.#view = panBy(this.view, dx, dy); }

  // Zooms around (px, py), a page point in the canvas area.
  zoom(px, py, factor) { this.#view = zoomAt(this.view, this.#context().fit, px, py, factor); }

  // Zooms around the area's centre (the keys and the bar's buttons).
  zoomCentre(factor) {
    const { area } = this.#context();
    this.zoom(area.w / 2, area.h / 2, factor);
  }

  fit() { this.#view = null; }
}
