/**
 * Local HTTP control API (127.0.0.1 only) so a CLI or an MCP server can roll
 * dice, apply damage and read the character in the running app.
 *
 *   GET  /character            -> character summary
 *   POST /roll    {notation, label}
 *   POST /attack  {name, mode}          mode: normal | advantage | disadvantage
 *   POST /check   {name, kind, mode}    kind: skill | ability | save | initiative
 *   POST /damage  {amount, type}
 *   POST /heal    {amount}
 *
 * Port: DND_CONTROL_PORT or 47823.
 */
import http from 'http';

export const DEFAULT_PORT = 47823;

const ROUTES = {
  'GET /character': 'summary',
  'GET /health': null,
  'POST /roll': 'roll',
  'POST /attack': 'attack',
  'POST /check': 'check',
  'POST /damage': 'damage',
  'POST /heal': 'heal'
};

const readBody = req =>
  new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > 1e5) reject(new Error('Body too large'));
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        return resolve(JSON.parse(data));
      } catch (e) {
        return reject(new Error('Body is not valid JSON'));
      }
    });
    req.on('error', reject);
  });

const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

export const startControlServer = getWindow => {
  const port = parseInt(process.env.DND_CONTROL_PORT, 10) || DEFAULT_PORT;
  const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);

  const server = http.createServer(async (req, res) => {
    // Only local tools: reject other Host headers (DNS rebinding) and any
    // request a web page could send cross-origin.
    if (!allowedHosts.has(req.headers.host) || req.headers.origin) {
      return send(res, 403, { ok: false, error: 'Forbidden' });
    }
    const route = `${req.method} ${req.url.split('?')[0]}`;
    if (!(route in ROUTES)) {
      return send(res, 404, { ok: false, error: `Unknown route ${route}`, routes: Object.keys(ROUTES) });
    }
    const win = getWindow();
    if (!win || win.isDestroyed()) {
      return send(res, 503, { ok: false, error: 'No character sheet window is open' });
    }
    if (route === 'GET /health') return send(res, 200, { ok: true });

    try {
      if (req.method === 'POST' && (req.headers['content-type'] || '').indexOf('application/json') !== 0) {
        return send(res, 415, { ok: false, error: 'Send Content-Type: application/json' });
      }
      const body = req.method === 'POST' ? await readBody(req) : {};
      const fn = ROUTES[route];
      const result = await win.webContents.executeJavaScript(
        `window.dndControl ? window.dndControl.${fn}(${JSON.stringify(body)}) : { ok: false, error: 'The sheet is still loading' }`
      );
      return send(res, result && result.ok ? 200 : 400, result);
    } catch (e) {
      return send(res, 500, { ok: false, error: e.message });
    }
  });

  server.on('error', err => {
    console.error(`Dice control server not started on port ${port}: ${err.message}`);
  });
  server.listen(port, '127.0.0.1');
  return server;
};
