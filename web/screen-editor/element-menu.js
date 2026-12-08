// The right-click menu on an element in Screens. The items and their enabled state are plain data for a test;
// createElementMenu is the thin DOM that shows them at the pointer.

// The style keys a standard never holds: where the element sits.
const POSITION_KEYS = ['position', 'left', 'top', 'right', 'bottom'];

// True when an element's `own` list holds a setting the standard could have given it.
export const setsOwnStyle = (own = []) => own.some((k) => !POSITION_KEYS.includes(k));

// `canPaste`: something is copied. Delete is always on: deleting a generated element deletes its action too.
// `typeName` names the element's type; `hasStandard`: the type has a standard, so "Reset standard" is offered;
// `own`: the keys the element sets itself, so "Reset to standard" is offered when one is not a position key.
export function elementMenuItems({ canPaste = false, typeName = null, hasStandard = false, own = [] } = {}) {
  const standards = typeName ? [{ id: 'setStandard', label: `Set as standard for ${typeName}`, enabled: true }] : [];
  if (typeName && setsOwnStyle(own)) standards.push({ id: 'resetToStandard', label: 'Reset to standard', enabled: true });
  if (typeName && hasStandard) standards.push({ id: 'clearStandard', label: `Reset standard for ${typeName}`, enabled: true });
  return [
    { id: 'copy', label: 'Copy', enabled: true },
    { id: 'paste', label: 'Paste', enabled: canPaste },
    { id: 'duplicate', label: 'Duplicate', enabled: true },
    ...standards,
    { id: 'delete', label: 'Delete', enabled: true },
  ];
}

// open(x, y, items, onPick) shows the menu at a page position; Escape or a press elsewhere closes it.
export function createElementMenu(doc = document) {
  let menu = null;
  let offs = [];
  const close = () => {
    for (const off of offs) off();
    offs = [];
    menu?.remove();
    menu = null;
  };
  const listen = (target, type, fn, capture) => {
    target.addEventListener(type, fn, capture);
    offs.push(() => target.removeEventListener(type, fn, capture));
  };
  return {
    open(x, y, items, onPick) {
      close();
      menu = doc.createElement('ul');
      menu.className = 'element-menu';
      menu.setAttribute('role', 'menu');
      for (const item of items) {
        const li = doc.createElement('li');
        const button = doc.createElement('button');
        button.type = 'button';
        button.textContent = item.label;
        button.disabled = !item.enabled;
        button.addEventListener('click', () => { close(); onPick(item.id); });
        li.append(button);
        menu.append(li);
      }
      Object.assign(menu.style, { left: `${x}px`, top: `${y}px` });
      doc.body.append(menu);
      listen(doc, 'pointerdown', (e) => { if (!menu?.contains(e.target)) close(); }, true);
      listen(doc, 'keydown', (e) => { if (e.key === 'Escape') close(); });
    },
    close,
  };
}
