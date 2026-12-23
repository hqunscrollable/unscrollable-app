// 1.9.10: the Chrome button reads a LinkedIn post. These are its pure parts: post ids, links, which images count, cleaning the text,
// and a check that the button only ever talks to LinkedIn's images and our app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const ctx = { window: {} };
runInNewContext(rd('extension/extract.js'), ctx);
const X = ctx.window.UNSExtract;

test('post ids from every shape LinkedIn uses', () => {
  assert.equal(JSON.stringify(X.postIdFrom('urn:li:activity:7532099905964732418')), JSON.stringify({ kind: 'activity', id: '7532099905964732418' }));
  assert.equal(X.postIdFrom('urn:li:ugcPost:7532099869776175105').kind, 'ugcPost');
  assert.equal(X.postIdFrom('https://www.linkedin.com/posts/tabish_x-activity-7532099905964732418-SJjy').id, '7532099905964732418');
  assert.equal(X.postIdFrom('https://www.linkedin.com/feed/update/urn:li:share:7400000000000000001/').kind, 'share');
  assert.equal(X.postIdFrom('urn:li:member:123'), null);
  assert.equal(X.postIdFrom(null), null);
});

test('the link we save is the plain LinkedIn post link', () => {
  assert.equal(X.postUrl({ kind: 'activity', id: '7532099905964732418' }), 'https://www.linkedin.com/feed/update/urn:li:activity:7532099905964732418/');
});

test('only the post images count, never faces, logos or tracking pixels', () => {
  assert.equal(X.isPostImage('https://media.licdn.com/dms/image/v2/D4D22AQ/feedshare-shrink_800/0/1?e=1&v=beta&t=x'), true);
  assert.equal(X.isPostImage('https://media.licdn.com/dms/image/v2/C4D03AQ/profile-displayphoto-shrink_100_100/0/1'), false);
  assert.equal(X.isPostImage('https://media.licdn.com/dms/image/v2/C4E0BAQ/company-logo_100_100/0/1'), false);
  assert.equal(X.isPostImage('https://evil.example/dms/image/feedshare.png'), false);
  assert.equal(X.isPostImage('http://media.licdn.com/dms/image/feedshare.png'), false);
  assert.equal(X.isPostImage('data:image/png;base64,AAAA'), false);
});

test('the text loses LinkedIn\'s see more and hashtag labels, nothing else', () => {
  assert.equal(X.cleanText('Line one\n\nLine two …see more'), 'Line one\n\nLine two');
  assert.equal(X.cleanText('Hello\nhashtag\n#AI'), 'Hello\n#AI');
  assert.equal(X.cleanText('  <b>keep</b>  '), '<b>keep</b>');
  assert.equal(X.cleanText(null), '');
});

test('the button is wired safely', () => {
  const m = JSON.parse(rd('extension/manifest.json'));
  assert.equal(m.manifest_version, 3);
  assert.deepEqual(m.permissions, ['storage']);
  assert.deepEqual(m.host_permissions.sort(), ['http://localhost/*', 'https://media.licdn.com/*', 'https://unscrollable.studio/*', 'https://www.linkedin.com/*']);
  assert.deepEqual(m.content_scripts[0].matches, ['https://www.linkedin.com/*']);
  const bg = rd('extension/background.js');
  assert.ok(/sender\.id !== chrome\.runtime\.id/.test(bg), 'only our own scripts are heard');
  assert.ok(bg.includes('var IMG_OK = /^https:\\/\\/media\\.licdn\\.com\\//'), 'images only from LinkedIn');
  assert.ok(/credentials: 'omit'/.test(bg), 'no cookies are sent anywhere');
  const content = rd('extension/content.js');
  assert.ok(!/innerHTML|insertAdjacentHTML/.test(content), 'the button builds its parts with DOM calls only');
});

