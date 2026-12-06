// Play's pointer and key decisions with no DOM. A click is a press and release on one element with no move past 4 px
// (a slider drag counts on release); typing is ignored while a real field or dialog has the keys or a shortcut is held.
const SLOP = 4;

export class PressTracker {
  #press = null;

  // `id` is the element pressed (null for none); `slider` exempts a drag from the move limit.
  down(id, point, slider = false) { this.#press = id ? { id, point, slider } : null; }

  // True when the release ends a click on the element that was pressed.
  up(id, point) {
    const p = this.#press;
    this.#press = null;
    if (!p || p.id !== id) return false;
    return p.slider || Math.hypot(point.x - p.point.x, point.y - p.point.y) <= SLOP;
  }
}

// Gives the key to the session's focused text field unless `isTyping` or `isModified` says it is not Play's.
export function playTyping(event, session, { isTyping, isModified }) {
  if (isTyping(event) || isModified(event)) return false;
  return session.type(event.key);
}
