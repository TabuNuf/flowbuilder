// The screen the page's modes share: page state, kept off the domain's Editor. Announces a change as `screen-selected {screenId}`.
export function createSelection({ editor, events }) {
  let screenId = null;

  function select(id) {
    const next = id ?? null;
    if (next === screenId) return;
    screenId = next;
    events.emit('screen-selected', { screenId });
  }

  // A screen that is deleted, or gone after undo or a new flow, is no longer selected.
  editor.onChanged(({ state }) => {
    if (screenId && !state.flow.nodes.some((n) => n.id === screenId && n.type === 'screen')) select(null);
  });

  return { get: () => screenId, select };
}
