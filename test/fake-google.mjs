// A small fake Google for npm test (1.9.15). npm test never talks to the real Google.
// It plays the two Google addresses the app uses: authorize and token.
// Test-only extras on /authorize: email, sub, name and mode (deny, tokenfail, notjson, badaud, badiss, badnonce, unverified, expired, noemail, noidtoken).
// Test-only peek: /_last (the last authorize request).
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const FAKE_G_ID = 'fake-google-client-id.apps.googleusercontent.test', FAKE_G_SECRET = 'fake-google-secret-not-real';

export function startFakeGoogle(port) {
  const codes = new Map();
  let last = null;
  const send = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
  const form = (req) => new Promise((ok) => { let s = ''; req.on('data', (c) => { s += c; }); req.on('end', () => ok(new URLSearchParams(s))); });
  const jwt = (claims) => 'e30.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.fakesig';
  const server = createServer(async (req, res) => {
    const u = new URL(req.url, 'http://localhost:' + port);
    try {
      if (u.pathname === '/authorize' && req.method === 'GET') {
        const q = u.searchParams;
        last = { client_id: q.get('client_id'), redirect_uri: q.get('redirect_uri'), scope: q.get('scope'), state: q.get('state'), nonce: q.get('nonce'), response_type: q.get('response_type'), prompt: q.get('prompt') };
        const back = new URL(q.get('redirect_uri'));
        if (q.get('mode') === 'deny') { back.searchParams.set('error', 'access_denied'); }
        else {
          const code = 'gcode_' + randomBytes(12).toString('hex');
          codes.set(code, { sub: q.get('sub') || 'g-1', email: q.get('email') || 'someone@example.com', name: q.get('name') || 'Test Person', mode: q.get('mode') || '', nonce: q.get('nonce'), redirect_uri: q.get('redirect_uri') });
          back.searchParams.set('code', code);
        }
        back.searchParams.set('state', q.get('state') || '');
        res.writeHead(302, { location: back.toString() }); return res.end();
      }
      if (u.pathname === '/token' && req.method === 'POST') {
        const f = await form(req);
        if (f.get('client_id') !== FAKE_G_ID || f.get('client_secret') !== FAKE_G_SECRET) return send(res, 401, { error: 'invalid_client' });
        const c = codes.get(f.get('code'));
        if (!c || f.get('grant_type') !== 'authorization_code' || f.get('redirect_uri') !== c.redirect_uri) return send(res, 400, { error: 'invalid_grant' });
        codes.delete(f.get('code'));                           // a code works once, like Google
        if (c.mode === 'tokenfail') return send(res, 400, { error: 'invalid_request', error_description: 'nope ' + f.get('code') });
        if (c.mode === 'notjson') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<html>oops</html>'); }
        if (c.mode === 'noidtoken') return send(res, 200, { access_token: 'x', token_type: 'Bearer' });
        const now = Math.floor(Date.now() / 1000);
        const claims = { iss: 'https://accounts.google.com', aud: FAKE_G_ID, sub: c.sub, email: c.email, email_verified: true, name: c.name, nonce: c.nonce, iat: now, exp: now + 3600 };
        if (c.mode === 'badaud') claims.aud = 'someone-elses-client';
        if (c.mode === 'badiss') claims.iss = 'https://evil.example';
        if (c.mode === 'badnonce') claims.nonce = 'not-the-nonce';
        if (c.mode === 'unverified') claims.email_verified = false;
        if (c.mode === 'expired') claims.exp = now - 10;
        if (c.mode === 'noemail') delete claims.email;
        return send(res, 200, { access_token: 'ya29.fake', expires_in: 3599, token_type: 'Bearer', scope: 'openid email profile', id_token: jwt(claims) });
      }
      if (u.pathname === '/_last') return send(res, 200, last || {});
      return send(res, 404, { message: 'not found' });
    } catch (e) { return send(res, 500, { message: String(e) }); }
  });
  return new Promise((ok) => server.listen(Number(port), '127.0.0.1', () => ok(server)));
}

// Run on its own: node test/fake-google.mjs 8798 (test/run.mjs does this).
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url && process.argv[2]) startFakeGoogle(process.argv[2]);
