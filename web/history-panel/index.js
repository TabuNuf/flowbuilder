// The history panel: every change by name, newest first; a click returns the flow to that point.
import { historyRows } from './rows.js';

export { historyRows } from './rows.js';

export function createHistoryPanel() {
  let teardown = null;
  return {
    name: 'history',
    label: 'History',
    mount(container, editor) {
      const root = document.createElement('section');
      root.className = 'dock-panel history-panel';
      const heading = document.createElement('h3');
      heading.className = 'panel-heading';
      heading.textContent = 'History';
      const list = document.createElement('ol');
      list.className = 'dock-list';
      root.append(heading, list);
      container.append(root);

      function draw() {
        list.replaceChildren(...historyRows(editor.entries(), editor.index).map((row) => {
          const item = document.createElement('li');
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = row.label;
          if (row.current) b.setAttribute('aria-current', 'true');
          if (row.undone) b.classList.add('undone');
          b.addEventListener('click', () => editor.jumpTo(row.index));
          item.append(b);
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
