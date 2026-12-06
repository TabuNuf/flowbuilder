// The one place that knows the platform's shortcut modifier: Cmd on macOS, Ctrl elsewhere.
export function isMod(event, platform = globalThis.navigator?.platform ?? '') {
  return /^Mac/i.test(platform) ? event.metaKey : event.ctrlKey;
}

// Mod, Ctrl or Alt held: the key is a shortcut of the shell or the editor, not a plain key.
export const hasModifier = (event) => event.metaKey === true || event.ctrlKey === true || event.altKey === true;

// Alt held: a drag places freely, off the grid.
export const isFree = (event) => event.altKey === true;

// A wheel event that zooms: Cmd (Ctrl elsewhere) held, or a trackpad pinch, which browsers send as a wheel with ctrlKey set.
export function isZoomWheel(event, platform) {
  return isMod(event, platform) || event.ctrlKey === true;
}

// 'undo' for Mod-Z, 'redo' for Shift-Mod-Z, otherwise null.
export function historyShortcut(event, platform) {
  if (!isMod(event, platform) || event.altKey || String(event.key).toLowerCase() !== 'z') return null;
  return event.shiftKey ? 'redo' : 'undo';
}

// True while a text field has focus (a checkbox or button does not count) or a dialog is open: shortcuts then belong to the field or the dialog.
const NO_TEXT_INPUT = /^(checkbox|radio|button|submit|reset|range|color|file|image)$/i;
export function isTyping(event, doc = globalThis.document) {
  const target = event.target;
  const tag = String(target?.tagName ?? '');
  const textInput = /^input$/i.test(tag) && !NO_TEXT_INPUT.test(String(target.type ?? 'text'));
  return textInput || /^(textarea|select)$/i.test(tag) || target?.isContentEditable === true || Boolean(doc?.querySelector?.('dialog[open]'));
}

// The key handler that undoes and redoes on the editor; returns true when it handled the key.
export function createHistoryKeys(editor, { platform, doc } = {}) {
  return (event) => {
    const action = historyShortcut(event, platform);
    if (!action || isTyping(event, doc)) return false;
    event.preventDefault();
    if (action === 'undo') editor.undo();
    else editor.redo();
    return true;
  };
}
