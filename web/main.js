// Page composition root: creates the modules and wires them.
import { createEvents } from './events/index.js';
import { createShell } from './shell/index.js';
import { createFlowMode } from './flow/index.js';
import { createScreensMode } from './screens/index.js';
import { createPlayMode } from './play/index.js';

const events = createEvents();
const editor = { selectedScreenId: null };
const shell = createShell({
  container: document.getElementById('app'),
  modes: [createFlowMode(), createScreensMode(), createPlayMode()],
  editor,
  events,
});
shell.select('flow');
