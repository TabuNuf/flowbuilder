// The small picture on each palette entry: the part (or a pattern's parts) drawn by the wireframe renderer, scaled to fit.
import { COMPONENTS, PATTERNS } from '/domain/screens/index.js';
import { renderElement } from '../wireframe/index.js';

export const THUMB = Object.freeze({ w: 40, h: 24 });

const box = (def) => ({ type: def.type, label: def.label, items: def.items, x: def.x ?? 0, y: def.y ?? 0, w: def.w, h: def.h });

// What to draw for a palette piece: its elements, the size they span, and the scale and offset that fit them in THUMB. Null for an unknown piece.
export function thumbnailPlan(kind, id) {
  let elements;
  let w;
  let h;
  if (kind === 'component' && COMPONENTS[id]) {
    const def = COMPONENTS[id];
    elements = [box({ type: id, label: def.label, items: def.items, w: def.w, h: def.h })];
    ({ w, h } = def);
  } else if (kind === 'pattern' && PATTERNS[id]) {
    const pattern = PATTERNS[id];
    // Until T-005.8 draws thumbnails with the layout engine: each node of the tree in its own box, stacked at the corner.
    const nodes = (n) => [n, ...n.children.flatMap(nodes)];
    elements = nodes(pattern.root).map((n) => box({ type: n.type, label: n.label, items: n.items ?? COMPONENTS[n.type].items, w: Number.isFinite(n.style.width) ? n.style.width : pattern.w, h: Number.isFinite(n.style.height) ? n.style.height : pattern.h }));
    ({ w, h } = pattern);
  } else {
    return null;
  }
  elements = elements.map((e, i) => ({ ...e, id: `thumb${i}` }));
  const scale = Math.min(THUMB.w / w, THUMB.h / h);
  return { elements, w, h, scale, dx: (THUMB.w - w * scale) / 2, dy: (THUMB.h - h * scale) / 2 };
}

export function createThumbnail(kind, id) {
  const plan = thumbnailPlan(kind, id);
  const thumb = document.createElement('span');
  thumb.className = 'se-thumb';
  thumb.setAttribute('aria-hidden', 'true');
  if (!plan) return thumb;
  const art = document.createElement('span');
  art.className = 'se-thumb-art';
  art.style.width = `${plan.w}px`;
  art.style.height = `${plan.h}px`;
  art.style.transform = `translate(${plan.dx}px, ${plan.dy}px) scale(${plan.scale})`;
  for (const element of plan.elements) art.append(renderElement(document, element));
  thumb.append(art);
  return thumb;
}
