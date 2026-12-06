// Page composition root: creates the modules and wires them.
import { Editor } from '/domain/history/index.js';
import { createEvents } from './events/index.js';
import { createShell, isMod } from './shell/index.js';
import { createFiles } from './files/index.js';
import { createFlowEditor } from './flow-editor/index.js';
import { createScreensMode } from './screens/index.js';
import { createPlayMode } from './play/index.js';

const events = createEvents();
const editor = new Editor();
editor.selectedScreenId = null; // the screen the modes share; the shell passes it between them
const shell = createShell({
  container: document.getElementById('app'),
  modes: [createFlowEditor(), createScreensMode(), createPlayMode()],
  editor,
  events,
});
createFiles({ editor, isMod }).mount(shell.fileSlot);
shell.select('flow');
