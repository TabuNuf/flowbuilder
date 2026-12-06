// The zoom bar at the canvas's bottom right: -, the zoom in percent (a click fits), +. Thin DOM over the controller's view.
export function createZoomBar(parent, { onZoom, onFit }) {
  const bar = document.createElement('div');
  bar.className = 'se-zoom';
  const button = (text, label, fn) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', fn);
    return b;
  };
  const percent = button('100%', 'Fit to screen', onFit);
  percent.className = 'se-zoom-percent';
  bar.append(button('−', 'Zoom out', () => onZoom(1 / 1.25)), percent, button('+', 'Zoom in', () => onZoom(1.25)));
  parent.append(bar);
  return { update: (value) => { percent.textContent = `${value}%`; } };
}

// A zoom key with Cmd or ctrl: the factor to zoom by, 'fit' for Cmd-0, or null for any other key.
export function zoomKey(key) {
  if (key === '=' || key === '+') return 1.25;
  if (key === '-' || key === '_') return 1 / 1.25;
  return key === '0' ? 'fit' : null;
}
