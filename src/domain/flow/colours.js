// The fill and line colours a node, area or link may carry: #rrggbb or #rrggbbaa, kept lower-case (an alpha of ff is stored as #rrggbb); absent means the canvas default.
const HEX = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

// The colour as stored, null to clear, or undefined when it is not a colour.
export function cleanColour(value) {
  if (value === null) return null;
  if (typeof value !== 'string' || !HEX.test(value)) return undefined;
  const hex = value.toLowerCase();
  return hex.length === 9 && hex.endsWith('ff') ? hex.slice(0, 7) : hex;
}

// Applies {fill, line} to `target`: a colour sets the key, null removes it, a key left out stays. Refuses without a change.
export function applyColours(target, colours) {
  if (!colours || typeof colours !== 'object') return { ok: false, reason: 'Colours need values' };
  const keys = ['fill', 'line'].filter((k) => k in colours);
  const clean = keys.map((k) => cleanColour(colours[k]));
  if (clean.includes(undefined)) return { ok: false, reason: 'A colour is #rrggbb, #rrggbbaa or none' };
  keys.forEach((k, i) => { if (clean[i] === null) delete target[k]; else target[k] = clean[i]; });
  return { ok: true };
}
