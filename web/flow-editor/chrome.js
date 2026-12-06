// The small pieces of page furniture the flow canvas needs: toolbar, in-place name box, context menu, notice.
function button(label, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

export function createToolbar({ onAdd, onFit }) {
  const bar = document.createElement('div');
  bar.className = 'flow-toolbar';
  bar.setAttribute('role', 'toolbar');
  bar.append(
    button('+ Screen', () => onAdd('screen')),
    button('+ Action', () => onAdd('action')),
    button('+ Condition', () => onAdd('condition')),
    button('Fit view', onFit),
  );
  return bar;
}

// A text box over the canvas at a screen position. Enter commits (even empty), Escape cancels, leaving it commits unless empty.
export function createEditBox(host) {
  let input = null;
  function close() {
    const old = input;
    input = null;
    old?.remove();
  }
  return {
    close,
    open({ x, y, width, initial, placeholder = '', label, commit }) {
      close();
      const box = document.createElement('input');
      input = box;
      box.type = 'text';
      box.className = 'flow-edit';
      box.value = initial;
      box.placeholder = placeholder;
      box.setAttribute('aria-label', label);
      const w = Math.max(140, width);
      box.style.width = `${w}px`;
      box.style.left = `${x - w / 2}px`;
      box.style.top = `${y - 14}px`;
      const finish = (accept) => {
        if (input !== box) return;
        const text = box.value;
        close();
        if (accept) commit(text);
      };
      box.addEventListener('keydown', (event) => {
        event.stopPropagation();
        if (event.key === 'Enter') finish(true);
        else if (event.key === 'Escape') finish(false);
      });
      box.addEventListener('blur', () => finish(box.value.trim() !== ''));
      host.append(box);
      box.focus();
      box.select();
    },
  };
}

export function createContextMenu(host) {
  let menu = null;
  function hide() {
    menu?.remove();
    menu = null;
  }
  return {
    hide,
    show(point, items, pick) {
      hide();
      if (items.length === 0) return;
      menu = document.createElement('ul');
      menu.className = 'flow-menu';
      menu.setAttribute('role', 'menu');
      menu.style.left = `${point.x}px`;
      menu.style.top = `${point.y}px`;
      for (const item of items) {
        const li = document.createElement('li');
        const b = button(item.label, () => { hide(); pick(item.id); });
        b.setAttribute('role', 'menuitem');
        li.append(b);
        menu.append(li);
      }
      host.append(menu);
    },
  };
}

export function createNotice(host) {
  let timer = null;
  let node = null;
  return function notify(text) {
    node?.remove();
    node = document.createElement('div');
    node.className = 'flow-notice';
    node.setAttribute('role', 'status');
    node.textContent = text;
    host.append(node);
    clearTimeout(timer);
    timer = setTimeout(() => { node?.remove(); node = null; }, 5000);
  };
}
