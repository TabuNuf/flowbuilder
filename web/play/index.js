// Play mode placeholder: shows its name until the mode is built.
export function createPlayMode() {
  let element = null;
  return {
    name: 'play',
    mount(container, editor) {
      element = document.createElement('div');
      element.className = 'mode-play';
      element.textContent = 'Play';
      element.dataset.screenId = editor.selectedScreenId ?? '';
      container.append(element);
    },
    unmount() {
      element?.remove();
      element = null;
    },
  };
}
