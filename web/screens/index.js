// Screens mode placeholder: shows its name until the mode is built.
export function createScreensMode() {
  let element = null;
  return {
    name: 'screens',
    mount(container, editor) {
      element = document.createElement('div');
      element.className = 'mode-screens';
      element.textContent = 'Screens';
      element.dataset.screenId = editor.selectedScreenId ?? '';
      container.append(element);
    },
    unmount() {
      element?.remove();
      element = null;
    },
  };
}
