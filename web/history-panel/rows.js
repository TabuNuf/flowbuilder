// The history panel's list with no DOM: newest first, marking the state the flow is in and the undone changes above it.
export function historyRows(entries, index) {
  return entries
    .map((label, i) => ({ index: i, label, current: i === index, undone: i > index }))
    .reverse();
}
