// The small pieces of page furniture the flow canvas needs: toolbar, in-place name box, context menu, notice.
import { svgEl } from './render.js';

function button(label, onClick, icon) {
  const b = document.createElement('button');
  b.type = 'button';
  b.addEventListener('click', onClick);
  if (!icon) {
    b.textContent = label;
    return b;
  }
  const name = document.createElement('span');
  name.textContent = label;
  b.append(icon, name);
  return b;
}

// A 14 px picture of a node's shape, drawn in the text colour.
export function shapeIcon(kind) {
  const svg = svgEl('svg', { class: 'shape-icon', 'data-shape': kind, width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true' });
  if (kind === 'circle') svg.append(svgEl('circle', { cx: 7, cy: 7, r: 5.5 }));
  else if (kind === 'diamond') svg.append(svgEl('polygon', { points: '7,1 13,7 7,13 1,7' }));
  else svg.append(svgEl('rect', { x: 1.5, y: 3, width: 11, height: 8, rx: 1.5 }));
  return svg;
}

export function createToolbar({ onAdd, onArea, onFit }) {
  const bar = document.createElement('div');
  bar.className = 'flow-toolbar';
  bar.setAttribute('role', 'toolbar');
  bar.append(
    button('+ Screen', () => onAdd('screen'), shapeIcon('rect')),
    button('+ Action', () => onAdd('action'), shapeIcon('circle')),
    button('+ Condition', () => onAdd('condition'), shapeIcon('diamond')),
    button('+ Area', onArea),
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

// The popup of a link dropped on empty canvas: the allowed node types with their shape icons, or the reason none is.
// It closes on a pick, on Escape (through hide) or on a press outside it.
const ICONS = { screen: 'rect', action: 'circle', condition: 'diamond' };

export function createDropMenu(host) {
  let menu = null;
  const outside = (event) => { if (menu && !menu.contains(event.target)) hide(); };
  function hide() {
    menu?.remove();
    menu = null;
    document.removeEventListener('pointerdown', outside, true);
  }
  return {
    hide,
    show(point, { items, reason }, pick) {
      hide();
      menu = document.createElement('ul');
      menu.className = 'flow-menu flow-drop';
      menu.setAttribute('role', 'menu');
      menu.style.left = `${point.x}px`;
      menu.style.top = `${point.y}px`;
      if (items.length === 0) {
        const li = document.createElement('li');
        li.className = 'flow-drop-reason';
        li.textContent = reason;
        menu.append(li);
      }
      for (const item of items) {
        const li = document.createElement('li');
        const b = button(`Add ${item.label.toLowerCase()}`, () => { hide(); pick(item.id); }, shapeIcon(ICONS[item.id]));
        b.setAttribute('role', 'menuitem');
        li.append(b);
        menu.append(li);
      }
      host.append(menu);
      document.addEventListener('pointerdown', outside, true);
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
