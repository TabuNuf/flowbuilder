// Server composition root: creates every module and passes in what it needs.
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from './server/index.js';
import { FlowFolder, SettingsStore, LibraryStore } from './store/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));

// The flows folder both entry points use: Flow Builder inside the user's Documents folder.
export function defaultFlowsDir(documentsDir = path.join(os.homedir(), 'Documents')) {
  return path.join(documentsDir, 'Flow Builder');
}

// FLOWBUILDER_FLOWS overrides the folder the caller names, for tests and hand checks.
export async function start({ port, flowsDir }) {
  const flows = new FlowFolder(process.env.FLOWBUILDER_FLOWS || flowsDir);
  const settings = new SettingsStore(flows.dir);
  const library = new LibraryStore(flows.dir);
  const server = createServer({
    webDir: path.join(here, '..', 'web'),
    domainDir: path.join(here, 'domain'),
    flows,
    settings,
    library,
  });
  return server.listen(port);
}
