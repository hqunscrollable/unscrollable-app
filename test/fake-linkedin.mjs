// A small fake LinkedIn for npm test (1.9.3). npm test never talks to the real LinkedIn.
// It plays the four LinkedIn addresses the app uses: authorize, token, userinfo, revoke.
// Test-only extras on /authorize: sub, name and mode (deny, tokenfail, tokenjunk, notjson, userinfo500, userjunk, slow, short).
// Test-only peeks: /_last (the last authorize request), /_revoked?sub=, /_issued?sub=.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const FAKE_CLIENT_ID = 'test-client-id', FAKE_CLIENT_SECRET = 'test-client-secret-not-real';

export function startFakeLinkedIn(port) {
  const codes = new Map(), tokens = new Map(), revoked = [];
  let last = null;
  const send = (res, status, body, type = 'application/json') => { res.writeHead(status, { 'content-type': type }); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
  const form = (req) => new Promise((ok) => { let s = ''; req.on('data', (c) => { s += c; }); req.on('end', () => ok(new URLSearchParams(s))); });
  const server = createServer(async (req, res) => {
    const u = new URL(req.url, 'http://localhost:' + port);
    try {
      if (u.pathname === '/authorize' && req.method === 'GET') {
        const q = u.searchParams;
        last = { client_id: q.get('client_id'), redirect_uri: q.get('redirect_uri'), scope: q.get('scope'), state: q.get('state'), response_type: q.get('response_type') };
        const back = new URL(q.get('redirect_uri'));
        if (q.get('mode') === 'deny') { back.searchParams.set('error', 'user_cancelled_login'); back.searchParams.set('error_description', '<b>cancelled</b>'); }
        else {
          const code = 'fakecode_' + randomBytes(12).toString('hex');
          codes.set(code, { sub: q.get('sub') || 'member-1', name: q.get('name') || 'Test Member', mode: q.get('mode') || '', redirect_uri: q.get('redirect_uri'), scope: q.get('scope') });
          back.searchParams.set('code', code);
        }
        back.searchParams.set('state', q.get('state') || '');
        res.writeHead(302, { location: back.toString() }); return res.end();
      }
      if (u.pathname === '/token' && req.method === 'POST') {
        const f = await form(req);
        if (f.get('client_id') !== FAKE_CLIENT_ID || f.get('client_secret') !== FAKE_CLIENT_SECRET) return send(res, 401, { error: 'invalid_client' });
        const c = codes.get(f.get('code'));
        if (!c || f.get('grant_type') !== 'authorization_code' || f.get('redirect_uri') !== c.redirect_uri) return send(res, 400, { error: 'invalid_grant' });
        codes.delete(f.get('code'));                           // a code works once, like LinkedIn
        if (c.mode === 'tokenfail') return send(res, 400, { error: 'invalid_request', error_description: 'nope ' + f.get('code') });
        if (c.mode === 'notjson') return send(res, 200, '<html>oops</html>', 'text/html');
        if (c.mode === 'tokenjunk') return send(res, 200, { access_token: ['x'], expires_in: 'later' });
        if (c.mode === 'slow') await new Promise((r) => setTimeout(r, 15000));
        const t = 'fakeat_' + randomBytes(16).toString('hex');
        tokens.set(t, c);
        return send(res, 200, { access_token: t, expires_in: c.mode === 'short' ? 3 * 86400 : 5184000, scope: c.scope.replace(/ /g, ',') });
      }
      if (u.pathname === '/userinfo' && req.method === 'GET') {
        const t = (req.headers.authorization || '').replace(/^Bearer /, '');
        const c = tokens.get(t);
        if (!c) return send(res, 401, { message: 'bad token' });
        if (c.mode === 'userinfo500') return send(res, 500, { message: 'down ' + t });
        if (c.mode === 'userjunk') return send(res, 200, { sub: '../../etc', name: 5 });
        return send(res, 200, { sub: c.sub, name: c.name, given_name: c.name.split(' ')[0], email: c.sub + '@example.com', email_verified: true });
      }
      if (u.pathname === '/revoke' && req.method === 'POST') {
        const f = await form(req);
        if (f.get('client_id') !== FAKE_CLIENT_ID || f.get('client_secret') !== FAKE_CLIENT_SECRET) return send(res, 401, { error: 'invalid_client' });
        const c = tokens.get(f.get('token'));
        if (c) { revoked.push({ token: f.get('token'), sub: c.sub }); tokens.delete(f.get('token')); }
        return send(res, 200, {});
      }
      if (u.pathname === '/_last') return send(res, 200, last || {});
      if (u.pathname === '/_revoked') return send(res, 200, { count: revoked.filter((r) => r.sub === u.searchParams.get('sub')).length });
      if (u.pathname === '/_issued') return send(res, 200, { tokens: [...tokens.entries()].filter(([, c]) => c.sub === u.searchParams.get('sub')).map(([t]) => t).concat(revoked.filter((r) => r.sub === u.searchParams.get('sub')).map((r) => r.token)) });
      return send(res, 404, { message: 'not found' });
    } catch (e) { return send(res, 500, { message: String(e) }); }
  });
  return new Promise((ok) => server.listen(Number(port), '127.0.0.1', () => ok(server)));
}

// Run on its own: node test/fake-linkedin.mjs 8796 (test/run.mjs does this).
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url && process.argv[2]) startFakeLinkedIn(process.argv[2]);
