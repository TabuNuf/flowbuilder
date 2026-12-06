// Top bar with a slot for the File menu, the mode switch and the History and Bin panels; mounts the selected mode.
// It also owns the undo and redo keys, which work in every mode.
import { createHistoryKeys } from './keys.js';

export { isMod, isTyping } from './keys.js';

export function createShell({ container, modes, panels = [], editor, events, selection }) {
  const labels = { flow: 'Flow', screens: 'Screens', play: 'Play' };
  let current = null;

  const bar = document.createElement('header');
  bar.className = 'topbar';
  bar.innerHTML = `
    <div class="file-slot"></div>
    <nav class="modes"></nav>
    <nav class="panel-buttons"></nav>`;
  const stage = document.createElement('main');
  stage.className = 'mode-container';
  const dock = document.createElement('aside');
  dock.className = 'panel-dock';
  dock.hidden = true;
  stage.append(dock);
  container.append(bar, stage);
  document.addEventListener('keydown', createHistoryKeys(editor));

  const buttons = {};
  for (const mode of modes) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = labels[mode.name] ?? mode.name;
    button.dataset.mode = mode.name;
    button.addEventListener('click', () => select(mode.name));
    bar.querySelector('.modes').append(button);
    buttons[mode.name] = button;
  }

  // One panel is open at a time, over the right edge of the mode; its button toggles it.
  let openPanel = null;
  const panelButtons = {};
  function togglePanel(panel) {
    const closing = openPanel === panel;
    openPanel?.unmount();
    openPanel = null;
    for (const button of Object.values(panelButtons)) button.setAttribute('aria-pressed', 'false');
    dock.hidden = true;
    if (closing) return;
    openPanel = panel;
    panel.mount(dock, editor);
    dock.hidden = false;
    panelButtons[panel.name].setAttribute('aria-pressed', 'true');
  }
  for (const panel of panels) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = panel.label;
    button.dataset.panel = panel.name;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => togglePanel(panel));
    bar.querySelector('.panel-buttons').append(button);
    panelButtons[panel.name] = button;
  }

  function select(name) {
    if (current?.name === name) return;
    current?.unmount();
    current = modes.find((mode) => mode.name === name);
    for (const [key, button] of Object.entries(buttons)) button.setAttribute('aria-pressed', String(key === name));
    current.mount(stage, editor);
    events.emit('mode-changed', { mode: name, screenId: selection.get() });
  }

  return { select, fileSlot: bar.querySelector('.file-slot') };
}
