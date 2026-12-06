// Changes to several elements at once, each as one Editor entry (a lone element uses its own named command).
export function moveMany(editor, screenId, moves, { nudge = false } = {}) {
  if (moves.length === 1) return editor.moveElement(screenId, moves[0].id, moves[0].x, moves[0].y);
  return nudge ? editor.nudgeElements(screenId, moves) : editor.moveElements(screenId, moves);
}

export function removeMany(editor, screenId, ids) {
  return ids.length === 1 ? editor.removeElement(screenId, ids[0]) : editor.removeElements(screenId, ids);
}
