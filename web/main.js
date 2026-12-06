// Page composition root: creates the modules and wires them.
import { Editor } from '/domain/history/index.js';
import { createEvents } from './events/index.js';
import { createShell, isMod, isTyping } from './shell/index.js';
import { createFiles } from './files/index.js';
import { createFlowEditor } from './flow-editor/index.js';
import { createSelection } from './selection/index.js';
import { createScreenEditor } from './screen-editor/index.js';
import { createPlayMode } from './play/index.js';
import { createConditionsPanel } from './conditions-panel/index.js';
import { createHistoryPanel } from './history-panel/index.js';
import { createBinPanel } from './bin-panel/index.js';
import { createNotice } from './notice/index.js';
import { createSettings } from './settings/index.js';

const settings = createSettings();
await settings.apply(); // the stored theme, before the first render
const events = createEvents();
const notify = createNotice(); // the one message the modules show
const editor = new Editor();
const conditionsPanel = createConditionsPanel(); // Flow and Play show the same panel
const selection = createSelection({ editor, events }); // the screen the modes share
const shell = createShell({
  container: document.getElementById('app'),
  modes: [createFlowEditor({ selection, conditionsPanel, isTyping, notify }), createScreenEditor({ selection, isTyping, notify }), createPlayMode({ selection, conditionsPanel })],
  panels: [createHistoryPanel(), createBinPanel()],
  editor,
  events,
  selection,
});
createFiles({ editor, isMod, notify, extraItems: [{ label: 'Settings', run: settings.open }] }).mount(shell.fileSlot);
shell.select('flow');
