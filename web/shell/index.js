// Top bar with a slot for the File menu and the mode switch; mounts the selected mode.
export { isMod } from './keys.js';

export function createShell({ container, modes, editor, events, selection }) {
  const labels = { flow: 'Flow', screens: 'Screens', play: 'Play' };
  let current = null;

  const bar = document.createElement('header');
  bar.className = 'topbar';
  bar.innerHTML = `
    <div class="file-slot"></div>
    <nav class="modes"></nav>`;
  const stage = document.createElement('main');
  stage.className = 'mode-container';
  container.append(bar, stage);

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
