// The settings API: GET and PUT /api/settings. The store is passed in, never reached for.
const MAX_BODY = 64 * 1024;

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('Too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

// Returns true when it answered the request. Writes arrive already checked for Host and Origin.
export async function handleSettings(req, res, pathname, settings, send) {
  if (pathname !== '/api/settings') return false;
  const json = (body) => {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  };
  try {
    if (req.method === 'GET' || req.method === 'HEAD') {
      json(await settings.read());
    } else if (req.method === 'PUT') {
      let data = null;
      try { data = JSON.parse(await readBody(req)); } catch { /* a bad body saves the defaults */ }
      json(await settings.write(data));
    } else {
      send(res, 405, 'Method not allowed');
    }
  } catch {
    send(res, 500, 'Server error');
  }
  return true;
}
