// The right-click menu on an element in Screens. The items and their enabled state are plain data for a test;
// createElementMenu is the thin DOM that shows them at the pointer.

// `canPaste`: something is copied. Delete is always on: deleting a generated element deletes its action too.
// `typeName` names the element's type; `hasDefault`: a default is stored for it, so Reset is offered.
export function elementMenuItems({ canPaste = false, typeName = null, hasDefault = false } = {}) {
  const defaults = typeName ? [{ id: 'useDefault', label: `Use as default for ${typeName}`, enabled: true }] : [];
  if (typeName && hasDefault) defaults.push({ id: 'resetDefault', label: `Reset default for ${typeName}`, enabled: true });
  return [
    { id: 'copy', label: 'Copy', enabled: true },
    { id: 'paste', label: 'Paste', enabled: canPaste },
    { id: 'duplicate', label: 'Duplicate', enabled: true },
    ...defaults,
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
