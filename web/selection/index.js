// The screen the page's modes share: page state, kept off the domain's Editor. No module listens for a change, so none is announced.
export function createSelection({ editor }) {
  let screenId = null;

  function select(id) {
    const next = id ?? null;
    if (next === screenId) return;
    screenId = next;
  }

  // A screen that is deleted, or gone after undo or a new flow, is no longer selected.
  editor.onChanged(({ state }) => {
    if (screenId && !state.flow.nodes.some((n) => n.id === screenId && n.type === 'screen')) select(null);
  });

  return { get: () => screenId, select };
}
