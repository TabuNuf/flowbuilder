// Server composition root: creates every module and passes in what it needs.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from './server/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export async function start({ port, flowsDir }) {
  const server = createServer({
    webDir: path.join(here, '..', 'web'),
    domainDir: path.join(here, 'domain'),
    flowsDir,
  });
  return server.listen(port);
}
