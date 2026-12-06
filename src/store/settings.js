// The app's own settings in one hidden file in the flows folder; unknown keys and bad values fall back to defaults.
import fs from 'node:fs/promises';
import path from 'node:path';

export const SETTINGS_FILE = '.flowbuilder-settings.json';
export const APPEARANCES = ['system', 'light', 'dark'];

// Keeps only the known keys with valid values.
export function cleanSettings(data) {
  const appearance = data && typeof data === 'object' ? data.appearance : undefined;
  return { appearance: APPEARANCES.includes(appearance) ? appearance : 'system' };
}

export class SettingsStore {
  #file;

  constructor(dir) {
    this.#file = path.join(path.resolve(dir), SETTINGS_FILE);
  }

  async read() {
    try {
      return cleanSettings(JSON.parse(await fs.readFile(this.#file, 'utf8')));
    } catch {
      return cleanSettings(null); // missing or unreadable: the defaults
    }
  }

  async write(data) {
    const clean = cleanSettings(data);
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
