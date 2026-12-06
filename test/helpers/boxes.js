// A rough layout for controller tests, standing in for the browser's: children stack along the parent's direction from
// its padding corner at their px width and height (a % of the parent, or the parent's content size across the axis when
// auto), margins add space, absolute children sit at left and top. Justify, align, wrap and reverse are ignored.
const len = (v, whole, fallback) => {
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && v.endsWith('%')) return (whole * parseFloat(v)) / 100;
  return fallback;
};

export function layoutBoxes(root, size) {
  const boxes = {};
  const place = (node, box) => {
    boxes[node.id] = box;
    const s = node.style ?? {};
    const pl = s.paddingLeft ?? 0;
    const pt = s.paddingTop ?? 0;
    const inner = { w: box.w - pl - (s.paddingRight ?? 0), h: box.h - pt - (s.paddingBottom ?? 0) };
    const row = (s.flexDirection ?? 'column').startsWith('row');
    let at = 0;
    for (const c of node.children ?? []) {
      const cs = c.style ?? {};
      const w = len(cs.width, inner.w, row ? 0 : inner.w);
      const h = len(cs.height, inner.h, row ? inner.h : 0);
      if (cs.position === 'absolute') {
        place(c, { x: box.x + len(cs.left, box.w, 0), y: box.y + len(cs.top, box.h, 0), w, h });
        continue;
      }
      const ml = cs.marginLeft ?? 0;
      const mt = cs.marginTop ?? 0;
      if (row) { place(c, { x: box.x + pl + at + ml, y: box.y + pt + mt, w, h }); at += ml + w + (cs.marginRight ?? 0); }
      else { place(c, { x: box.x + pl + ml, y: box.y + pt + at + mt, w, h }); at += mt + h + (cs.marginBottom ?? 0); }
    }
  };
  place(root, { x: 0, y: 0, w: size.w, h: size.h });
  return boxes;
}
