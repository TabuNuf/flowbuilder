// The one place that knows the platform's shortcut modifier: Cmd on macOS, Ctrl elsewhere.
export function isMod(event, platform = globalThis.navigator?.platform ?? '') {
  return /^Mac/i.test(platform) ? event.metaKey : event.ctrlKey;
}
