// 1.9.4: Publish now. Pure decisions and the LinkedIn post body.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LI_VERSION, CLAIM_MINUTES, littleText, publishTarget, publishProblem, postBody, postLink, readUpload, readPostId } from '../../src/publish.js';

const NOW = Date.parse('2026-11-28T10:00:00Z');
const conn = { member_id: 'abc123', name: 'Katarzyna S', expires_at: '2027-01-20T00:00:00Z', scope: 'openid,profile,email,w_member_social' };
const post = { id: 'p1', status: 'approved', version: 3, approved_version: 3, body: 'Hello', client_id: 'c1', for_founder: null, owner: 'Tabish', li_started_at: null, li_unsure: 0 };

test('LinkedIn API version is a fixed month, and a claim lasts 10 minutes', () => {
  assert.match(LI_VERSION, /^20\d{4}$/);
  assert.equal(CLAIM_MINUTES, 10);
});

test('littleText escapes the characters LinkedIn treats as markup', () => {
  assert.equal(littleText('Plain words, no marks.'), 'Plain words, no marks.');
  assert.equal(littleText('a (b) [c] {d} <e> @f |g| ~h* _i_ \\j'), 'a \\(b\\) \\[c\\] \\{d\\} \\<e\\> \\@f \\|g\\| \\~h\\* \\_i\\_ \\\\j');
});
test('littleText keeps hashtags clickable', () => {
  assert.equal(littleText('Read this #hiring now'), 'Read this {hashtag|\\#|hiring} now');
  assert.equal(littleText('#Remote_work.'), '{hashtag|\\#|Remote\\_work}.');
  assert.equal(littleText('Zażółć #gęślą'), 'Zażółć {hashtag|\\#|gęślą}');
});
test('littleText leaves a lone or glued # as plain text', () => {
  assert.equal(littleText('Item # 4'), 'Item \\# 4');
  assert.equal(littleText('C#'), 'C\\#');
  assert.equal(littleText('page#top'), 'page\\#top');
});
test('littleText keeps line breaks and emoji', () => {
  assert.equal(littleText('Line one\n\nLine two 🚀'), 'Line one\n\nLine two 🚀');
});

test('publishTarget: a client post goes to the client, our own post to the founder it is for', () => {
  assert.deepEqual(publishTarget(post), { kind: 'client', id: 'c1' });
  assert.deepEqual(publishTarget({ ...post, client_id: null, for_founder: 'Ali', owner: 'Tabish' }), { kind: 'founder', name: 'Ali' });
  assert.deepEqual(publishTarget({ ...post, client_id: null, for_founder: null, owner: 'Mehak' }), { kind: 'founder', name: 'Mehak' });
});

const ok = (over = {}) => publishProblem({ post, conn, images: [], pdfs: [], now: NOW, ...over });
test('publishProblem: an approved post with a live connection may go', () => {
  assert.equal(ok(), null);
  assert.equal(ok({ post: { ...post, status: 'scheduled' } }), null);
});
test('publishProblem: only approved or scheduled posts', () => {
  for (const s of ['draft', 'review', 'feedback']) assert.equal(ok({ post: { ...post, status: s } }), 'Only an approved post can go out.');
  assert.equal(ok({ post: { ...post, status: 'published' } }), 'This post is already live.');
});
test('publishProblem: the approved draft must be the current draft', () => {
  assert.equal(ok({ post: { ...post, approved_version: 2 } }), 'This draft has not been approved yet.');
  assert.equal(ok({ post: { ...post, approved_version: null } }), 'This draft has not been approved yet.');
});
test('publishProblem: one go at a time, and an unsure last try blocks until checked', () => {
  assert.equal(ok({ post: { ...post, li_started_at: '2026-11-28T09:55:00Z' } }), 'This post is already going out. Wait a minute.');
  assert.equal(ok({ post: { ...post, li_started_at: '2026-11-28T09:45:00Z' } }), null);
  assert.equal(ok({ post: { ...post, li_unsure: 1 } }), 'We could not tell if the last try went out. Check LinkedIn first.');
  assert.equal(ok({ post: { ...post, li_unsure: 1 }, retryUnsure: true }), null);
});
test('publishProblem: the connection must exist, be live and allow posting', () => {
  assert.equal(ok({ conn: null }), 'This LinkedIn is not connected.');
  assert.equal(ok({ conn: { ...conn, expires_at: '2026-11-28T09:00:00Z' } }), 'This LinkedIn connection ran out. Connect again.');
  assert.equal(ok({ conn: { ...conn, scope: 'openid,profile,email' } }), 'This LinkedIn was linked for sign-in only. Press Connect again to allow posting.');
});
test('publishProblem: text and files LinkedIn will take', () => {
  assert.equal(ok({ post: { ...post, body: '   ' } }), 'There is nothing to post.');
  assert.equal(ok({ post: { ...post, body: '' }, images: [{}] }), null);
  assert.equal(ok({ post: { ...post, body: 'x'.repeat(3001) } }), 'LinkedIn takes up to 3,000 characters.');
  assert.equal(ok({ images: new Array(21).fill({}) }), 'LinkedIn takes up to 20 images in one post.');
  assert.equal(ok({ images: [{}], pdfs: [{}] }), 'A post can have images or one PDF, not both.');
  assert.equal(ok({ pdfs: [{}, {}] }), 'A post can have one PDF.');
});

