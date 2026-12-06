// The fixed lists behind the screen editor: component types, patterns, canvas sizes.
// Element types come from this one list, so the saved file names them the same way every time.

const deepFreeze = (value) => {
  if (value && typeof value === 'object') Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
};

// `style` is what a new element of the type starts with: its catalogue width and height in px.
const c = (name, w, h, label, extra = {}) => ({ name, w, h, label, palette: true, style: { width: w, height: h }, ...extra });

// Keyed by element type; `palette: false` types exist for patterns and for changing a linked element's type.
export const COMPONENTS = deepFreeze({
  label: c('Label', 160, 28, 'Label'),
  heading: c('Heading', 320, 44, 'Heading'),
  paragraph: c('Paragraph', 360, 96, 'Paragraph text'),
  button: c('Button', 200, 48, 'Button'),
  positive: c('Positive button', 200, 48, 'Confirm'),
  negative: c('Negative button', 200, 48, 'Cancel'),
  toggle: c('Toggle', 200, 32, 'Toggle'),
  checkbox: c('Checkbox', 200, 32, 'Checkbox'),
  radioGroup: c('Radio group', 240, 120, 'Radio group', { items: ['Option 1', 'Option 2', 'Option 3'] }),
  dropdown: c('Dropdown', 240, 44, 'Dropdown', { items: ['Option 1', 'Option 2'] }),
  textField: c('Text field', 280, 44, 'Text'),
  slider: c('Slider', 280, 32, 'Slider'),
  progressBar: c('Progress bar', 280, 20, 'Progress'),
  imagePlaceholder: c('Image placeholder', 240, 160, 'Image'),
  icon: c('Icon', 48, 48, 'Icon'),
  divider: c('Divider', 320, 4, ''),
  list: c('List', 320, 180, 'List', { items: ['Item 1', 'Item 2', 'Item 3'] }),
  tabs: c('Tabs', 360, 44, 'Tabs', { items: ['Tab 1', 'Tab 2', 'Tab 3'] }),
  panel: c('Panel', 400, 300, 'Panel'),
  listItem: c('List item', 320, 56, 'List item', { palette: false }),
  card: c('Card', 240, 160, 'Card', { palette: false }),
  backdrop: c('Backdrop', 560, 400, 'Backdrop', { palette: false }),
});

// The types a generated (action-linked) element may change between.
export const CLICKABLE_TYPES = Object.freeze(['button', 'positive', 'negative', 'toggle', 'checkbox', 'listItem', 'card']);

export const SIZE_PRESETS = deepFreeze([
  { id: 'desktop', name: '1920 x 1080', w: 1920, h: 1080 },
  { id: 'laptop', name: '1280 x 720', w: 1280, h: 720 },
  { id: 'phone', name: '390 x 844', w: 390, h: 844 },
]);
export const DEFAULT_SIZE = Object.freeze({ w: 1920, h: 1080 });

// Pattern parts, drawn in order (later on top): type, label, offset and size. Sizes default to the component's own.
const part = (type, label, x, y, w, h, items) => ({ type, label, x, y, w: w ?? COMPONENTS[type].w, h: h ?? COMPONENTS[type].h, ...(items ? { items } : {}) });

export const PATTERNS = deepFreeze({
  popup: {
    name: 'Popup', w: 560, h: 400,
    parts: [part('backdrop', 'Backdrop', 0, 0, 560, 400), part('panel', 'Popup', 40, 40, 480, 320), part('heading', 'Popup title', 64, 64, 432), part('paragraph', 'Popup text', 64, 124, 432, 120), part('button', 'Close', 180, 284)],
  },
  confirmDialog: {
    name: 'Confirm dialog', w: 480, h: 240,
    parts: [part('panel', 'Confirm', 0, 0, 480, 240), part('heading', 'Are you sure?', 24, 24, 432), part('paragraph', 'This cannot be undone.', 24, 80, 432, 60), part('negative', 'Cancel', 24, 168, 200), part('positive', 'Confirm', 256, 168, 200)],
  },
  headerBar: {
    name: 'Header bar', w: 800, h: 64,
    parts: [part('panel', 'Header', 0, 0, 800, 64), part('button', 'Back', 12, 8, 96, 48), part('heading', 'Title', 128, 10, 400)],
  },
  tabBar: {
    name: 'Tab bar', w: 480, h: 56,
    parts: [part('panel', 'Tab bar', 0, 0, 480, 56), part('tabs', 'Tabs', 8, 6, 464)],
  },
  settingsRow: {
    name: 'Settings row', w: 480, h: 48,
    parts: [part('label', 'Setting', 0, 10, 240), part('toggle', 'On', 280, 8, 200), part('divider', '', 0, 44, 480)],
  },
  listWithItems: {
    name: 'List with items', w: 320, h: 244,
    parts: [part('heading', 'List', 0, 0, 320), part('listItem', 'Item 1', 0, 52), part('listItem', 'Item 2', 0, 116), part('listItem', 'Item 3', 0, 180)],
  },
  cardGrid: {
    name: 'Card grid', w: 512, h: 336,
    parts: [part('card', 'Card 1', 0, 0), part('card', 'Card 2', 272, 0), part('card', 'Card 3', 0, 176), part('card', 'Card 4', 272, 176)],
  },
  toast: {
    name: 'Toast', w: 320, h: 56,
    parts: [part('panel', 'Toast', 0, 0, 320, 56), part('label', 'Saved', 16, 14, 288)],
  },
});