test('the download in the app holds exactly the button files', () => {
  const z = readFileSync(new URL('../../public/app/save-to-uns.zip', import.meta.url));
  for (const f of ['manifest.json', 'page.js', 'extract.js', 'content.js', 'content.css', 'background.js', 'options.html', 'options.js']) {
    const body = Buffer.from(readFileSync(new URL('../../extension/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n'));   // line endings fixed, like the pack script
    assert.ok(z.includes(Buffer.from('save-to-uns/' + f)), f + ' is in the zip');
    assert.ok(z.includes(body), f + ' in the zip is the current one (run node scripts/pack-extension.mjs)');
  }
});

// 1.9.11.1: LinkedIn's new feed (Nov 2026) has no post id in the page. It sits in the card's own data, for example
// "reactionState-urn:li:activity:<id>". page.js reads it there and marks the card, so the button finds every post.
const pctx = { window: {} };
runInNewContext(rd('extension/page.js').replace(/\n\s*start\(\);?\s*\}\)\(\);\s*$/, '\n})();'), pctx);
const P = pctx.window.UNSPage;
test('the post id is picked from LinkedIn\'s own counters first', () => {
  assert.equal(P.pickUrn(['sendButtonVisibility-urn:li:activity:7400000000000000009', 'reactionState-urn:li:activity:7532099905964732418']), 'urn:li:activity:7532099905964732418');
  assert.equal(P.pickUrn(['commentCount-urn:li:ugcPost:7532099869776175105']), 'urn:li:ugcPost:7532099869776175105');
  assert.equal(P.pickUrn(['x', 'dividerVisible-urn:li:activity:7400000000000000009']), 'urn:li:activity:7400000000000000009');   // any post id when no counter
  assert.equal(P.pickUrn(['urn:li:member:123', 'hello']), null);
  assert.equal(P.pickUrn(null), null);
});
test('the new feed is wired in: page.js runs in the page, the button reads its mark, the long text and the author', () => {
  const m = JSON.parse(rd('extension/manifest.json'));
  const main = m.content_scripts.find((c) => c.world === 'MAIN');
  assert.ok(main && main.js.includes('page.js') && main.matches[0] === 'https://www.linkedin.com/*', 'page.js runs in the page');
  const x = rd('extension/extract.js');
  assert.ok(x.includes('data-uns-urn') && x.includes('expandable-text-box'), 'extract.js reads the mark and the new text box');
  assert.ok(/see\s\+\)\?more/.test(x) || x.includes('more$'), 'it opens see more before reading');
});

