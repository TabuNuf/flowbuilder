// The colour picker row Flow and Screens share, below both editors like web/wireframe/: a colour input, an opacity field and a None button.
// The picker rests on the colour the object draws with while none is set.

// A stored colour as the picker hex (#rrggbb) and the opacity percent 0 to 100; #rrggbb is fully opaque.
export function splitColour(stored) {
  const m = /^(#[0-9a-f]{6})([0-9a-f]{2})?$/i.exec(String(stored ?? ''));
  if (!m) return { hex: null, opacity: 100 };
  return { hex: m[1].toLowerCase(), opacity: m[2] ? Math.round(parseInt(m[2], 16) / 2.55) : 100 };
}

// A picker hex and an opacity percent as one stored value: #rrggbb at 100, else #rrggbbaa with alpha = round(p * 2.55).
export function combineColour(hex, opacity) {
  const p = Math.min(100, Math.max(0, Math.round(Number(opacity))));
  if (!Number.isFinite(p) || p >= 100) return hex.toLowerCase();
  return hex.toLowerCase() + Math.round(p * 2.55).toString(16).padStart(2, '0');
}

// A colour field: what is stored (null for none), and what the picker shows, which is the resting colour (the paper for
// a fill, the marker for a line or text) while none is set.
export function colourField(stored, paperHex) {
  return { value: stored ?? null, shown: splitColour(stored).hex ?? paperHex, isNone: stored == null };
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
  const { opacity } = splitColour(stored);
  const wrap = document.createElement('div');
  wrap.className = 'cf-colour';
  const input = document.createElement('input');
  input.type = 'color';
  input.dataset.field = `colour:${key}`;
  if (f.shown) input.value = f.shown;
  input.classList.toggle('is-default', f.isNone);
  const pct = document.createElement('input');
  pct.type = 'number';
  pct.className = 'cf-opacity';
  pct.min = '0';
  pct.max = '100';
  pct.step = '1';
  pct.value = String(opacity);
  pct.disabled = f.isNone;
  pct.title = 'Opacity %';
  pct.setAttribute('aria-label', 'Opacity %');
  pct.dataset.field = `opacity:${key}`;
  const unit = document.createElement('span');
  unit.className = 'cf-unit';
  unit.textContent = '%';
  input.addEventListener('change', () => onPick(combineColour(input.value, pct.value)));
  pct.addEventListener('change', () => onPick(combineColour(input.value, pct.value)));
  const none = document.createElement('button');
  none.type = 'button';
  none.className = 'cf-none';
  none.textContent = 'None';
  none.dataset.field = `colour-none:${key}`;
  none.disabled = f.isNone;
  none.addEventListener('click', () => onPick(null));
  wrap.append(input, pct, unit, none);
  return wrap;
}
