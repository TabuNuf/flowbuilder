// Flow mode placeholder: shows its name until the mode is built.
export function createFlowMode() {
  let element = null;
  return {
    name: 'flow',
    mount(container, editor) {
      element = document.createElement('div');
      element.className = 'mode-flow';
      element.textContent = 'Flow';
      element.dataset.screenId = editor.selectedScreenId ?? '';
      container.append(element);
    },
    unmount() {
      element?.remove();
      element = null;
    },
  };
}
