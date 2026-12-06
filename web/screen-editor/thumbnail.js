// The small picture on each palette entry: the part, or a pattern's whole tree, drawn by the wireframe renderer with the
// browser's flex layout, scaled to fit.
import { COMPONENTS, PATTERNS, flatten } from '/domain/screens/index.js';
import { renderScreen } from '../wireframe/index.js';

export const THUMB = Object.freeze({ w: 40, h: 24 });

// What to draw for a palette piece: its tree under a frame of its size, and the scale and offset that fit it in THUMB.
// `elements` lists the tree's elements. Null for an unknown piece.
export function thumbnailPlan(kind, id) {
  let piece;
  let w;
  let h;
  if (kind === 'component' && COMPONENTS[id]) {
    const def = COMPONENTS[id];
    piece = { id: 'thumb-piece', type: id, label: def.label, items: def.items, style: { ...def.style }, children: [] };
    ({ w, h } = def);
  } else if (kind === 'pattern' && PATTERNS[id]) {
    piece = PATTERNS[id].root;
    ({ w, h } = PATTERNS[id]);
  } else {
    return null;
  }
  const root = { id: 'thumb-frame', type: 'visualElement', style: { width: w, height: h }, children: [piece] };
  const scale = Math.min(THUMB.w / w, THUMB.h / h);
  return { root, elements: [piece, ...flatten(piece)], w, h, scale, dx: (THUMB.w - w * scale) / 2, dy: (THUMB.h - h * scale) / 2 };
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
  art.append(renderScreen(document, plan.root));
  thumb.append(art);
  return thumb;
}
