// The settings API: GET and PUT /api/settings. The store is passed in, never reached for.
import { readBody } from './body.js';

const MAX_BODY = 64 * 1024;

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
      try { data = JSON.parse(await readBody(req, MAX_BODY)); } catch { /* a bad body saves the defaults */ }
      json(await settings.write(data));
    } else {
      send(res, 405, 'Method not allowed');
    }
  } catch {
    send(res, 500, 'Server error');
  }
  return true;
}
