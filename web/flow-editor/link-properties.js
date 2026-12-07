// The settings of the selected link: label, direction, Flip, line, weight and Animate. The model is pure; the DOM below is thin.
import { linkText } from '/domain/flow/index.js';

export const DIRECTIONS = [['one', 'One way'], ['both', 'Both ways']];
export const LINES = [['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']];
export const WEIGHTS = [['normal', 'Normal'], ['bold', 'Bold']];

// null unless a link is selected; otherwise its id and its settings with the defaults filled in.
export function linkProperties(flow, selection) {
  if (selection?.kind !== 'link') return null;
  const link = flow.links.find((l) => l.id === selection.id);
  if (!link) return null;
  return { id: link.id, label: link.label ?? '', placeholder: linkText({ exit: link.exit }), direction: link.both ? 'both' : 'one', line: link.line ?? 'solid', weight: link.weight ?? 'normal', animate: link.animate !== false };
}

// The style patch one control sends.
export function stylePatch(control, value) {
  return control === 'direction' ? { both: value === 'both' } : { [control]: value };
}

function select(label, control, options, onPick) {
  const field = document.createElement('label');
  field.className = 'panel-field';
  const caption = document.createElement('span');
  caption.className = 'panel-field-label';
  caption.textContent = label;
  const box = document.createElement('select');
  box.setAttribute('aria-label', label);
  for (const [value, text] of options) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = text;
    box.append(option);
  }
  box.addEventListener('change', () => onPick(control, box.value));
  field.append(caption, box);
  return { field, box };
}

export function createLinkProperties(host, { onStyle, onFlip }) {
  const root = document.createElement('section');
  root.className = 'flow-properties link-properties';
  root.hidden = true;
  const heading = document.createElement('h3');
  heading.className = 'panel-heading';
  heading.textContent = 'Link';
  const label = document.createElement('label');
  label.className = 'panel-field';
  const caption = document.createElement('span');
  caption.className = 'panel-field-label';
  caption.textContent = 'Label';
  const text = document.createElement('input');
  text.type = 'text';
  text.setAttribute('aria-label', 'Label');
  label.append(caption, text);
  // A change (Enter or leaving the field with new text) is one setLinkStyle; Escape puts the old label back.
  text.addEventListener('change', () => onStyle(current.id, { label: text.value.trim() }));
  text.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') text.blur();
    else if (event.key === 'Escape') { text.value = current?.label ?? ''; text.blur(); }
  });
  const direction = select('Direction', 'direction', DIRECTIONS, (c, v) => onStyle(current.id, stylePatch(c, v)));
  const flip = document.createElement('button');
  flip.type = 'button';
  flip.className = 'link-flip';
  flip.textContent = 'Flip';
  flip.addEventListener('click', () => onFlip(current.id));
  const line = select('Line', 'line', LINES, (c, v) => onStyle(current.id, stylePatch(c, v)));
  const weight = select('Weight', 'weight', WEIGHTS, (c, v) => onStyle(current.id, stylePatch(c, v)));
  const animateField = document.createElement('label');
  animateField.className = 'panel-field link-animate';
  const animate = document.createElement('input');
  animate.type = 'checkbox';
  animate.setAttribute('aria-label', 'Animate');
  animate.addEventListener('change', () => onStyle(current.id, stylePatch('animate', animate.checked)));
  const animateText = document.createElement('span');
  animateText.textContent = 'Animate';
  animateField.append(animate, animateText);
  root.append(heading, label, direction.field, flip, line.field, weight.field, animateField);
  host.append(root);
  let current = null;
  return {
    update(model) {
      current = model;
      root.hidden = model === null;
      if (!model) return;
      text.value = model.label;
      text.placeholder = model.placeholder;
      direction.box.value = model.direction;
      line.box.value = model.line;
      weight.box.value = model.weight;
      animate.checked = model.animate;
    },
  };
}
