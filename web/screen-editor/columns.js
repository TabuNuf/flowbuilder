// The side columns of Screens: each a column of boxes. Left: the screen list, Layers, the palette; right: the properties.
// The Layers box sits in the left column between the list and the palette, or in the right one below the properties.
export function createColumns(doc, { dock = 'left' } = {}) {
  const make = (tag, className) => {
    const el = doc.createElement(tag);
    el.className = className;
    return el;
  };
  const left = make('aside', 'se-col');
  const right = make('aside', 'se-col se-right');
  const list = make('div', 'se-box se-box-list');
  const layers = make('div', 'se-box se-box-layers');
  const palette = make('div', 'se-box se-box-palette');
  const props = make('div', 'se-box se-box-props');
  const marker = make('div', 'se-dock-marker');
  let docked = dock === 'right' ? 'right' : 'left';

  // Lays the boxes out for the current dock; `marked` is the side whose slot shows the marker, if any.
  const lay = (marked = null) => {
    const slot = (side) => (marked === side && marked !== docked ? [marker] : []);
    left.replaceChildren(list, ...(docked === 'left' ? [layers] : []), ...slot('left'), palette);
    right.replaceChildren(props, ...(docked === 'right' ? [layers] : []), ...slot('right'));
  };
  lay();

  return {
    left, right, list, layers, palette, props,
    get docked() { return docked; },
    dock(side) { docked = side === 'right' ? 'right' : 'left'; lay(); },
    mark(side) { lay(side); }, // null clears the marker
    rects() {
      const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
      return { left: box(left), right: box(right) };
    },
  };
}
