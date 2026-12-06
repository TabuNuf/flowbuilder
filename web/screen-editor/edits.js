// Changes to several elements at once, each as one Editor entry (a lone element uses its own named command).
export function moveMany(editor, screenId, moves, label) {
  if (moves.length === 1) return editor.moveElement(screenId, moves[0].id, moves[0].x, moves[0].y);
  return editor.run(label, ({ screens }) => {
    for (const m of moves) {
      const res = screens.moveElement(screenId, m.id, m.x, m.y);
      if (!res.ok) return res;
    }
    return { ok: true };
  });
}

export function removeMany(editor, screenId, ids, label) {
  if (ids.length === 1) return editor.removeElement(screenId, ids[0]);
  return editor.run(label, ({ screens }) => {
    for (const id of ids) {
      const res = screens.removeElement(screenId, id);
      if (!res.ok) return res;
    }
    return { ok: true };
  });
}
