// The library API over HTTP: the page's only route to the library file.
export function createLibraryApi(fetchFn = globalThis.fetch.bind(globalThis)) {
  async function check(res) {
    if (res.ok) return res;
    const text = (await res.text().catch(() => '')).trim();
    throw new Error(text || `The server answered ${res.status}`);
  }
  return {
    async read() {
      return (await check(await fetchFn('/api/library'))).json();
    },
    async write(library) {
      await check(await fetchFn('/api/library', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(library),
      }));
    },
  };
}
