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
  visualElement: c('Visual element', 320, 200, 'Visual element'), // UI Toolkit's plain container; only its background colour is drawn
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

// A pattern is a tree: one root node with its layout settings and children. A node's size defaults to its component's.
// `style` holds only what differs from the component's starting width and height.
const node = (type, label, style = {}, children = [], items) => ({ type, label, style, children, ...(items ? { items } : {}) });
const ABSOLUTE_FILL = { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' };
const gap = { marginBottom: 16 };

// name, w and h describe the pattern's overall size for the palette picture.
export const PATTERNS = deepFreeze({
  popup: {
    name: 'Popup', w: 560, h: 400,
    root: node('visualElement', 'Popup', { ...ABSOLUTE_FILL, justifyContent: 'center', alignItems: 'center' }, [
      node('backdrop', 'Backdrop', ABSOLUTE_FILL),
      node('panel', 'Popup', { width: 480, height: 320, paddingLeft: 24, paddingTop: 24, paddingRight: 24, paddingBottom: 24 }, [
        node('heading', 'Popup title', { width: 432, ...gap }),
        node('paragraph', 'Popup text', { width: 432, height: 120, ...gap }),
        node('button', 'Close'),
      ]),
    ]),
  },
  confirmDialog: {
    name: 'Confirm dialog', w: 480, h: 240,
    root: node('panel', 'Confirm', { width: 480, height: 240, paddingLeft: 24, paddingTop: 24, paddingRight: 24, paddingBottom: 24 }, [
      node('heading', 'Are you sure?', { width: 432, ...gap }),
      node('paragraph', 'This cannot be undone.', { width: 432, height: 60, ...gap }),
      node('visualElement', 'Buttons', { width: 432, height: 48, flexDirection: 'row', justifyContent: 'space-between' }, [
        node('negative', 'Cancel'),
        node('positive', 'Confirm'),
      ]),
    ]),
  },
  headerBar: {
    name: 'Header bar', w: 800, h: 64,
    root: node('panel', 'Header', { width: 800, height: 64, flexDirection: 'row', alignItems: 'center', paddingLeft: 12, paddingRight: 12 }, [
      node('button', 'Back', { width: 96, marginRight: 20 }),
      node('heading', 'Title', { width: 400 }),
    ]),
  },
  tabBar: {
    name: 'Tab bar', w: 480, h: 56,
    root: node('panel', 'Tab bar', { width: 480, height: 56, flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingRight: 8 }, [
      node('tabs', 'Tabs', { width: 464 }),
    ]),
  },
  settingsRow: {
    name: 'Settings row', w: 480, h: 48,
    root: node('visualElement', 'Setting row', { width: 480, height: 48, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, [
      node('label', 'Setting', { width: 240 }),
      node('toggle', 'On'),
    ]),
  },
  listWithItems: {
    name: 'List with items', w: 320, h: 244,
    root: node('visualElement', 'List with items', { width: 320, height: 244 }, [
      node('heading', 'List', { marginBottom: 8 }),
      node('listItem', 'Item 1', { marginBottom: 8 }),
      node('listItem', 'Item 2', { marginBottom: 8 }),
      node('listItem', 'Item 3'),
    ]),
  },
  cardGrid: {
    name: 'Card grid', w: 512, h: 336,
    root: node('visualElement', 'Card grid', { width: 512, height: 336, flexDirection: 'row', flexWrap: 'wrap' }, [
      node('card', 'Card 1', { marginRight: 32, marginBottom: 16 }),
      node('card', 'Card 2', { marginBottom: 16 }),
      node('card', 'Card 3', { marginRight: 32 }),
      node('card', 'Card 4'),
    ]),
  },
  toast: {
    name: 'Toast', w: 320, h: 56,
    root: node('panel', 'Toast', { width: 320, height: 56, flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 16 }, [
      node('label', 'Saved', { width: 288 }),
    ]),
  },
});
