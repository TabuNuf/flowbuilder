// Page composition root: creates the modules and wires them.
import { Editor } from '/domain/history/index.js';
import { createEvents } from './events/index.js';
import { createShell, isMod } from './shell/index.js';
import { createFiles } from './files/index.js';
import { createFlowEditor } from './flow-editor/index.js';
import { createSelection } from './selection/index.js';
import { createScreenEditor } from './screen-editor/index.js';
import { createPlayMode } from './play/index.js';
import { createHistoryPanel } from './history-panel/index.js';
import { createBinPanel } from './bin-panel/index.js';

const events = createEvents();
const editor = new Editor();
const selection = createSelection({ editor, events }); // the screen the modes share
const shell = createShell({
  container: document.getElementById('app'),
  modes: [createFlowEditor({ selection }), createScreenEditor({ selection }), createPlayMode({ selection })],
  panels: [createHistoryPanel(), createBinPanel()],
  editor,
  events,
  selection,
});
createFiles({ editor, isMod }).mount(shell.fileSlot);
shell.select('flow');
