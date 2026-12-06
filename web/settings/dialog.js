// The Settings dialog on the native <dialog> element: Appearance as three radio buttons, applied on change.
const CHOICES = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']];

export function askAppearance({ current, choose }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'dialog';
  const form = document.createElement('form');
  form.method = 'dialog';
  const title = document.createElement('h2');
  title.textContent = 'Settings';
  const group = document.createElement('fieldset');
  group.className = 'settings-group';
  const legend = document.createElement('legend');
  legend.textContent = 'Appearance';
  group.append(legend);
  for (const [value, text] of CHOICES) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'appearance';
    input.value = value;
    input.checked = current() === value;
    input.addEventListener('change', () => choose(value));
    label.append(input, ` ${text}`);
    group.append(label);
  }
  const row = document.createElement('div');
  row.className = 'dialog-buttons';
  const close = document.createElement('button');
  close.type = 'submit';
  close.textContent = 'Close';
  row.append(close);
  form.append(title, group, row);
  dialog.append(form);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}
