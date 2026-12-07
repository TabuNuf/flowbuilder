// The side columns of Screens: each a column of boxes. Left: the screen list, Layers, the palette; right: the properties.
export function createColumns(doc) {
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
  left.append(list, layers, palette);
  right.append(props);
  return { left, right, list, layers, palette, props };
}
