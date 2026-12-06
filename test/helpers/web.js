// Lets a test import page modules in Node: the page reaches the domain at /domain/..., the repo keeps it in src/domain/.
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const domain = pathToFileURL(path.join(here, '..', '..', 'src', 'domain') + path.sep).href;

const hooks = `
export function resolve(specifier, context, next) {
  if (specifier.startsWith('/domain/')) return next(${JSON.stringify(domain)} + specifier.slice('/domain/'.length), context);
  return next(specifier, context);
}`;

register('data:text/javascript,' + encodeURIComponent(hooks));
