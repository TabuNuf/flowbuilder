// The element menu's two default commands: store the element's layout as its type's default, or clear that default.
export const isDefaultCommand = (name) => name === 'useDefault' || name === 'resetDefault';

export function defaultCommand(editor, element, name) {
  return name === 'useDefault' ? editor.setTypeDefault(element.type, element.style ?? {}) : editor.clearTypeDefault(element.type);
}
