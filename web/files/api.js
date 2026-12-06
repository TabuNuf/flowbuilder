// The flow files API over HTTP: the page's only route to the flows folder.
export function createFlowsApi(fetchFn = globalThis.fetch.bind(globalThis)) {
  async function check(res) {
    if (res.ok) return res;
    const text = (await res.text().catch(() => '')).trim();
    throw new Error(text || `The server answered ${res.status}`);
  }
  const url = (file) => `/api/flows/${encodeURIComponent(file)}`;
  return {
    async list() {
      return (await check(await fetchFn('/api/flows'))).json();
    },
    async read(file) {
      return (await check(await fetchFn(url(file)))).json();
    },
    async write(file, data) {
      await check(await fetchFn(url(file), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }));
    },
    async rename(file, to) {
      await check(await fetchFn(`${url(file)}/rename`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to }),
      }));
    },
  };
}
