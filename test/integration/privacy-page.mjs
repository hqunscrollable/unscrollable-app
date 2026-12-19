// Public privacy policy page (t54): https://unscrollable.studio/privacy. No sign-in, no scripts, no tracking.
import { ok, done, B } from '../helpers.mjs';
let r = await fetch(B + '/privacy', { redirect: 'manual' }); const html = await r.text();
ok('the page opens with no sign-in and no redirect', r.status === 200, r.status);
ok('it is an HTML page', /text\/html/.test(r.headers.get('content-type') || ''), r.headers.get('content-type'));
ok('it is the privacy policy', /<h1[^>]*>Privacy policy<\/h1>/i.test(html) && /Cloudflare/.test(html) && /Resend/.test(html) && /Your rights/.test(html));
ok('LinkedIn sign-in line (1.9.3): only the member id is kept', /link LinkedIn to sign in:<\/strong> we keep your LinkedIn member id, nothing else\./.test(html));
ok('launch list line (site 1.0.0): email only, used only for the launch', /<strong>Launch list, only if you join it on unscrollable\.studio:<\/strong> your email address, used only to tell you when we launch\./.test(html));
ok('launch list emails are deleted within 3 months of launch', /Launch list emails are deleted within 3 months of the launch/.test(html));
ok('Google Fonts is listed with the processors', /<li>Google Fonts \(the typefaces on our pages\)<\/li>/.test(html));
// 1.9.47.1: the company is the LLC, named once, with its Wyoming address. No founder names, no personal phone, no old address.
const who = (html.match(/<h2>Who we are<\/h2>\s*<p>([\s\S]*?)<\/p>/) || [])[1] || '';
ok('who we are names the LLC and says it is a Wyoming company', /Unscrollable LLC/.test(who) && /Wyoming/.test(who), who);
ok('who we are has the Wyoming address', /1309 Coffeen Avenue STE 1200, Sheridan, Wyoming 82801, USA/.test(who), who);
ok('who we are keeps the contact email', /mailto:tabish@unscrollable\.studio/.test(who), who);
ok('no person is named as the owner, no personal phone, no old address anywhere', !/Tabish|Mehak|Ali Hamza/.test(html) && !/\+92|tel:/.test(html) && !/Lahore|Pakistan|Rex Market/.test(html));
ok('the intro uses the company name', /<p class="lead">Unscrollable LLC \("we", "us"\)/.test(html));
ok('the last updated date is the day of this change', /Last updated: 19 December 2026/.test(html));
// 1.9.47.3: the policy matches what we ask LinkedIn for (analytics, posting an approved post, tagging).
ok('it no longer says we never post for you', !/we do not post on LinkedIn for you through the connection/.test(html));
ok('it says we publish only a post you approved, nothing else', /publish[^.]*(only|just)[^.]*(post|posts)[^.]*(you (have )?approved)/i.test(html) || /only (a )?posts? (that )?you (have )?approved/i.test(html));
ok('it says we never send messages or connection requests for you', /never send messages or connection requests for you/.test(html));
ok('it says we do not read your private messages', /do not read your private messages/.test(html));
ok('the LinkedIn data line covers the audience details of your posts', /audience details/.test(html));
ok('tagging is explained: only people and companies you chose', /tag only the people and companies you chose/.test(html));
ok('why we use it lists publishing the posts you approved', /To publish the posts you approved to your LinkedIn profile, when you have connected it and asked us to\./.test(html));
ok('last updated is today', /Last updated: 19 December 2026/.test(html));
ok('no scripts on the page', !/<script/i.test(html));
ok('nothing loads from another site (no tracking, no web fonts)', !/(src|href)=["']https?:\/\/(?!unscrollable\.studio)/i.test(html.replace(/href="mailto:[^"]*"/g, '')));
ok('security headers are set', r.headers.get('x-content-type-options') === 'nosniff' && /frame-ancestors 'none'/.test(r.headers.get('content-security-policy') || '') && r.headers.get('referrer-policy') === 'no-referrer');
ok('works on a phone (viewport tag)', /<meta name="viewport" content="width=device-width, initial-scale=1">/.test(html));
r = await fetch(B + '/privacy/', { redirect: 'manual' }); ok('a trailing slash also works', r.status === 200, r.status);
for (const m of ['POST', 'PUT', 'DELETE']) { r = await fetch(B + '/privacy', { method: m, redirect: 'manual' }); ok(m + ' on the page is refused', r.status === 405 || r.status === 404, r.status); }
r = await fetch(B + '/privacy-old', { redirect: 'manual' }); ok('other root paths stay not found (the root site is untouched)', r.status === 404, r.status);
r = await fetch(B + '/privacy?x=<script>alert(1)</script>', { redirect: 'manual' }); const h2 = await r.text(); ok('a query string is never echoed into the page', !h2.includes('alert(1)'));
done('privacy page');