// 1.9.12: Inspiration from the button. A second button, and a post by someone who is not us or a client goes to Inspiration on its own.
test('the button saves to Inspiration, and strangers go there instead of asking', () => {
  const c = rd('extension/content.js'), bg = rd('extension/background.js');
  assert.ok(c.includes("'inspire'") && c.includes('Inspiration'), 'an Inspiration button');
  assert.ok(bg.includes("'/save/inspiration'") && bg.includes("'/save/inspiration/' + r.id + '/image'"), 'it saves the post and its images to Inspiration');
  assert.ok(/needs_whose\) return call\(s, 'GET', '\/save\/whose'\)\.then\(function \(w\) \{ return inspire\(/.test(bg), 'a stranger\'s post goes to Inspiration');
  assert.ok(!/innerHTML|insertAdjacentHTML/.test(c), 'still DOM calls only');
});

// 1.9.12.2: Tabish asked for Inspiration as a choice in the "whose post" picker too, at the top, so it is always there.
test('the whose-post picker offers Inspiration first', () => {
  const c = rd('extension/content.js');
  const pick = c.slice(c.indexOf('function picker('), c.indexOf('function summary('));
  const firstChoice = pick.indexOf("new Option('Inspiration'"), founders = pick.indexOf('people.founders');
  assert.ok(firstChoice > 0 && firstChoice < founders, 'Inspiration comes before the founders and clients');
  assert.ok(/send\(box, 'inspire', post\)/.test(pick), 'choosing it saves to Inspiration');
  assert.equal(JSON.parse(rd('extension/manifest.json')).version, '1.2.4');
});

// 1.9.27: the button knows the Post analytics page and a person's Activity page, and reads the author's profile link.
test('which LinkedIn page the button is on', () => {
  assert.equal(X.pageKind('https://www.linkedin.com/analytics/post-summary/urn:li:activity:7534591025714061312/'), 'analytics');
  assert.equal(X.pageKind('https://www.linkedin.com/in/katarzyna-slezak/recent-activity/all/'), 'activity');
  assert.equal(X.pageKind('https://www.linkedin.com/in/katarzyna-slezak/recent-activity/shares/'), 'activity');
  assert.equal(X.pageKind('https://www.linkedin.com/feed/'), null);
  assert.equal(X.pageKind('https://www.linkedin.com/in/katarzyna-slezak/'), null);
  assert.equal(X.pageKind('https://evil.example.com/analytics/post-summary/urn:li:activity:7534591025714061312/'), null);
});
test('the post link of an analytics page, and the profile of an activity page', () => {
  assert.equal(X.analyticsPostUrl('https://www.linkedin.com/analytics/post-summary/urn:li:activity:7534591025714061312/'), 'https://www.linkedin.com/feed/update/urn:li:activity:7534591025714061312/');
  assert.equal(X.analyticsPostUrl('https://www.linkedin.com/analytics/post-summary/'), null);
  assert.equal(X.profileOf('https://www.linkedin.com/in/Katarzyna-Slezak/recent-activity/all/'), 'katarzyna-slezak');
  assert.equal(X.profileOf('https://www.linkedin.com/in/katarzyna-slezak?trk=1'), 'katarzyna-slezak');
  assert.equal(X.profileOf('https://www.linkedin.com/company/acme/'), null);
  assert.equal(X.profileOf(null), null);
});
test('Save all on a page never sends a post to Inspiration, and the bars only talk to our own background script', () => {
  const b = rd('extension/background.js');
  const one = b.slice(b.indexOf('function saveOne('), b.indexOf('function save('));
  assert.ok(one.length > 50 && !/inspire\(/.test(one), 'saveOne has no Inspiration fallback');
  assert.ok(/'\/save\/numbers'/.test(b));
  const c = rd('extension/content.js');
  assert.ok(!/fetch\(/.test(c), 'the page script never calls the network itself');
  assert.ok(!/innerHTML/.test(c), 'the page script builds with DOM calls only');
});

// 1.9.27: Tabish, 4 Dec 2026: "never ship anything without icons". The button has its icon in every size Chrome asks for, in the folder and in the zip.
test('the button ships with its icons in every size', () => {
  const m = JSON.parse(rd('extension/manifest.json'));
  const z = readFileSync(new URL('../../public/app/save-to-uns.zip', import.meta.url));
  for (const s of [16, 32, 48, 128]) {
    const p = 'icons/icon-' + s + '.png';
    assert.equal(m.icons && m.icons[s], p, 'manifest icons has ' + s);
    assert.equal(m.action && m.action.default_icon && m.action.default_icon[s], p, 'the toolbar icon has ' + s);
    const png = readFileSync(new URL('../../extension/' + p, import.meta.url));
    assert.equal(png.subarray(1, 4).toString(), 'PNG', p + ' is a PNG');
    assert.equal(png.readUInt32BE(16), s, p + ' is ' + s + ' wide');
    assert.equal(png.readUInt32BE(20), s, p + ' is ' + s + ' high');
    assert.ok(z.includes(Buffer.from('save-to-uns/' + p)) && z.includes(png), p + ' is in the zip, unchanged (run node scripts/pack-extension.mjs)');
  }
});

// 14 Dec 2026: on LinkedIn's new feed the action row is icon-only (aria-labels, no "Like" text), so the buttons fell back to the post's corner
// and sat on top of the menu button, the post text and the comments. The row is now found by label as well as by text.
test('the action row is found by text (old feed) and by aria-label (new feed)', () => {
  assert.equal(X.isLikeButton('Like', ''), true);
  assert.equal(X.isLikeButton('', 'Like'), true);
  assert.equal(X.isLikeButton('2', 'Reaction button state: no reaction'), true);
  assert.equal(X.isLikeButton('', 'Reaction button state: Like'), true);
  assert.equal(X.isRepostButton('Repost', ''), true);
  assert.equal(X.isRepostButton('​', 'Repost'), true);
});
test('comment buttons, menus and other labels are never taken for the action row', () => {
  for (const [t, a] of [['1', 'Comment'], ['', 'Open reactions menu'], ['', 'Reply'], ['', 'Send'], ['Like this comment', 'Like Syed’s comment'], ['', 'Switch to different account'], ['', 'View more options for Syed Mustafa Hassan’s comment'], ['Follow', 'Follow Usama Ashraf'], ['', 'Repost with your thoughts']]) {
    assert.equal(X.isLikeButton(t, a), false, 'like: ' + t + ' / ' + a);
  }
  assert.equal(X.isRepostButton('', 'Reply'), false);
  assert.equal(X.isRepostButton('', 'Repost with your thoughts'), false);
  assert.equal(X.isRepostButton('', 'Report this post'), false);
  assert.equal(X.isLikeButton(undefined, undefined), false);
});
test('without an action row the buttons go to the end of the post on their own line, never over it', () => {
  const css = rd('extension/content.css'), js = rd('extension/content.js');
  assert.ok(/\.uns-save\.inline/.test(css));
  const place = js.slice(js.indexOf('function place('), js.indexOf('/* ---- 1.9.27'));
  assert.ok(!/position\s*=\s*'relative'/.test(place), 'the fallback must not make the post relative and float the buttons in its corner');
  assert.ok(/classList\.add\('inline'\); el\.appendChild\(box\)/.test(place), 'the fallback is the end of the post, inline');
});

test('the Post performance page (one row per post) is its own page kind, and its Load more button is found by its words', () => {
  assert.equal(X.pageKind('https://www.linkedin.com/analytics/post-performance/'), 'performance');
  assert.equal(X.pageKind('https://www.linkedin.com/analytics/post-performance/?timeRange=past_365_days'), 'performance');
  assert.equal(X.pageKind('https://evil.example/analytics/post-performance/'), null);
  assert.equal(X.isLoadMore('Load more'), true); assert.equal(X.isLoadMore('  load more '), true);
  assert.equal(X.isLoadMore('More'), false); assert.equal(X.isLoadMore('Show all posts'), false);
});

// 1.9.37: the bulk numbers button on the Post performance page. The loop and the rows are pure, so they are tested here.
test('Load more is pressed until the table stops growing, 3 presses with nothing new, never more than 60', () => {
  let st = { presses: 0, still: 0, last: -1 };
  let r = X.nextLoad(st, 25, true); assert.equal(r.press, true); st = r.st;
  r = X.nextLoad(st, 50, true); assert.equal(r.press, true); st = r.st;
  r = X.nextLoad(st, 50, true); assert.equal(r.press, true); st = r.st;      // 1 press with nothing new
  r = X.nextLoad(st, 50, true); assert.equal(r.press, true); st = r.st;      // 2
  r = X.nextLoad(st, 50, true); assert.equal(r.press, false);                // 3 with nothing new: stop
  // growth resets the count
  st = { presses: 5, still: 2, last: 50 }; r = X.nextLoad(st, 75, true); assert.equal(r.press, true); assert.equal(r.st.still, 0);
  // no button: stop at once
  assert.equal(X.nextLoad({ presses: 0, still: 0, last: -1 }, 10, false).press, false);
  // a page that never stops growing is cut at 60 presses
  st = { presses: 0, still: 0, last: -1 }; let n = 0, rows = 0;
  while (true) { rows += 25; r = X.nextLoad(st, rows, true); if (!r.press) break; st = r.st; n++; if (n > 200) break; }
  assert.equal(n, 60);
});

test('a table row becomes the post link plus its cells, clipped; a row with no post link is dropped', () => {
  const link = 'https://www.linkedin.com/feed/update/urn:li:activity:7532099905964732418/';
  const r = X.rowFrom(link, ['Post text here', '1,234', 'x'.repeat(100)]);
  assert.equal(r.url, link);
  assert.equal(r.cells[1], '1,234');
  assert.equal(r.cells[2].length, 40);
  assert.equal(X.rowFrom('https://www.linkedin.com/in/someone/', ['a']), null);
  assert.equal(X.rowFrom(null, ['a']), null);
  assert.equal(X.rowFrom(link, null).cells.length, 0);
});

test('rows go to the app 25 at a time, and the answers add up', () => {
  const list = Array.from({ length: 60 }, (_, i) => i);
  const c = X.chunk(list, 25);
  assert.equal(JSON.stringify(c.map((x) => x.length)), '[25,25,10]');
  assert.equal(JSON.stringify(X.chunk([], 25)), '[]');
  const t = X.addUp([{ updated: 20, not_found: 3, not_live: 1, bad: 0, empty: 1 }, { updated: 5, not_found: 0, not_live: 0, bad: 2, empty: 0 }, null, { error: 'x' }]);
  assert.equal(JSON.stringify(t), JSON.stringify({ updated: 25, not_found: 3, not_live: 1, bad: 2, empty: 1, failed: 2 }));
});

test('what the button saw on the page decides video, document or link; pictures are left to the app', () => {
  assert.equal(X.formatOf({ video: true, images: 1 }), 'video');
  assert.equal(X.formatOf({ doc: true }), 'carousel');
  assert.equal(X.formatOf({ images: 3 }), 'carousel');
  assert.equal(X.formatOf({ article: true, images: 0 }), 'link');
  assert.equal(X.formatOf({ article: true, images: 1 }), null);
  assert.equal(X.formatOf({ images: 1 }), null);
  assert.equal(X.formatOf({}), null);
  assert.equal(X.formatOf(null), null);
});

// 1.9.51: save a whole profile or company page to Inspiration in one press
test('the bulk bar also knows a company page', () => {
  assert.equal(X.pageKind('https://www.linkedin.com/company/unscrollable/posts/'), 'company');
  assert.equal(X.pageKind('https://www.linkedin.com/company/unscrollable/posts/?feedView=all'), 'company');
  assert.equal(X.pageKind('https://www.linkedin.com/company/unscrollable/about/'), null);
});
test('on a profile page only that person\'s own posts are taken, not what they shared from others', () => {
  const page = 'https://www.linkedin.com/in/ansh-jain/recent-activity/all/';
  assert.equal(X.byPageOwner({ author_url: 'https://www.linkedin.com/in/ansh-jain/' }, page), true);
  assert.equal(X.byPageOwner({ author_url: 'https://www.linkedin.com/in/someone-else/' }, page), false);
  assert.equal(X.byPageOwner({ author_url: '' }, page), true);
  assert.equal(X.byPageOwner({ author_url: 'https://www.linkedin.com/in/someone-else/' }, 'https://www.linkedin.com/company/x/posts/'), true);
});
test('one press saves the whole page to Inspiration, with the profile link', () => {
  const c = rd('extension/content.js'), bg = rd('extension/background.js');
  assert.ok(c.includes('Save all to Inspiration'), 'the bulk button');
  assert.ok(/type: inspiring \? 'inspire' : 'saveone'/.test(c), 'it uses the Inspiration route');
  assert.ok(/'\/save\/inspiration', \{[^}]*author_url/.test(bg), 'the profile link goes with it');
});
