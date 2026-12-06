// The File menu: new, open, save, export, the flow's name with an unsaved dot, and Cmd-S.
import { createFileController } from './controller.js';
import { createFlowsApi } from './api.js';
import { createDialogs, createToast } from './dialog.js';
import { downloadText } from './download.js';

const ITEMS = [
  ['New', 'newFlow'],
  ['Open', 'open'],
  ['Save', 'save'],
  ['Export', 'exportFlow'],
];

// `isMod` is the shell's shortcut helper; `extraItems` ({label, run}) are menu items the root adds after Export.
export function createFiles({ editor, isMod, extraItems = [] }) {
  const dialogs = createDialogs();
  const controller = createFileController({
    editor,
    api: createFlowsApi(),
    ui: { ...dialogs, notify: createToast() },
    download: downloadText,
  });
  let root = null;
  let stopState = null;

  function onKey(event) {
    if (isMod(event) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 's') {
      event.preventDefault();
      controller.save();
    }
  }

  return {
    controller,
    mount(container) {
      root = document.createElement('div');
      root.className = 'file-menu';
      root.dataset.open = 'false';
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'file-button';
      toggle.textContent = 'File';
      toggle.setAttribute('aria-haspopup', 'true');
      const list = document.createElement('ul');
      list.setAttribute('role', 'menu');
      for (const [label, action] of ITEMS) {
        const item = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'menuitem');
        b.textContent = label;
        b.addEventListener('click', () => { root.dataset.open = 'false'; controller[action](); });
        item.append(b);
        list.append(item);
      }
      for (const { label: text, run } of extraItems) {
        const item = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'menuitem');
        b.textContent = text;
        b.addEventListener('click', () => { root.dataset.open = 'false'; run(); });
        item.append(b);
        list.append(item);
      }
      const label = document.createElement('span');
      label.className = 'doc-name';
      label.tabIndex = 0;
      label.setAttribute('role', 'button');
      label.addEventListener('click', () => startRename(label));
      label.addEventListener('keydown', (e) => { if (e.key === 'Enter') startRename(label); });
      root.append(toggle, list);
      container.append(root, label);

      toggle.addEventListener('click', () => { root.dataset.open = root.dataset.open === 'true' ? 'false' : 'true'; });
      document.addEventListener('click', onOutside);
      document.addEventListener('keydown', onKey);

      const show = ({ name, dirty }) => {
        label.textContent = (name ?? 'Untitled flow') + (dirty ? ' •' : '');
        label.title = dirty ? 'Unsaved changes' : '';
        document.title = `${dirty ? '• ' : ''}${name ?? 'Untitled flow'} - Flow Builder`;
      };
      stopState = controller.onState(show);
      show(controller.state());
    },
    unmount() {
      document.removeEventListener('click', onOutside);
      document.removeEventListener('keydown', onKey);
      stopState?.();
      root?.nextSibling?.remove();
      document.querySelector('.doc-name-input')?.remove();
      document.querySelector('.doc-name-error')?.remove();
      root?.remove();
      root = null;
    },
  };

  // Swaps the name for a text box: Enter commits, Escape cancels, a refused name stays in the box with its reason.
  function startRename(label) {
    if (label.hidden) return;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'doc-name-input';
    input.value = controller.state().name ?? '';
    input.setAttribute('aria-label', 'Flow name');
    const error = document.createElement('span');
    error.className = 'doc-name-error';
    let finished = false;
    const finish = () => {
      finished = true;
      input.remove();
      error.remove();
      label.hidden = false;
    };
    input.addEventListener('keydown', async (e) => {
      if (e.key === 'Escape') { e.preventDefault(); finish(); return; }
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const result = await controller.rename(input.value);
      if (finished) return;
      if (result.ok) finish();
      else error.textContent = result.reason;
    });
    input.addEventListener('blur', () => { if (!finished && !error.textContent) finish(); });
    label.hidden = true;
    label.after(input, error);
    input.focus();
    input.select();
  }

  function onOutside(event) {
    if (root && !root.contains(event.target)) root.dataset.open = 'false';
  }
}
