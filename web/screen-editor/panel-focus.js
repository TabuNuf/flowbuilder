// Focus in the properties panel. The panel is rebuilt after every commit, which used to drop the focused field, so Tab
// went on from the top of the page. Every control carries data-field; the panel restores focus by that key after a
// rebuild and steps Tab and Shift-Tab through the keys itself, in reading order (the DOM order: left, right, then down).

// The key Tab (or Shift-Tab with `back`) moves to from `current`, wrapping inside the panel; null with no fields.
export function nextField(keys, current, back = false) {
  if (!keys.length) return null;
  const at = keys.indexOf(current);
  if (at < 0) return back ? keys.at(-1) : keys[0];
  return keys[(at + (back ? keys.length - 1 : 1)) % keys.length];
}

const fieldsOf = (box) => [...box.querySelectorAll('[data-field]')].filter((n) => !n.disabled);

// Thin DOM over one panel box: call before() ahead of a rebuild and after() once it is done.
export function createPanelFocus(box, doc = document) {
  let pending = null; // the key Tab asked for, while a commit may still rebuild the panel
  const focus = (key) => fieldsOf(box).find((n) => n.dataset.field === key)?.focus();

  box.addEventListener('keydown', (e) => {
    const field = e.target.closest?.('[data-field]');
    if (e.key !== 'Tab' || !field || !box.contains(field)) return;
    e.preventDefault();
    pending = nextField(fieldsOf(box).map((n) => n.dataset.field), field.dataset.field, e.shiftKey);
    field.blur(); // commits a changed value, which may rebuild the panel and land on `pending` in after()
    if (pending) focus(pending);
    pending = null;
  });

  let kept = null;
  return {
    before() { kept = pending ?? (box.contains(doc.activeElement) ? doc.activeElement.dataset?.field ?? null : null); },
    after() { if (kept) focus(kept); kept = null; },
  };
}
