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
  for (const f of ['manifest.json', 'extract.js', 'content.js', 'content.css', 'background.js', 'options.html', 'options.js']) {
    const body = Buffer.from(readFileSync(new URL('../../extension/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n'));   // line endings fixed, like the pack script
    assert.ok(z.includes(Buffer.from('save-to-uns/' + f)), f + ' is in the zip');
    assert.ok(z.includes(body), f + ' in the zip is the current one (run node scripts/pack-extension.mjs)');
  }
});