const author = 'urn:li:person:abc123';
test('postBody: text only', () => {
  const b = postBody({ author, text: 'Hi (all)' });
  assert.deepEqual(b, { author, commentary: 'Hi \\(all\\)', visibility: 'PUBLIC', distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] }, lifecycleState: 'PUBLISHED', isReshareDisabledByAuthor: false });
});
test('postBody: one image, many images, one PDF', () => {
  assert.deepEqual(postBody({ author, text: 'a', images: [{ urn: 'urn:li:image:A1', alt: 'one' }] }).content, { media: { id: 'urn:li:image:A1', altText: 'one' } });
  assert.deepEqual(postBody({ author, text: 'a', images: [{ urn: 'urn:li:image:A1', alt: 'one' }, { urn: 'urn:li:image:B2', alt: '' }] }).content,
    { multiImage: { images: [{ id: 'urn:li:image:A1', altText: 'one' }, { id: 'urn:li:image:B2', altText: '' }] } });
  assert.deepEqual(postBody({ author, text: 'a', doc: { urn: 'urn:li:document:D9', title: 'Guide.pdf' } }).content, { media: { id: 'urn:li:document:D9', title: 'Guide.pdf' } });
});
test('postLink: only a real LinkedIn post id makes a link', () => {
  assert.equal(postLink('urn:li:share:7134567890'), 'https://www.linkedin.com/feed/update/urn:li:share:7134567890/');
  assert.equal(postLink('urn:li:ugcPost:7134567890'), 'https://www.linkedin.com/feed/update/urn:li:ugcPost:7134567890/');
  for (const bad of ['', null, 'urn:li:share:abc', 'urn:li:share:1/../../x', 'javascript:alert(1)', 'urn:li:person:1']) assert.equal(postLink(bad), null, String(bad));
});
test('readPostId: the new post id comes from the answer headers', () => {
  assert.equal(readPostId(new Headers({ 'x-restli-id': 'urn:li:share:123' })), 'urn:li:share:123');
  assert.equal(readPostId(new Headers({ 'x-linkedin-id': 'urn:li:ugcPost:456' })), 'urn:li:ugcPost:456');
  assert.equal(readPostId(new Headers({ 'x-restli-id': 'urn%3Ali%3Ashare%3A789' })), 'urn:li:share:789');
  assert.equal(readPostId(new Headers({})), null);
  assert.equal(readPostId(new Headers({ 'x-restli-id': 'nope' })), null);
});
test('readUpload: an upload address only on LinkedIn (or the test API), and a real file id', () => {
  const api = 'https://api.linkedin.com/rest';
  assert.deepEqual(readUpload({ value: { uploadUrl: 'https://www.linkedin.com/dms-uploads/abc?x=1', image: 'urn:li:image:C4D' } }, api), { uploadUrl: 'https://www.linkedin.com/dms-uploads/abc?x=1', urn: 'urn:li:image:C4D' });
  assert.deepEqual(readUpload({ value: { uploadUrl: 'https://api.linkedin.com/mediaUpload/x', document: 'urn:li:document:D5' } }, api), { uploadUrl: 'https://api.linkedin.com/mediaUpload/x', urn: 'urn:li:document:D5' });
  assert.deepEqual(readUpload({ value: { uploadUrl: 'http://127.0.0.1:8796/upload/1', image: 'urn:li:image:T1' } }, 'http://127.0.0.1:8796/rest'), { uploadUrl: 'http://127.0.0.1:8796/upload/1', urn: 'urn:li:image:T1' });
  for (const v of [null, {}, { value: {} },
    { value: { uploadUrl: 'https://evil.example/x', image: 'urn:li:image:A' } },
    { value: { uploadUrl: 'http://www.linkedin.com/x', image: 'urn:li:image:A' } },
    { value: { uploadUrl: 'https://linkedin.com.evil.example/x', image: 'urn:li:image:A' } },
    { value: { uploadUrl: 'http://169.254.169.254/latest', image: 'urn:li:image:A' } },
    { value: { uploadUrl: 'https://www.linkedin.com/x', image: 'urn:li:person:A' } },
    { value: { uploadUrl: 'https://www.linkedin.com/x', image: 'urn:li:image:A/../b' } }]) {
    assert.equal(readUpload(v, api), null, JSON.stringify(v));
  }
});

// 1.9.9: styled Unicode letters from the formatting bar go to LinkedIn exactly as typed; only LinkedIn's reserved characters are escaped.
test('styled letters and lists pass through littleText untouched', () => {
  const t = '𝗕𝗼𝗹𝗱 and 𝘪𝘵𝘢𝘭𝘪𝘤 a̲b̶\n• one\n1. two';
  assert.equal(littleText(t), t);
  assert.equal(littleText('𝗛𝗶 (x)'), '𝗛𝗶 '+String.fromCharCode(92)+'(x'+String.fromCharCode(92)+')');
});
