// Pure check of a flow file name from a request: the first of the two path checks.
// The flows folder is flat, so a name is one file name with no folders in it.
const RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;
const MAX_LENGTH = 120;

// Returns {ok: true, name} or {ok: false, reason}.
export function checkFlowFileName(name) {
  const no = (reason) => ({ ok: false, reason });
  if (typeof name !== 'string' || name === '') return no('A file name is needed');
  if (name.length > MAX_LENGTH) return no(`A file name is at most ${MAX_LENGTH} characters`);
  if (/[\u0000-\u001f]/.test(name)) return no('A file name has no control characters');
  if (name.includes('\\')) return no('A file name has no backslash');
  if (name.startsWith('/') || /^[a-zA-Z]:/.test(name)) return no('A file name is relative to the flows folder');
  const segments = name.split('/');
  if (segments.some((s) => s === '..')) return no('A file name has no .. segment');
  if (segments.length > 1) return no('A file name has no folders');
  if (/[<>:"|?*]/.test(name)) return no('A file name has none of < > : " | ? *');
  if (name.startsWith('.')) return no('A file name is not hidden');
  if (!name.endsWith('.json')) return no('A flow file ends in .json');
  const stem = name.slice(0, -'.json'.length);
  if (stem === '') return no('A file name needs a name before .json');
  if (/[ .]$/.test(stem)) return no('A file name does not end in a space or a dot');
  if (RESERVED.test(stem.split('.')[0].trimEnd())) return no('That name is reserved on Windows');
  return { ok: true, name };
}
