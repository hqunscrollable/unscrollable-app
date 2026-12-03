// site 1.0.0: the public launch page at the root of unscrollable.studio.
// Serves the page and its files, and takes launch list signups. Since site 1.1.2 it answers the whole domain except /app and /privacy.
import { cleanSignup, SIGNUP_LIMITS } from './launch.js';

const PAGE_CSP = "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'";
const BASE_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'DENY',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'strict-transport-security': 'max-age=31536000'
};
// Only these files are public. Anything else under /launch is not found.
const FILES = { '/': '/index.html', '/launch/launch.js': '/launch/launch.js', '/launch/countdown.js': '/launch/countdown.js', '/launch/hookline.js': '/launch/hookline.js', '/launch/launch.css': '/launch/launch.css' };   // hookline.js: the hook loader (site 1.1.0)

function withHeaders(res, extra = {}) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries({ ...BASE_HEADERS, ...extra })) out.headers.set(k, v);
  return out;
}
function json(body, status = 200) {
  return withHeaders(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } }));
}
// A fixed, same-site address only, so no link can make this send anyone elsewhere.
const goTo = (to) => withHeaders(new Response(null, { status: 302, headers: { location: to, 'cache-control': 'public, max-age=300' } }));
const plain = (text, status, extra = {}) => withHeaders(new Response(text, { status, headers: { 'content-type': 'text/plain; charset=utf-8', ...extra } }));

async function sha256hex(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const nowIso = () => new Date().toISOString();

async function serveFile(req, env, path) {
  const url = new URL(req.url);
  const res = await env.ASSETS.fetch(new Request(url.origin + FILES[path], { method: req.method }));
  if (res.status !== 200) return plain('Not found', 404);
  return withHeaders(res, { 'content-security-policy': PAGE_CSP, 'cache-control': 'public, max-age=300' });
}

async function signup(req, env) {
  const L = SIGNUP_LIMITS;
  // Only our own page may post here.
  const origin = req.headers.get('origin');
  if (!origin || origin !== new URL(req.url).origin) return json({ error: 'This form only works on unscrollable.studio.' }, 403);
  const type = (req.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') return json({ error: 'Send the form from the page.' }, 415);
  if (Number(req.headers.get('content-length') || 0) > L.maxBody) return json({ error: 'That is too long.' }, 413);
  const buf = await req.arrayBuffer();
  if (buf.byteLength > L.maxBody) return json({ error: 'That is too long.' }, 413);

  // Flood limits: a few tries per address, and a ceiling for everyone together. Every try counts, good or bad.
  const ipHash = (await sha256hex('launch:' + (req.headers.get('cf-connecting-ip') || 'local'))).slice(0, 32);
  const since = new Date(Date.now() - L.perAddressMinutes * 60000).toISOString(), hour = new Date(Date.now() - 3600000).toISOString();
  const [mine, all] = await env.DB.batch([
    env.DB.prepare('SELECT COUNT(*) AS n FROM launch_hits WHERE ip_hash = ? AND at > ?').bind(ipHash, since),
    env.DB.prepare('SELECT COUNT(*) AS n FROM launch_hits WHERE at > ?').bind(hour)
  ]);
  if (mine.results[0].n >= L.perAddress || all.results[0].n >= L.allPerHour) return json({ error: 'Too many tries. Wait a few minutes and try again.' }, 429);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO launch_hits(ip_hash, at) VALUES (?, ?)').bind(ipHash, nowIso()),
    env.DB.prepare('DELETE FROM launch_hits WHERE at < ?').bind(hour)
  ]);

  let body;
  try { body = JSON.parse(new TextDecoder().decode(buf)); } catch { return json({ error: 'Please enter a full email address, like you@company.com.' }, 400); }
  const c = cleanSignup(body);
  if (c.error) return json({ error: c.error }, 400);
  // Same answer for new, already on the list, and bots, so the form never tells anyone who is on the list.
  if (c.email) await env.DB.prepare('INSERT OR IGNORE INTO launch_signups(email, created_at, ip_hash) VALUES (?, ?, ?)').bind(c.email, nowIso(), ipHash).run();
  return json({ ok: true });
}

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    try {
      if (path === '/launch/signup') return req.method === 'POST' ? await signup(req, env) : plain('Method not allowed', 405, { allow: 'POST' });
      if (Object.hasOwn(FILES, path)) return req.method === 'GET' || req.method === 'HEAD' ? await serveFile(req, env, path) : plain('Method not allowed', 405, { allow: 'GET, HEAD' });
      // site 1.1.2: the site now gets every address on the domain except the app's. A shared link with extras opens
      // the page (the page itself ignores the query). Made-up page addresses go home. Files that are not ours stay not found.
      if (req.method !== 'GET' && req.method !== 'HEAD') return plain('Not found', 404);
      if (path === '/privacy') return goTo('/privacy');      // only reached with tags on it: the app has the bare /privacy
      if (path === '/index.html') return goTo('/');
      if (path === '/launch' || path.startsWith('/launch/') || /\.[a-z0-9]{1,8}$/i.test(path)) return plain('Not found', 404);
      return goTo('/');
    } catch (e) {
      console.error('uns-site error', path, String(e && e.message || e));
      return path === '/launch/signup' ? json({ error: 'Something went wrong on our side. Try again in a minute.' }, 500) : plain('Something went wrong', 500);
    }
  }
};
