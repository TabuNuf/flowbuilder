// The standards library: keeps `.flowbuilder-library.json` and the open flow's standards in step. No DOM of its own.
import { createLibraryApi } from './api.js';
import { createLibrarySync } from './sync.js';

export function createLibrary({ editor, notify, api = createLibraryApi() }) {
  return createLibrarySync({ editor, api, notify });
}
