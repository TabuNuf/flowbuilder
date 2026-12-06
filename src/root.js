// Server composition root: creates every module and passes in what it needs.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from './server/index.js';
import { FlowFolder } from './store/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));

// FLOWBUILDER_FLOWS overrides the folder the caller names, for tests and hand checks.
export async function start({ port, flowsDir }) {
  const flows = new FlowFolder(process.env.FLOWBUILDER_FLOWS || flowsDir);
  const server = createServer({
    webDir: path.join(here, '..', 'web'),
    domainDir: path.join(here, 'domain'),
    flows,
  });
  return server.listen(port);
}
