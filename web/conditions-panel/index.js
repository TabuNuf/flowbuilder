// The conditions panel Flow and Play both show: every condition name with a true/false switch. A change runs through the
// Editor, so it is undoable and saved with the flow. A name no node uses stays greyed, with Remove, until removed.
// The root creates one and gives it to each mode that shows it (modes never import each other).
import { conditionRows } from './rows.js';

export { conditionRows } from './rows.js';

export function createConditionsPanel() {
  return {
    // Draws the panel into `container`; returns a function that removes it.
    mount(container, editor) {
      const root = document.createElement('section');
      root.className = 'conditions-panel';
      const heading = document.createElement('h3');
      heading.className = 'panel-heading';
      heading.textContent = 'Conditions';
      const list = document.createElement('ul');
      list.className = 'dock-list cond-list';
      root.append(heading, list);
      container.append(root);

      function draw() {
        const rows = conditionRows(editor.state().flow);
        if (rows.length === 0) {
          const empty = document.createElement('li');
          empty.className = 'panel-empty';
          empty.textContent = 'No condition is used yet';
          list.replaceChildren(empty);
          return;
        }
        list.replaceChildren(...rows.map((row) => {
          const item = document.createElement('li');
          if (row.greyed) item.classList.add('greyed');
          const label = document.createElement('label');
          const box = document.createElement('input');
          box.type = 'checkbox';
          box.setAttribute('role', 'switch');
          box.checked = row.value;
          box.disabled = row.greyed;
          box.addEventListener('change', () => editor.setCondition(row.name, box.checked));
          const text = document.createElement('span');
          text.textContent = `${row.name}: ${row.value ? 'true' : 'false'}`;
          label.append(box, text);
          item.append(label);
          if (row.greyed) {
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.textContent = 'Remove';
            remove.addEventListener('click', () => editor.removeCondition(row.name));
            item.append(remove);
          }
          return item;
        }));
      }
      const unsubscribe = editor.onChanged(draw);
      draw();
      return () => { unsubscribe(); root.remove(); };
    },
  };
}
