// Small modal dialogs on the native <dialog> element: window.prompt does not exist in Electron.
function show(build) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'dialog';
    let result = null;
    const finish = (value) => { result = value; dialog.close(); };
    build(dialog, finish);
    dialog.addEventListener('close', () => { dialog.remove(); resolve(result); });
    document.body.append(dialog);
    dialog.showModal();
  });
}

function button(label, onClick, type = 'button') {
  const b = document.createElement('button');
  b.type = type;
  b.textContent = label;
  if (onClick) b.addEventListener('click', onClick);
  return b;
}

function heading(text) {
  const h = document.createElement('h2');
  h.textContent = text;
  return h;
}

export function createDialogs() {
  return {
    // Resolves to the typed text, or null when cancelled. `error` is shown under the field.
    askName({ title, initial = '', error = '' }) {
      return show((dialog, finish) => {
        const form = document.createElement('form');
        const input = document.createElement('input');
        input.type = 'text';
        input.value = initial;
        input.setAttribute('aria-label', 'Flow name');
        const problem = document.createElement('p');
        problem.className = 'dialog-error';
        problem.setAttribute('role', 'alert');
        problem.textContent = error;
        const row = document.createElement('div');
        row.className = 'dialog-buttons';
        row.append(button('Cancel', () => finish(null)), button('OK', null, 'submit'));
        form.append(heading(title), input, problem, row);
        form.addEventListener('submit', (event) => { event.preventDefault(); finish(input.value); });
        dialog.append(form);
        queueMicrotask(() => { input.focus(); input.select(); });
      });
    },

    // Resolves to 'save', 'discard' or 'cancel'.
    async askDiscard(name) {
      const choice = await show((dialog, finish) => {
        const text = document.createElement('p');
        text.textContent = `${name} has unsaved changes.`;
        const row = document.createElement('div');
        row.className = 'dialog-buttons';
        row.append(button('Cancel', () => finish('cancel')), button('Discard', () => finish('discard')), button('Save', () => finish('save')));
        dialog.append(heading('Unsaved changes'), text, row);
      });
      return choice ?? 'cancel';
    },

    // Resolves to the chosen file name, or null.
    pickFlow(list) {
      return show((dialog, finish) => {
        const ul = document.createElement('ul');
        ul.className = 'dialog-list';
        for (const entry of list) {
          const li = document.createElement('li');
          const pick = button(entry.name.replace(/\.json$/i, ''), () => finish(entry.name));
          const when = document.createElement('span');
          when.textContent = new Date(entry.modified).toLocaleString();
          li.append(pick, when);
          ul.append(li);
        }
        const row = document.createElement('div');
        row.className = 'dialog-buttons';
        row.append(button('Cancel', () => finish(null)));
        dialog.append(heading('Open flow'), ul, row);
      });
    },
  };
}

// A short message that fades itself; role=status so it is announced.
export function createToast() {
  let timer = null;
  let node = null;
  return function notify(message) {
    node?.remove();
    node = document.createElement('div');
    node.className = 'toast';
    node.setAttribute('role', 'status');
    node.textContent = message;
    document.body.append(node);
    clearTimeout(timer);
    timer = setTimeout(() => { node?.remove(); node = null; }, 5000);
  };
}
