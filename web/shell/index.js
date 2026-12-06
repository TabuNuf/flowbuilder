// Top bar with the mode switch and a File menu placeholder; mounts the selected mode.
export function createShell({ container, modes, editor, events }) {
  const labels = { flow: 'Flow', screens: 'Screens', play: 'Play' };
  let current = null;

  const bar = document.createElement('header');
  bar.className = 'topbar';
  bar.innerHTML = `
    <div class="file-menu" data-open="false">
      <button type="button" class="file-button" aria-haspopup="true">File</button>
      <ul role="menu">
        <li role="menuitem" aria-disabled="true">New</li>
        <li role="menuitem" aria-disabled="true">Open</li>
        <li role="menuitem" aria-disabled="true">Save</li>
        <li role="menuitem" aria-disabled="true">Export</li>
      </ul>
    </div>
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

  const menu = bar.querySelector('.file-menu');
  bar.querySelector('.file-button').addEventListener('click', () => {
    menu.dataset.open = menu.dataset.open === 'true' ? 'false' : 'true';
  });

  function select(name) {
    if (current?.name === name) return;
    current?.unmount();
    current = modes.find((mode) => mode.name === name);
    for (const [key, button] of Object.entries(buttons)) button.setAttribute('aria-pressed', String(key === name));
    current.mount(stage, editor);
    events.emit('mode-changed', { mode: name, screenId: editor.selectedScreenId });
  }

  return { select };
}
