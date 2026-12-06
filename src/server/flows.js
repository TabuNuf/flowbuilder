// The flow files API: GET /api/flows, GET and PUT /api/flows/<name>, POST /api/flows/<name>/rename {to}. The folder is passed in, never reached for.
const MAX_BODY = 20 * 1024 * 1024;
const STATUS = { 'bad-name': 400, outside: 400, 'not-found': 404, exists: 409 };

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('Too large'), { code: 'too-large' })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

// Returns true when it answered the request. Writes arrive already checked for Host and Origin.
export async function handleFlows(req, res, pathname, flows, send) {
  if (pathname !== '/api/flows' && !pathname.startsWith('/api/flows/')) return false;
  const json = (status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  };
  const fail = (err) => {
    const status = STATUS[err.code];
    if (status) return send(res, status, err.message);
    if (err.code === 'too-large') return send(res, 413, 'The file is too large');
    return send(res, 500, 'Server error');
  };
  const isRename = pathname.endsWith('/rename') && req.method === 'POST';
  const name = pathname.slice('/api/flows/'.length, isRename ? -'/rename'.length : undefined);
  try {
    if (pathname === '/api/flows' && (req.method === 'GET' || req.method === 'HEAD')) {
      json(200, await flows.list());
    } else if (pathname !== '/api/flows' && (req.method === 'GET' || req.method === 'HEAD')) {
      const text = await flows.read(name);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(text);
    } else if (pathname !== '/api/flows' && req.method === 'PUT') {
      const text = await readBody(req);
      let data = null;
      try { data = JSON.parse(text); } catch { /* answered below */ }
      if (!data || typeof data !== 'object' || Array.isArray(data)) send(res, 400, 'The body is not a flow file');
      else json(200, await flows.write(name, text));
    } else if (isRename) {
      let data = null;
      try { data = JSON.parse(await readBody(req)); } catch (err) { if (err.code === 'too-large') throw err; }
      if (!data || typeof data.to !== 'string') send(res, 400, 'The body needs a "to" name');
      else json(200, await flows.rename(name, data.to));
    } else {
      send(res, 405, 'Method not allowed');
    }
  } catch (err) {
    fail(err);
  }
  return true;
}
