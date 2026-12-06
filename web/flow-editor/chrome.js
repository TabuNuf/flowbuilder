// The small pieces of page furniture the flow canvas needs: toolbar, in-place name box, context menu.
import { svgEl } from './render.js';
import { tooltip } from './keys.js';
import { shapeIcon } from './icons.js';

export { shapeIcon };

function button(label, onClick, icon, title) {
  const b = document.createElement('button');
  b.type = 'button';
  if (title) b.title = title;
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

// Where a panel of `size` may sit inside `bounds`: the position pulled back so the whole panel stays in view.
export function clampPlace(pos, size, bounds) {
  return {
    x: Math.max(0, Math.min(pos.x, bounds.w - size.w)),
    y: Math.max(0, Math.min(pos.y, bounds.h - size.h)),
  };
}

// One icon-only toolbar button: the name and hotkey are its tooltip and accessible name.
function toolButton(kind, name, action, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'flow-tool';
  b.title = tooltip(name, action);
  b.setAttribute('aria-label', name);
  b.setAttribute('data-tool', action);
  b.addEventListener('click', onClick);
  b.append(shapeIcon(kind, 16));
  return b;
}

// The floating toolbar: a column of icon buttons under a grip that moves it, kept inside the canvas. `place` is where it was
// (the editor keeps it for the session); `onPlace(pos)` hears every move; `getBounds()` is the canvas size. `onSwitch(name)`
// hears Hide actions and Animate links; `bar.sync({hideActions, animate})` shows their state. Add it to the canvas, then call `bar.settle()`.
export function createToolbar({ onAdd, onArea, onFit, onSwitch = () => {}, place = { x: 12, y: 12 }, onPlace = () => {}, getBounds }) {
  const bar = document.createElement('div');
  bar.className = 'flow-toolbar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-orientation', 'vertical');
  const grip = document.createElement('span');
  grip.className = 'flow-toolbar-grip';
  grip.title = 'Move the toolbar';
  let at = place;
  const put = (pos) => {
    at = clampPlace(pos, { w: bar.offsetWidth, h: bar.offsetHeight }, getBounds());
    bar.style.left = `${at.x}px`;
    bar.style.top = `${at.y}px`;
    onPlace(at);
  };
  let held = null;
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    held = { x: e.clientX - at.x, y: e.clientY - at.y };
  });
  grip.addEventListener('pointermove', (e) => { if (held) put({ x: e.clientX - held.x, y: e.clientY - held.y }); });
  const drop = () => { held = null; };
  grip.addEventListener('pointerup', drop);
  grip.addEventListener('pointercancel', drop);
  bar.settle = () => put(at);
  const hide = toolButton('hide', 'Hide actions', 'hideActions', () => onSwitch('hideActions'));
  const animate = toolButton('animate', 'Animate links', 'animate', () => onSwitch('animate'));
  const rule = document.createElement('span');
  rule.className = 'flow-toolbar-rule';
  rule.setAttribute('role', 'separator');
  bar.sync = (state) => {
    hide.setAttribute('aria-pressed', String(!!state.hideActions));
    animate.setAttribute('aria-pressed', String(!!state.animate));
  };
  bar.sync({ hideActions: false, animate: true });
  bar.append(
    grip,
    toolButton('rect', 'Add screen', 'addScreen', () => onAdd('screen')),
    toolButton('circle', 'Add action', 'addAction', () => onAdd('action')),
    toolButton('diamond', 'Add condition', 'addCondition', () => onAdd('condition')),
    toolButton('note', 'Add note', 'addNote', () => onAdd('note')),
    toolButton('area', 'Draw an area', 'area', onArea),
    toolButton('fit', 'Fit view', 'fit', onFit),
    rule,
    hide,
    animate,
  );
  return bar;
}

// A text box over the canvas at a screen position. Enter commits (even empty), Escape cancels, leaving it commits unless empty.
// `multiline` (a note) makes it a textarea of `height` px: Enter adds a line, Cmd-Enter (`isMod`) commits.
export function createEditBox(host, isMod = () => false) {
  let input = null;
  function close() {
    const old = input;
    input = null;
    old?.remove();
  }
  return {
    close,
    open({ x, y, width, height = 0, multiline = false, initial, placeholder = '', label, commit }) {
      close();
      const box = document.createElement(multiline ? 'textarea' : 'input');
      input = box;
      if (multiline) box.className = 'flow-edit flow-edit-note';
      else { box.type = 'text'; box.className = 'flow-edit'; }
      box.value = initial;
      box.placeholder = placeholder;
      box.setAttribute('aria-label', label);
      const w = Math.max(140, width);
      box.style.width = `${w}px`;
      box.style.left = `${x - w / 2}px`;
      if (multiline) box.style.height = `${Math.max(60, height)}px`;
      box.style.top = `${multiline ? y - Math.max(60, height) / 2 : y - 14}px`;
      const finish = (accept) => {
        if (input !== box) return;
        const text = box.value;
        close();
        if (accept) commit(text);
      };
      box.addEventListener('keydown', (event) => {
        event.stopPropagation();
        if (event.key === 'Escape') finish(false);
        else if (event.key === 'Enter' && (!multiline || isMod(event))) finish(true);
      });
      box.addEventListener('blur', () => finish(box.value.trim() !== ''));
      host.append(box);
      box.focus();
      box.select();
    },
  };
}

// Adds a menu to the canvas at `point`, pulled back so all of it shows: measured at the corner first, where nothing squeezes it.
function placeMenu(host, menu, point) {
  menu.style.left = '0px';
  menu.style.top = '0px';
  host.append(menu);
  const at = clampPlace(point, { w: menu.offsetWidth, h: menu.offsetHeight }, { w: host.clientWidth, h: host.clientHeight });
  menu.style.left = `${at.x}px`;
  menu.style.top = `${at.y}px`;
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
      for (const item of items) {
        const li = document.createElement('li');
        const b = button(item.label, () => { hide(); pick(item.id); });
        b.setAttribute('role', 'menuitem');
        li.append(b);
        menu.append(li);
      }
      placeMenu(host, menu, point);
    },
  };
}

// The popup of a link dropped on empty canvas: the allowed node types with their shape icons, or the reason none is.
// It closes on a pick, on Escape (through hide) or on a press outside it.
const ICONS = { screen: 'rect', action: 'circle', condition: 'diamond', note: 'note' };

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
      if (reason) {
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
      placeMenu(host, menu, point);
      document.addEventListener('pointerdown', outside, true);
    },
  };
}

