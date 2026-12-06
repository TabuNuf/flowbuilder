// Wraps a node label to a width: whole words per line, long words broken, and an ellipsis when the lines run out.
// `measure(text)` gives the text's width in px; textMeasure() measures in the flow's font, so wrapping matches the drawing.
export const LABEL_FONT = '17px system-ui, sans-serif'; // the same stack as --flow-font in styles.css
export const LINE_HEIGHT = 20;

let context = null;

// Measures with a canvas in the browser; elsewhere (tests) a fixed 8 px per character.
export function textMeasure(font = LABEL_FONT) {
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    if (typeof canvas.getContext === 'function') context ??= canvas.getContext('2d');
    if (context) {
      context.font = font;
      return (text) => context.measureText(text).width;
    }
  }
  return (text) => text.length * 8;
}

// The longest start of `text` that fits `width`, at least one character.
function head(text, width, measure) {
  let n = text.length;
  while (n > 1 && measure(text.slice(0, n)) > width) n--;
  return text.slice(0, n);
}

function ellipsize(text, width, measure) {
  let s = text;
  while (s.length > 1 && measure(`${s}…`) > width) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

export function wrapLabel(text, width, maxLines, measure) {
  const lines = [];
  let line = '';
  for (let word of String(text).split(/\s+/).filter(Boolean)) {
    while (measure(word) > width) {
      if (line) { lines.push(line); line = ''; }
      const part = head(word, width, measure);
      lines.push(part);
      word = word.slice(part.length);
      if (!word) break;
    }
    if (!word) continue;
    const next = line ? `${line} ${word}` : word;
    if (measure(next) <= width) line = next;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  const cap = Math.max(1, maxLines);
  if (lines.length <= cap) return lines.length ? lines : [''];
  const kept = lines.slice(0, cap);
  kept[cap - 1] = ellipsize(`${kept[cap - 1]} ${lines[cap]}`.trim(), width, measure);
  return kept;
}

// The room for a label inside a node of half sizes hw x hh: the width, and how many lines fit.
export function labelBox(type, hw, hh) {
  if (type === 'action') return { width: hw * 1.4 - 4, lines: Math.max(1, Math.floor((hh * 1.4) / LINE_HEIGHT)) };
  if (type === 'condition') return { width: hw * 1.2, lines: Math.max(1, Math.floor((hh * 1.1) / LINE_HEIGHT)) };
  return { width: hw * 2 - 16, lines: Math.max(1, Math.floor((hh * 2 - 8) / LINE_HEIGHT)) };
}
