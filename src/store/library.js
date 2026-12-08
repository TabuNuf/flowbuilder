// The project's standards in one hidden file in the flows folder, shared by every flow; a bad entry is dropped, the rest kept.
import fs from 'node:fs/promises';
import path from 'node:path';
import { cleanStandards } from '../domain/screens/index.js';

export const LIBRARY_FILE = '.flowbuilder-library.json';

const cleanLibrary = (data) => ({ standards: cleanStandards(data && typeof data === 'object' ? data.standards : null) });

export class LibraryStore {
  #file;

  constructor(dir) {
    this.#file = path.join(path.resolve(dir), LIBRARY_FILE);
  }

  async read() {
    try {
      return cleanLibrary(JSON.parse(await fs.readFile(this.#file, 'utf8')));
    } catch {
      return cleanLibrary(null); // missing or unreadable: no standards
    }
  }

  // Writes through a temp file and a rename; returns what was kept.
  async write(data) {
    const clean = cleanLibrary(data);
    await fs.mkdir(path.dirname(this.#file), { recursive: true });
    const temp = `${this.#file}.${process.pid}.tmp`;
    try {
      await fs.writeFile(temp, JSON.stringify(clean), 'utf8');
      await fs.rename(temp, this.#file);
    } catch (err) {
      await fs.rm(temp, { force: true });
      throw err;
    }
    return clean;
  }
}
