// The File menu's behaviour with no DOM: new, open, save and export over the flows API and the Editor.
// `ui` asks the person things (askName, askDiscard, pickFlow) and tells them things (notify); `download` hands a file to the browser.
import { displayName, exportFileName, isTaken, toFileName } from './names.js';

export function createFileController({ editor, api, ui, download }) {
  let name = null;
  let onDisk = false; // whether a file by `name` exists in the folder
  const snapshot = () => JSON.stringify(editor.toJSON());
  let saved = snapshot();
  let busy = false;
  const listeners = new Set();

  const state = () => ({ name, dirty: snapshot() !== saved });
  const emit = () => { const s = state(); for (const fn of [...listeners]) fn(s); };
  editor.onChanged(emit);

  // Only one menu action runs at a time, so a second Cmd-S cannot open a second dialog.
  const exclusive = (fn) => async (...args) => {
    if (busy) return false;
    busy = true;
    try { return await fn(...args); } finally { busy = false; }
  };

  // Asks until the name is allowed and free; null when the person cancels.
  async function chooseName(title) {
    let initial = '';
    let error = '';
    for (;;) {
      const input = await ui.askName({ title, initial, error });
      if (input === null) return null;
      const checked = toFileName(input);
      initial = input;
      if (!checked.ok) { error = checked.reason; continue; }
      let list;
      try { list = await api.list(); } catch (err) { ui.notify(`Could not read the flows folder: ${err.message}`); return null; }
      if (isTaken(list, checked.file)) { error = `A flow named "${checked.name}" already exists`; continue; }
      return checked;
    }
  }

  async function write(target) {
    const text = snapshot();
    try {
      await api.write(toFileName(target).file, JSON.parse(text));
    } catch (err) {
      ui.notify(`Could not save: ${err.message}`);
      return false;
    }
    name = target;
    onDisk = true;
    saved = text;
    emit();
    return true;
  }

  async function saveNow() {
    if (name) return write(name);
    const chosen = await chooseName('Save flow as');
    return chosen ? write(chosen.name) : false;
  }

  // True when it is fine to replace the open flow: nothing unsaved, or the person saved or chose to discard.
  async function mayReplace() {
    if (!state().dirty) return true;
    const choice = await ui.askDiscard(name ?? 'Untitled flow');
    if (choice === 'discard') return true;
    return choice === 'save' ? saveNow() : false;
  }

  return {
    state,
    onState(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    save: exclusive(saveNow),
    // Renames the open flow: the file at once when it is saved, otherwise the name its first save will use.
    // Returns {ok: true} or {ok: false, reason}.
    rename: exclusive(async (input) => {
      const checked = toFileName(input);
      if (!checked.ok) return checked;
      if (checked.name === name) return { ok: true };
      try {
        if (onDisk) {
          await api.rename(toFileName(name).file, checked.file);
        } else if (isTaken(await api.list(), checked.file)) {
          return { ok: false, reason: `A flow named "${checked.name}" already exists` };
        }
      } catch (err) {
        return { ok: false, reason: err.message };
      }
      name = checked.name;
      emit();
      return { ok: true };
    }),
    newFlow: exclusive(async () => {
      if (!(await mayReplace())) return false;
      const chosen = await chooseName('New flow');
      if (!chosen) return false;
      editor.reset();
      name = chosen.name;
      onDisk = false;
      saved = snapshot();
      emit();
      return true;
    }),
    open: exclusive(async () => {
      if (!(await mayReplace())) return false;
      let list;
      try { list = await api.list(); } catch (err) { ui.notify(`Could not read the flows folder: ${err.message}`); return false; }
      if (list.length === 0) { ui.notify('No saved flows yet'); return false; }
      const file = await ui.pickFlow(list);
      if (!file) return false;
      try {
        editor.load(await api.read(file));
      } catch (err) {
        ui.notify(`Could not open ${displayName(file)}: ${err.message}`);
        return false;
      }
      name = displayName(file);
      onDisk = true;
      saved = snapshot();
      emit();
      return true;
    }),
    exportFlow() {
      download({ filename: exportFileName(name), text: JSON.stringify(editor.toJSON(), null, 2) });
    },
  };
}
