// The one place that knows the platform's shortcut modifier: Cmd on macOS, Ctrl elsewhere.
export function isMod(event, platform = globalThis.navigator?.platform ?? '') {
  return /^Mac/i.test(platform) ? event.metaKey : event.ctrlKey;
}

// 'undo' for Mod-Z, 'redo' for Shift-Mod-Z, otherwise null.
export function historyShortcut(event, platform) {
  if (!isMod(event, platform) || event.altKey || String(event.key).toLowerCase() !== 'z') return null;
  return event.shiftKey ? 'redo' : 'undo';
}

// True while a text field has focus or a dialog is open: shortcuts then belong to the field or the dialog.
export function isTyping(event, doc = globalThis.document) {
  const target = event.target;
  const tag = String(target?.tagName ?? '');
  return /^(input|textarea|select)$/i.test(tag) || target?.isContentEditable === true || Boolean(doc?.querySelector?.('dialog[open]'));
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
