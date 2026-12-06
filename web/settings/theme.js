// data-theme on <html>: "light" or "dark" forces it; removed for System so the stylesheet follows the OS.
export function applyTheme(appearance, root = document.documentElement) {
  if (appearance === 'light' || appearance === 'dark') root.setAttribute('data-theme', appearance);
  else root.removeAttribute('data-theme');
}
