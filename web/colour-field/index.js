// The colour picker row Flow and Screens share, below both editors like web/wireframe/: a colour input and a None button.
// The picker rests on the colour the object draws with while none is set.

// A colour field: what is stored (null for none), and what the picker shows, which is the resting colour (the paper for
// a fill, the marker for a line or text) while none is set.
export function colourField(stored, paperHex) {
  return { value: stored ?? null, shown: stored ?? paperHex, isNone: stored == null };
}

// A computed colour as the browser reports it (functional notation, three channels) to the hex form a colour input takes;
// null when it is not that shape.
export function rgbToHex(text) {
  const m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(String(text));
  if (!m) return null;
  return `#${[m[1], m[2], m[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('')}`;
}

// A token's colour as a colour input takes it, read from the page.
export function tokenHex(token) {
  const probe = document.createElement('span');
  probe.style.color = `var(${token})`;
  document.body.append(probe);
  const hex = rgbToHex(getComputedStyle(probe).color);
  probe.remove();
  return hex;
}

// The row: `stored` is the colour kept (null for none), `rest` the token the picker shows while none is set, `key` the
// data-field key; `onPick(value)` hears a colour or null for None.
export function colourRow({ stored, rest, key, onPick }) {
  const f = colourField(stored ?? null, tokenHex(rest));
  const wrap = document.createElement('div');
  wrap.className = 'se-colour';
  const input = document.createElement('input');
  input.type = 'color';
  input.dataset.field = `colour:${key}`;
  if (f.shown) input.value = f.shown;
  input.classList.toggle('is-default', f.isNone);
  input.addEventListener('change', () => onPick(input.value));
  const none = document.createElement('button');
  none.type = 'button';
  none.className = 'se-none';
  none.textContent = 'None';
  none.dataset.field = `colour-none:${key}`;
  none.disabled = f.isNone;
  none.addEventListener('click', () => onPick(null));
  wrap.append(input, none);
  return wrap;
}
