// Keeps the library file and the open flow's standards in step, with no DOM. `api` reads and writes {standards};
// `notify` shows a failure. Only this module writes the library.
const SYNCED = new Set(['change', 'undo', 'redo', 'jump']);

// JSON with object keys sorted, so two sets that differ only in key order compare equal.
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  return JSON.stringify(value);
}

export function createLibrarySync({ editor, api, notify }) {
  let wanted = {}; // what the file should hold
  let written = null; // canonical form of what the file holds, as last read or written
  let enabled = false;
  let queue = Promise.resolve();

  // Writes run one at a time, each sending the latest wanted set when it differs from the file.
  function flush() {
    if (!enabled) return queue;
    queue = queue.then(async () => {
      const text = canonical(wanted);
      if (text === written) return;
      try {
        await api.write({ standards: wanted });
        written = text;
      } catch (err) {
        notify(`Could not save the standards library: ${err.message}`);
      }
    });
    return queue;
  }

  // Runs in the load event's own turn, so Files records the merged flow as its saved state.
  function adopt() {
    wanted = editor.adoptStandards(wanted);
    flush();
  }

  return {
    // Reads the library and adopts it into the open flow; a failed read leaves the file alone for the session.
    async start() {
      try {
        const data = await api.read();
        wanted = data?.standards && typeof data.standards === 'object' ? data.standards : {};
        written = canonical(wanted);
        enabled = true;
      } catch (err) {
        notify(`Could not read the standards library: ${err.message}`);
      }
      adopt();
      editor.onChanged(({ kind }) => {
        if (kind === 'load') adopt();
        else if (SYNCED.has(kind)) { wanted = editor.state().standards; flush(); }
      });
    },
    // Resolves once every write asked for so far has finished.
    idle: () => queue,
  };
}
