// The one short message the page shows (bottom of the window, fades after a few seconds), created by the root and
// passed to the modules that need it, so none imports a sibling. Its stylesheet, notice.css, is linked from index.html.
export function createNotice(doc = document) {
  let timer = null;
  let node = null;
  return function notify(message) {
    node?.remove();
    node = doc.createElement('div');
    node.className = 'notice';
    node.setAttribute('role', 'status');
    node.textContent = message;
    doc.body.append(node);
    clearTimeout(timer);
    timer = setTimeout(() => { node?.remove(); node = null; }, 5000);
  };
}
