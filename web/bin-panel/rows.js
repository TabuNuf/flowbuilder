// The bin panel's list with no DOM: each binned screen with the names of the actions that went with it, newest first.
export function binRows(flow) {
  return [...flow.bin].reverse().map((entry) => ({
    id: entry.id,
    name: entry.screen.name,
    actions: entry.actions.map((a) => a.name),
    hasLayout: entry.layout !== null && entry.layout !== undefined,
  }));
}

// What to tell the user after a restore; a dropped link is one whose other end is gone.
export function restoreNote(result) {
  if (!result?.ok) return result?.reason ?? 'Could not restore';
  return result.droppedLinks > 0 ? `Restored; ${result.droppedLinks} link${result.droppedLinks === 1 ? '' : 's'} to missing nodes dropped` : 'Restored';
}
