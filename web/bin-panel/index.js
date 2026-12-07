// The bin panel: deleted screens with the actions they took along; Restore puts one back with its layout.
import { binRows, restoreNote } from './rows.js';

export { binRows, restoreNote } from './rows.js';

export function createBinPanel() {
  let teardown = null;
  return {
    name: 'bin',
    label: 'Bin',
    mount(container, editor) {
      const root = document.createElement('section');
      root.className = 'dock-panel bin-panel';
      const heading = document.createElement('h3');
      heading.className = 'panel-heading';
      heading.textContent = 'Bin';
      const list = document.createElement('ul');
      list.className = 'dock-list';
      const note = document.createElement('p');
      note.className = 'panel-note';
      note.setAttribute('role', 'status');
      root.append(heading, list, note);
      container.append(root);

      function draw() {
        const rows = binRows(editor.state().flow);
        if (rows.length === 0) {
          const empty = document.createElement('li');
          empty.className = 'panel-empty';
          empty.textContent = 'The bin is empty';
          list.replaceChildren(empty);
          return;
        }
        list.replaceChildren(...rows.map((row) => {
          const item = document.createElement('li');
          const name = document.createElement('span');
          name.textContent = row.actions.length ? `${row.name} (${row.actions.join(', ')})` : row.name;
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = 'Restore';
          b.addEventListener('click', () => { note.textContent = restoreNote(editor.restoreFromBin(row.id)); });
          item.append(name, b);
          return item;
        }));
      }
      const unsubscribe = editor.onChanged(draw);
      draw();
      teardown = () => { unsubscribe(); root.remove(); };
    },
    unmount() {
      teardown?.();
      teardown = null;
    },
  };
}
