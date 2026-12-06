// Flow file names as the person types them ("Main menu") and as the folder holds them ("Main menu.json").
import { checkFlowFileName } from '/domain/flow/index.js';

const EXTENSION = '.json';

export function displayName(file) {
  return file.toLowerCase().endsWith(EXTENSION) ? file.slice(0, -EXTENSION.length) : file;
}

// Returns {ok: true, name, file} or {ok: false, reason}; the reason comes from the domain's own name check.
export function toFileName(input) {
  let name = String(input ?? '').trim();
  if (name.toLowerCase().endsWith(EXTENSION)) name = name.slice(0, -EXTENSION.length).trim();
  if (!name) return { ok: false, reason: 'A flow needs a name' };
  const checked = checkFlowFileName(name + EXTENSION);
  return checked.ok ? { ok: true, name, file: checked.name } : checked;
}

// Windows and macOS compare file names without case, so the check does too.
export function isTaken(list, file) {
  const lower = file.toLowerCase();
  return list.some((entry) => entry.name.toLowerCase() === lower);
}

export function exportFileName(name) {
  return (name || 'Untitled flow') + EXTENSION;
}
