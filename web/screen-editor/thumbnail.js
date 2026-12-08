// The small picture on each palette entry: the part, or a pattern's whole tree, drawn by the wireframe renderer with the
// browser's flex layout, scaled to fit.
import { COMPONENTS, PATTERNS, flatten } from '/domain/screens/index.js';
import { renderScreen } from '../wireframe/index.js';

export const THUMB = Object.freeze({ w: 40, h: 24 });

// A node as a placed element would be drawn: the catalogue's style, the type's standard, then the node's own settings.
// `standards` is state().standards (type to flat entry). The node's label, items and children are kept as they are.
function resolved(node, standards) {
  const { unit, label, items, children, ...std } = standards[node.type] ?? {};
  const own = node.unit ?? unit;
  return { ...node, style: { ...COMPONENTS[node.type]?.style, ...std, ...node.style }, ...(own === '%' ? { unit: '%' } : {}), children: (node.children ?? []).map((c) => resolved(c, standards)) };
}

const pxSize = (piece, key, fallback) => (piece.unit !== '%' && typeof piece.style[key] === 'number' ? piece.style[key] : fallback);

// What to draw for a palette piece: its tree under a frame of its size, and the scale and offset that fit it in THUMB.
// A component with a standard is drawn from it (resolved style, its label, items and children), else from the catalogue;
// a pattern keeps its catalogue tree with each piece resolved through the standards.
// `elements` lists the tree's elements. Null for an unknown piece.
export function thumbnailPlan(kind, id, standards = {}) {
  let piece;
  let w;
  let h;
  if (kind === 'component' && COMPONENTS[id]) {
    const def = COMPONENTS[id];
    const std = standards[id];
    piece = { ...resolved({ type: id, label: std?.label ?? def.label, items: std?.items ?? def.items, style: {}, children: std?.children ?? [] }, standards), id: 'thumb-piece' };
    w = pxSize(piece, 'width', def.w);
    h = pxSize(piece, 'height', def.h);
  } else if (kind === 'pattern' && PATTERNS[id]) {
    piece = resolved(PATTERNS[id].root, standards);
    ({ w, h } = PATTERNS[id]);
  } else {
    return null;
  }
  const root = { id: 'thumb-frame', type: 'visualElement', style: { width: w, height: h }, children: [piece] };
  const scale = Math.min(THUMB.w / w, THUMB.h / h);
  return { root, elements: [piece, ...flatten(piece)], w, h, scale, dx: (THUMB.w - w * scale) / 2, dy: (THUMB.h - h * scale) / 2 };
}

// What a picture depends on: the types it draws and their standards. Equal keys draw the same picture.
export function thumbnailKey(kind, id, standards = {}) {
  const plan = thumbnailPlan(kind, id, standards);
  return JSON.stringify(plan ? [...new Set(plan.elements.map((e) => e.type))].sort().map((t) => [t, standards[t] ?? null]) : null);
}

export function createThumbnail(kind, id, standards = {}) {
  const plan = thumbnailPlan(kind, id, standards);
  const thumb = document.createElement('span');
  thumb.className = 'se-thumb';
  thumb.setAttribute('aria-hidden', 'true');
  if (!plan) return thumb;
  const art = document.createElement('span');
  art.className = 'se-thumb-art';
  art.style.width = `${plan.w}px`;
  art.style.height = `${plan.h}px`;
  art.style.transform = `translate(${plan.dx}px, ${plan.dy}px) scale(${plan.scale})`;
  art.append(renderScreen(document, plan.root));
  thumb.append(art);
  return thumb;
}
