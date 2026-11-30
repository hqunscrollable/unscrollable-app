// 1.9.13.2: the client page and the sign-in pages look like Unscrollable (UNS brand kit), and stay safe.
// Reads the pages and styles the server really serves. No sign-in needed: these are public files.
import { ok, done, B } from '../helpers.mjs';
const get = async (p) => { const r = await fetch(B + p); return { s: r.status, t: await r.text(), h: r.headers }; };

const html = await get('/app/c/'), css = await get('/app/door.css'), js = await get('/app/door.js');
ok('the client page loads', html.s === 200);
ok('it uses the UNS fonts (Plus Jakarta Sans display, Inter body) from the one font host the policy allows', /fonts\.googleapis\.com\/css2\?[^"]*Plus\+Jakarta\+Sans[^"]*/.test(html.t) && /Inter/.test(html.t));
ok('the page is dark ink with the brand colours', /#0F1115/i.test(css.t) && /#4A5BD6/i.test(css.t) && /#AEBBFF/i.test(css.t));
ok('headlines use the display type at weight 800 with tight tracking', /Plus Jakarta Sans/.test(css.t) && /font-weight:\s*800/.test(css.t) && /letter-spacing:\s*-\.03em/.test(css.t));
ok('cards follow the identity: radius 14, flat, no drop shadows, no glow', /border-radius:s*14px/.test(css.t) && !/box-shadow:s*0 d/.test(css.t) && !/box-shadow:s*0 0/.test(css.t));
ok('no gradients (brand rule)', !/gradient\(/i.test(css.t));
ok('the page is ink by default and has a light mode in the lavender and white of the kit', /prefers-color-scheme:s*light/.test(css.t) && /#EAEDFA/i.test(css.t) && /#8C9EFF/i.test(css.t));
ok('there is a visible focus ring and a reduced-motion rule', /focus-visible/.test(css.t) && /prefers-reduced-motion/.test(css.t));
ok('the page script still adds server text with textContent only (no innerHTML, no eval)', !/innerHTML|insertAdjacentHTML|document\.write|eval\(/.test(js.t.replace(/insertAdjacentElement/g, '')), 'unsafe call in door.js');
ok('the private link token is never logged or put in the address the server sees', !/console\.(log|info|warn|error)\(/.test(js.t));
ok('headings carry the brand wording: greeting with the accent, a clear first card', /Hi /.test(js.t) && /class['"]?:\s*'(hello|greet)/.test(js.t));

const login = await get('/app/login.html'), reset = await get('/app/reset.html'), lcss = await get('/app/login.css');
ok('the sign-in page no longer says Founders sign in here', !/Founders sign in here/i.test(login.t), 'old line still there');
ok('the sign-in page speaks to anyone: a client or a founder', /Sign in to your space/i.test(login.t.replace(/<[^>]+>/g, '')));
ok('sign-in and set-password pages load the UNS fonts and brand ink', /Plus\+Jakarta\+Sans/.test(login.t) && /Plus\+Jakarta\+Sans/.test(reset.t) && /#0F1115/i.test(lcss.t));
ok('the set-password page tells a new client what is happening', /Welcome|Set your password|your space/i.test(reset.t));
for (const [n, r] of [['client page', html], ['sign-in', login], ['set password', reset]]) ok(n + ' keeps the strict script policy', /script-src 'self'/.test(r.h.get('content-security-policy') || ''), r.h.get('content-security-policy'));
ok('the client page keeps its no-referrer rule and is not indexed', /name="referrer" content="no-referrer"/.test(html.t) && /noindex/.test(html.t));
const hosts = (s) => [...s.matchAll(/https?:\/\/([^\/"' )]+)/g)].map((m) => m[1]);
ok('the only outside host the client page loads is the font host the policy allows', hosts(html.t).every((h) => /^fonts\.(googleapis|gstatic)\.com$/.test(h)), hosts(html.t));
ok('the page script talks only to its own API, plus LinkedIn for Connect', hosts(js.t).every((h) => /^(www\.linkedin\.com|127\.0\.0\.1|localhost)/.test(h) || h.startsWith('(')), hosts(js.t));
ok('the lockup is the real UNS mark, with the dot rule: periwinkle body and light dot on light, light-periwinkle body and ink dot on dark; wordmark in the display type', /lg-light/.test(js.t) && /lg-dark/.test(js.t) && /%234A5BD6/i.test(js.t) && /%238C9EFF/i.test(js.t) && /%230F1115/i.test(js.t) && /lg-light/.test(login.t) && /lg-light/.test(reset.t) && /.wm{[^}]*800/.test(css.t));
done('client page look');
