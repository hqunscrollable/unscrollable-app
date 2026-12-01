// A small fake LinkedIn for npm test (1.9.3). npm test never talks to the real LinkedIn.
// It plays the four LinkedIn addresses the app uses: authorize, token, userinfo, revoke.
// Test-only extras on /authorize: sub, name and mode (deny, tokenfail, tokenjunk, notjson, userinfo500, userjunk, slow, short).
// Test-only peeks: /_last (the last authorize request), /_revoked?sub=, /_issued?sub=, /_posts?sub=, /_uploads?sub=.
// 1.9.4 adds the posting API: /rest/images and /rest/documents (initializeUpload), PUT /upload/:id, POST /rest/posts.
// Posting modes come from the member id (sub): it contains postfail, drop, uploadfail, badupload or expired.
// 1.9.17 adds comments: POST /rest/socialActions/<post urn>/comments, peek /_comments?sub=. Modes: commentblocked, commentthrottle, commentfail, commentlost.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const FAKE_CLIENT_ID = 'test-client-id', FAKE_CLIENT_SECRET = 'test-client-secret-not-real';

export function startFakeLinkedIn(port) {
  const codes = new Map(), tokens = new Map(), revoked = [];
  let last = null, seq = 7134000000;
  const uploads = new Map(), posts = [], comments = [];
  const send = (res, status, body, type = 'application/json') => { res.writeHead(status, { 'content-type': type }); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
  const bytes = (req) => new Promise((ok) => { const b = []; req.on('data', (c) => b.push(c)); req.on('end', () => ok(Buffer.concat(b))); });
  const bearer = (req) => { const t = (req.headers.authorization || '').replace(/^Bearer /, ''); const c = tokens.get(t); return c ? { ...c, token: t } : null; };
  const restOk = (req) => /^20\d{4}$/.test(req.headers['linkedin-version'] || '') && req.headers['x-restli-protocol-version'] === '2.0.0';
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
      // ---- posting (1.9.4)
      const up = u.pathname.match(/^\/rest\/(images|documents)$/);
      if (up && req.method === 'POST') {
        const c = bearer(req); if (!c || c.sub.includes('expired')) return send(res, 401, { message: 'Invalid access token' });
        if (!restOk(req) || u.searchParams.get('action') !== 'initializeUpload') return send(res, 400, { message: 'bad request' });
        const j = JSON.parse((await bytes(req)).toString() || '{}');
        if (!j.initializeUploadRequest || j.initializeUploadRequest.owner !== 'urn:li:person:' + c.sub) return send(res, 403, { message: 'not your member' });
        if (c.sub.includes('uploadfail')) return send(res, 500, { message: 'upload broke for ' + c.token });
        const kind = up[1] === 'images' ? 'image' : 'document', fid = 'F' + randomBytes(6).toString('hex');
        uploads.set(fid, { sub: c.sub, kind, size: 0, done: false });
        const at = c.sub.includes('badupload') ? 'https://evil.example/steal/' + fid : 'http://127.0.0.1:' + port + '/upload/' + fid;
        return send(res, 200, { value: { uploadUrl: at, [kind]: 'urn:li:' + kind + ':' + fid, uploadUrlExpiresAt: Date.now() + 3600e3 } });
      }
      const put = u.pathname.match(/^\/upload\/(F[0-9a-f]{12})$/);
      if (put && req.method === 'PUT') {
        const c = bearer(req), f = uploads.get(put[1]);
        if (!c || !f || f.sub !== c.sub) return send(res, 401, { message: 'no' });
        f.size = (await bytes(req)).length; f.done = true; f.type = req.headers['content-type'] || '';
        return send(res, 201, '');
      }
      if (u.pathname === '/rest/posts' && req.method === 'POST') {
        const c = bearer(req); if (!c || c.sub.includes('expired')) return send(res, 401, { message: 'Invalid access token' });
        if (!restOk(req)) return send(res, 400, { message: 'bad headers' });
        const j = JSON.parse((await bytes(req)).toString() || '{}');
        if (j.author !== 'urn:li:person:' + c.sub) return send(res, 403, { message: 'author is not you' });
        if (c.sub.includes('drop')) { posts.push({ sub: c.sub, commentary: j.commentary, content: j.content || null, urn: 'dropped' }); req.socket.destroy(); return; }
        if (c.sub.includes('postfail')) return send(res, 422, { message: 'Content is a duplicate (seen with ' + c.token + ')' });
        const media = j.content ? (j.content.media ? [j.content.media.id] : j.content.multiImage ? j.content.multiImage.images.map((i) => i.id) : ['?']) : [];
        for (const m of media) { const f = uploads.get(String(m).split(':').pop()); if (!f || !f.done || f.sub !== c.sub) return send(res, 422, { message: 'media not uploaded: ' + m }); }
        const urn = 'urn:li:share:' + (++seq);
        posts.push({ sub: c.sub, commentary: j.commentary, content: j.content || null, visibility: j.visibility, lifecycleState: j.lifecycleState, urn });
        res.writeHead(201, { 'x-restli-id': urn, 'content-type': 'application/json' }); return res.end('');
      }
      // ---- comments (1.9.17). The member id (sub) picks the mode: commentblocked (403, no permission), commentthrottle (429), commentfail (422), commentlost (the connection drops after the comment is stored).
      const cm = u.pathname.match(/^\/rest\/socialActions\/([^/]+)\/comments$/);
      if (cm && req.method === 'POST') {
        const c = bearer(req); if (!c) return send(res, 401, { message: 'Invalid access token' });
        if (!restOk(req)) return send(res, 400, { message: 'bad headers' });
        if (c.sub.includes('commentblocked')) return send(res, 403, { message: 'Not enough permissions to create a comment' });
        if (c.sub.includes('commentthrottle')) return send(res, 429, { message: 'Comment create throttled: creation rate limit exceeded for member' });
        let j = null; try { j = JSON.parse((await bytes(req)).toString() || '{}'); } catch { return send(res, 400, { message: 'bad json' }); }
        const urn = decodeURIComponent(cm[1]);
        if (!j || j.actor !== 'urn:li:person:' + c.sub) return send(res, 403, { message: 'actor is not you' });
        if (j.object !== urn) return send(res, 400, { message: 'object does not match the post in the address' });
        if (!posts.some((p) => p.urn === urn && p.sub === c.sub)) return send(res, 404, { message: 'post not found' });
        if (!j.message || typeof j.message.text !== 'string' || !j.message.text.trim()) return send(res, 422, { message: 'empty comment' });
        if (c.sub.includes('commentfail')) return send(res, 422, { message: 'Comment rejected (seen with ' + c.token + ')' });
        const cid = String(7200000000000000000n + BigInt(comments.length + 1));
        comments.push({ sub: c.sub, post: urn, text: j.message.text, id: cid });
        if (c.sub.includes('commentlost')) { req.socket.destroy(); return; }
        res.writeHead(201, { 'x-restli-id': cid, 'content-type': 'application/json' }); return res.end('');
      }
      if (u.pathname === '/_comments') return send(res, 200, { comments: comments.filter((x) => x.sub === u.searchParams.get('sub')) });
      if (u.pathname === '/_posts') return send(res, 200, { posts: posts.filter((p) => p.sub === u.searchParams.get('sub')) });
      if (u.pathname === '/_uploads') return send(res, 200, { uploads: [...uploads.values()].filter((f) => f.sub === u.searchParams.get('sub')) });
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
