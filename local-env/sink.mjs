// A tiny catcher for everything the app sends out: Discord alerts and Resend emails. Nothing leaves this computer.
//   node local-env/sink.mjs <port> <log file>
// POST /discord/<channel> and POST /emails are logged (one JSON line each). GET /_log lists them, GET /_clear empties the list.
import { createServer } from 'node:http';
import { appendFileSync, writeFileSync, readFileSync, existsSync } from 'node:fs';

const [port, file] = [process.argv[2] || '8864', process.argv[3] || 'sink.jsonl'];
const send = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  if (req.method === 'GET' && u.pathname === '/_log') {
    const lines = existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
    return send(res, 200, { count: lines.length, items: lines.slice(-200) });
  }
  if (u.pathname === '/_clear') { writeFileSync(file, ''); return send(res, 200, { ok: true }); }
  let b = ''; req.on('data', (c) => { if (b.length < 200000) b += c; });
  req.on('end', () => {
    let body = null; try { body = JSON.parse(b); } catch { body = b.slice(0, 500); }
    const kind = u.pathname.startsWith('/discord') ? 'discord' : u.pathname.startsWith('/emails') ? 'email' : 'other';
    appendFileSync(file, JSON.stringify({ at: new Date().toISOString(), kind, path: u.pathname, auth: req.headers.authorization ? 'present' : null, body }) + '\n');
    send(res, 200, { id: 'local-' + Date.now() });
  });
}).listen(Number(port), '127.0.0.1');
