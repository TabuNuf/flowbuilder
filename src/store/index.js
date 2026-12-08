// Flow files on disk: one JSON file per flow in one folder, created on the first save.
import fs from 'node:fs/promises';
import path from 'node:path';
import { checkFlowFileName } from '../domain/flow/index.js';
import { SETTINGS_FILE } from './settings.js';
import { LIBRARY_FILE } from './library.js';

// code: 'bad-name' (refused by the name check), 'outside' (resolves outside the folder), 'not-found', 'exists' (a rename onto a used name).
export class FlowFileError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const isInside = (dir, target) => {
  const rel = path.relative(dir, target);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
};

export { SettingsStore, SETTINGS_FILE } from './settings.js';
export { LibraryStore, LIBRARY_FILE } from './library.js';

export class FlowFolder {
  #dir;

  constructor(dir) {
    this.#dir = path.resolve(dir);
  }

  get dir() { return this.#dir; }

  // Name and modified time (ISO) of every flow file, newest first.
  async list() {
    let entries;
    try {
      entries = await fs.readdir(this.#dir, { withFileTypes: true });
    } catch (err) {
      if (err.code === 'ENOENT') return [];
      throw err;
    }
    const flows = [];
    for (const e of entries) {
      if (!e.isFile() || e.name === SETTINGS_FILE || e.name === LIBRARY_FILE || !checkFlowFileName(e.name).ok) continue;
      const stat = await fs.stat(path.join(this.#dir, e.name));
      flows.push({ name: e.name, modified: stat.mtime.toISOString() });
    }
    return flows.sort((a, b) => b.modified.localeCompare(a.modified) || a.name.localeCompare(b.name));
  }

  async read(name) {
    const file = await this.#resolve(name);
    try {
      return await fs.readFile(file, 'utf8');
    } catch (err) {
      if (err.code === 'ENOENT' || err.code === 'EISDIR') throw new FlowFileError('not-found', `No flow named ${name}`);
      throw err;
    }
  }

  // Writes through a hidden temp file and a rename, so a failed save never leaves half a flow.
  async write(name, text) {
    await fs.mkdir(this.#dir, { recursive: true });
    const file = await this.#resolve(name);
    const temp = path.join(this.#dir, `.${name}.${process.pid}.tmp`);
    try {
      await fs.writeFile(temp, text, 'utf8');
      await fs.rename(temp, file);
    } catch (err) {
      await fs.rm(temp, { force: true });
      throw err;
    }
    return { name, modified: (await fs.stat(file)).mtime.toISOString() };
  }

  // Moves a flow file to a new name in one step; never replaces another file (a case-only change is allowed).
  async rename(from, to) {
    const source = await this.#resolve(from);
    const target = await this.#resolve(to);
    try {
      await fs.stat(source);
    } catch (err) {
      if (err.code === 'ENOENT') throw new FlowFileError('not-found', `No flow named ${from}`);
      throw err;
    }
    if (from.toLowerCase() === to.toLowerCase()) {
      if (from !== to) await fs.rename(source, target);
    } else {
      try {
        await fs.link(source, target);
      } catch (err) {
        if (err.code === 'EEXIST') throw new FlowFileError('exists', `A flow named ${to} already exists`);
        throw err;
      }
      await fs.rm(source);
    }
    return { name: to, modified: (await fs.stat(target)).mtime.toISOString() };
  }

  // The second check: the resolved path, with links followed, must stay inside the folder.
  async #resolve(name) {
    const checked = checkFlowFileName(name);
    if (!checked.ok) throw new FlowFileError('bad-name', checked.reason);
    const file = path.join(this.#dir, name);
    if (!isInside(this.#dir, file)) throw new FlowFileError('outside', 'That path is outside the flows folder');
    let realDir;
    try {
      realDir = await fs.realpath(this.#dir);
    } catch (err) {
      if (err.code === 'ENOENT') return file;
      throw err;
    }
    let real;
    try {
      real = await fs.realpath(file);
    } catch (err) {
      if (err.code === 'ENOENT') return file; // a new file: its folder is already checked
      throw err;
    }
    if (!isInside(realDir, real)) throw new FlowFileError('outside', 'That path is outside the flows folder');
    return file;
  }
}
