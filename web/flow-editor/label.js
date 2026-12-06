// Wraps a node label to a width: whole words per line, a too-wide word shrinks the font before it breaks, and an
// ellipsis when the lines run out. `measure(text, size)` gives the text's width in px at a font size in px;
// textMeasure() measures in the flow's font, so wrapping matches the drawing.
export const LABEL_SIZE = 17;
export const MIN_LABEL_SIZE = 12;
const FONT_STACK = 'system-ui, sans-serif'; // the same stack as --flow-font in styles.css
export const LINE_HEIGHT = 20;
export const NOTE_SIZE = 15; // a note's text is a little smaller than a name
export const NOTE_PAD = 8; // from the note's top-left corner to its text

let context = null;

// Measures with a canvas in the browser; elsewhere (tests) a fixed 8 px per character.
export function textMeasure() {
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    if (typeof canvas.getContext === 'function') context ??= canvas.getContext('2d');
    if (context) {
      return (text, size = LABEL_SIZE) => {
        context.font = `${size}px ${FONT_STACK}`;
        return context.measureText(text).width;
      };
    }
  }
  return (text) => text.length * 8;
}

// The longest start of `text` that fits `width`, at least one character.
function head(text, width, measure, size) {
  let n = text.length;
  while (n > 1 && measure(text.slice(0, n), size) > width) n--;
  return text.slice(0, n);
}

function ellipsize(text, width, measure, size) {
  let s = text;
  while (s.length > 1 && measure(`${s}…`, size) > width) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

function layout(text, width, maxLines, measure, size, breakWords) {
  const lines = [];
  let line = '';
  for (let word of String(text).split(/\s+/).filter(Boolean)) {
    while (breakWords && measure(word, size) > width) {
      if (line) { lines.push(line); line = ''; }
      const part = head(word, width, measure, size);
      lines.push(part);
      word = word.slice(part.length);
      if (!word) break;
    }
    if (!word) continue;
    const next = line ? `${line} ${word}` : word;
    if (measure(next, size) <= width) line = next;
    else { if (line) lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  const cap = Math.max(1, maxLines);
  if (lines.length <= cap) return lines.length ? lines : [''];
  const kept = lines.slice(0, cap);
  kept[cap - 1] = ellipsize(`${kept[cap - 1]} ${lines[cap]}`.trim(), width, measure, size);
  return kept;
}

// Returns {lines, size}: the first font size from 17 down to 12 where every word fits the width; only at 12 does a word break.
export function wrapLabel(text, width, maxLines, measure, startSize = LABEL_SIZE) {
  const words = String(text).split(/\s+/).filter(Boolean);
  for (let size = startSize; size > MIN_LABEL_SIZE; size--) {
    if (words.every((w) => measure(w, size) <= width)) return { lines: layout(text, width, maxLines, measure, size, false), size };
  }
  return { lines: layout(text, width, maxLines, measure, MIN_LABEL_SIZE, true), size: MIN_LABEL_SIZE };
}

// A note's text: each paragraph (line break) wrapped on its own at one font size, the smallest any paragraph needs; the lines run
// out with an ellipsis. Returns {lines, size}.
export function wrapNote(text, width, maxLines, measure, startSize = NOTE_SIZE) {
  const paragraphs = String(text).split('\n');
  const size = Math.min(...paragraphs.map((par) => wrapLabel(par, width, maxLines, measure, startSize).size));
  const lines = paragraphs.flatMap((par) => (par.trim() ? wrapLabel(par, width, maxLines, measure, size).lines : ['']));
  if (lines.length <= maxLines) return { lines, size };
  const kept = lines.slice(0, Math.max(1, maxLines));
  kept[kept.length - 1] = ellipsize(kept[kept.length - 1], width, measure, size);
  return { lines: kept, size };
}

// The room for a label inside a node of half sizes hw x hh: the width, and how many lines fit.
export function labelBox(type, hw, hh) {
  if (type === 'action') return { width: hw * 1.4 - 4, lines: Math.max(1, Math.floor((hh * 1.4) / LINE_HEIGHT)) };
  if (type === 'condition') return { width: hw * 1.2, lines: Math.max(1, Math.floor((hh * 1.1) / LINE_HEIGHT)) };
  if (type === 'note') return { width: hw * 2 - 2 * NOTE_PAD, lines: Math.max(1, Math.floor((hh * 2 - 2 * NOTE_PAD) / LINE_HEIGHT)) };
  if (type === 'screen') return { width: hw * 2 - 16, lines: Math.max(1, Math.floor((hh * 2 - 2 * bandHeight(hh * 2) - 8) / LINE_HEIGHT)) };
  return { width: hw * 2 - 16, lines: Math.max(1, Math.floor((hh * 2 - 8) / LINE_HEIGHT)) };
}

// The header and footer bar of a screen node of height h: 14 % of it, at least 8 px and at most 18.
export const bandHeight = (h) => Math.min(18, Math.max(8, h * 0.14));
