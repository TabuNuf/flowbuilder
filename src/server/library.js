// The library API: GET and PUT /api/library. The store is passed in, never reached for.
import { readBody } from './body.js';

const MAX_BODY = 1024 * 1024;

// Returns true when it answered the request. Writes arrive already checked for Host and Origin.
export async function handleLibrary(req, res, pathname, library, send) {
  if (pathname !== '/api/library') return false;
  const json = (body) => {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  };
  try {
    if (req.method === 'GET' || req.method === 'HEAD') {
      json(await library.read());
    } else if (req.method === 'PUT') {
      let data = null;
      try {
        data = JSON.parse(await readBody(req, MAX_BODY));
      } catch (err) {
        send(res, err.code === 'too-large' ? 413 : 400, err.code === 'too-large' ? 'The library is too large' : 'Not JSON');
        return true; // a bad body never wipes the saved standards
      }
      json(await library.write(data));
    } else {
      send(res, 405, 'Method not allowed');
    }
  } catch {
    send(res, 500, 'Server error');
  }
  return true;
}
