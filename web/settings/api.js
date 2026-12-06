// The settings API over HTTP.
export function createSettingsApi(fetchFn = globalThis.fetch.bind(globalThis)) {
  return {
    async read() {
      const res = await fetchFn('/api/settings');
      if (!res.ok) throw new Error(`The server answered ${res.status}`);
      return res.json();
    },
    async write(settings) {
      const res = await fetchFn('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      if (!res.ok) throw new Error(`The server answered ${res.status}`);
    },
  };
}
