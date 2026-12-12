// 1.9.28: approval items on the client door (things that are not posts: an About text, an email signature, an email sequence).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanItemTitle, cleanParts, partsFromJson, afterEdit, canAnswer, canComment, cleanPart, alertTo, itemForDoor, itemsForDoor, filesInParts, ITEM_MAX_PARTS } from '../../src/items.js';

test('a title is one line, required, up to 120 characters', () => {
  assert.deepEqual(cleanItemTitle('  LinkedIn About\ntext '), { v: 'LinkedIn About text' });
  assert.ok(cleanItemTitle('').err);
  assert.ok(cleanItemTitle(42).err);
  assert.equal(cleanItemTitle('x'.repeat(300)).v.length, 120);
  assert.equal(cleanItemTitle('<b>About</b>').v, '<b>About</b>', 'HTML stays text; it is escaped where it is shown');
});

test('parts: a label, text, a file, or both', () => {
  const r = cleanParts([{ label: 'Email 1', text: 'Hello\n\nthere' }, { label: '', file_id: 'cf_0123456789ab' }]);
  assert.deepEqual(r.v, [{ label: 'Email 1', text: 'Hello\n\nthere', file_id: null }, { label: 'Part 2', text: '', file_id: 'cf_0123456789ab' }]);
  assert.ok(cleanParts([]).err, 'at least one part');
  assert.ok(cleanParts('x').err);
  assert.ok(cleanParts([{ label: 'x' }]).err, 'a part with no text and no file');
  assert.ok(cleanParts([{ text: 'a', file_id: '../../etc' }]).err, 'a made-up file id');
  assert.ok(cleanParts([{ text: 'a', file_id: 'pf_0123456789ab' }]).err, 'a post file id is not an item file');
  assert.ok(cleanParts(Array.from({ length: ITEM_MAX_PARTS + 1 }, () => ({ text: 'a' }))).err, 'too many parts');
  assert.ok(cleanParts([{ text: 5 }]).err);
  assert.equal(cleanParts([{ text: 'y'.repeat(20000) }]).v[0].text.length, 10000);
  assert.equal(cleanParts([{ label: 'L'.repeat(200), text: 'a' }]).v[0].label.length, 60);
  assert.equal(cleanParts([{ text: 'a\u0000b\u0007c' }]).v[0].text, 'abc', 'control characters go');
});

test('parts read back from the database never throw', () => {
  assert.deepEqual(partsFromJson('[{"label":"A","text":"b","file_id":null}]'), [{ label: 'A', text: 'b', file_id: null }]);
  assert.deepEqual(partsFromJson('not json'), []);
  assert.deepEqual(partsFromJson(null), []);
  assert.deepEqual(partsFromJson('{"a":1}'), []);
});

test('an edit: a draft changes in place, anything sent becomes a new version waiting on the client', () => {
  assert.deepEqual(afterEdit('draft', 1), { status: 'draft', version: 1, snapshot: false });
  assert.deepEqual(afterEdit('pending', 1), { status: 'pending', version: 2, snapshot: true });
  assert.deepEqual(afterEdit('changes', 2), { status: 'pending', version: 3, snapshot: true });
  assert.deepEqual(afterEdit('approved', 3), { status: 'pending', version: 4, snapshot: true }, 'an approved item is locked: a change is a new version');
});

test('the client answers the whole item, only while it waits, only on the version they saw', () => {
  const it = { status: 'pending', version: 2 };
  assert.equal(canAnswer(it, 2), null);
  assert.match(canAnswer(it, 1), /changed/);
  assert.match(canAnswer({ status: 'approved', version: 2 }, 2), /already approved/);
  assert.match(canAnswer({ status: 'changes', version: 2 }, 2), /not waiting/);
  assert.match(canAnswer({ status: 'draft', version: 1 }, 1), /not waiting/);
  assert.match(canAnswer(it, '2'), /Missing/);
});

test('comments: on a sent item, on one part or the whole item', () => {
  assert.equal(canComment({ status: 'pending' }), true);
  assert.equal(canComment({ status: 'approved' }), true);
  assert.equal(canComment({ status: 'changes' }), true);
  assert.equal(canComment({ status: 'draft' }), false);
  assert.deepEqual(cleanPart(null, 3), { v: null });
  assert.deepEqual(cleanPart(undefined, 3), { v: null });
  assert.deepEqual(cleanPart(2, 3), { v: 2 });
  assert.ok(cleanPart(3, 3).err);
  assert.ok(cleanPart(-1, 3).err);
  assert.ok(cleanPart('1', 3).err);
  assert.ok(cleanPart(1.5, 3).err);
});

test('alerts go to the person who added the item and to Tabish, once each, only with an email', () => {
  const users = [
    { id: 'u1', login_id: 'tabish', email: 't@example.com' },
    { id: 'u2', login_id: 'mehak', email: 'm@example.com' },
    { id: 'u3', login_id: 'ali', email: '' }
  ];
  assert.deepEqual(alertTo('u2', users), ['m@example.com', 't@example.com']);
  assert.deepEqual(alertTo('u1', users), ['t@example.com'], 'Tabish added it: one email');
  assert.deepEqual(alertTo('u3', users), ['t@example.com'], 'no email: only Tabish');
  assert.deepEqual(alertTo(null, users), ['t@example.com']);
  assert.deepEqual(alertTo('u2', []), []);
});

test('the client sees sent items only, never drafts, storage keys or who on the team wrote them', () => {
  const rows = [
    { id: 'ci_1', client_id: 'c1', title: 'About', status: 'pending', version: 2, parts: '[{"label":"About","text":"Hi","file_id":null}]', updated_at: '2026-12-04T10:00:00Z', created_by: 'Mehak', created_by_id: 'u2' },
    { id: 'ci_2', client_id: 'c1', title: 'Draft', status: 'draft', version: 1, parts: '[]', updated_at: '2026-12-04T11:00:00Z' },
    { id: 'ci_3', client_id: 'c2', title: 'Other client', status: 'pending', version: 1, parts: '[]', updated_at: '2026-12-04T12:00:00Z' },
    { id: 'ci_4', client_id: 'c1', title: 'Signature', status: 'approved', version: 1, parts: '[]', updated_at: '2026-12-04T09:00:00Z' }
  ];
  const list = itemsForDoor(rows, 'c1');
  assert.deepEqual(list.map((x) => x.id), ['ci_1', 'ci_4'], 'waiting first, then the rest newest first');
  assert.deepEqual(Object.keys(list[0]).sort(), ['id', 'parts', 'status', 'title', 'updated_at', 'version']);
  assert.equal(list[0].parts, 1);
  const one = itemForDoor(rows[0], [{ id: 'cf_0123456789ab', mime: 'image/png', name: 'sig.png', size: 10, r2_key: 'secret' }]);
  assert.equal(JSON.stringify(one).includes('created_by'), false);
  assert.equal(JSON.stringify(one).includes('secret'), false);
  assert.deepEqual(one.parts[0], { label: 'About', text: 'Hi', file: null });
});

test('the files a version uses', () => {
  assert.deepEqual(filesInParts([{ file_id: 'cf_a' }, { file_id: null }, { file_id: 'cf_b' }, { file_id: 'cf_a' }]), ['cf_a', 'cf_b']);
  assert.deepEqual(filesInParts([]), []);
});
import { readFileSync } from 'node:fs';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
test('the client door draws items with DOM calls only and loads them with the door header', () => {
  const src = rd('public/app/door.js'), part = src.slice(src.indexOf('function itemsHomeCard'), src.indexOf('function fail(e)'));
  assert.ok(part.length > 500, 'the item screens exist');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(part), 'no HTML strings');
  assert.ok(/\/door\/items\//.test(part) && /heads\(false\)/.test(part), 'files go with the door header');
});
test('the team card escapes every item title, label, text and comment', () => {
  const src = rd('public/app/js/clients.js'), part = src.slice(src.indexOf('function itemsCard'), src.indexOf('/* end 1.9.28 */'));
  assert.ok(part.length > 500, 'itemsCard exists');
  assert.ok(!/\+ *(it|x|p|c|v|f)\.(title|label|text|name|by_name|change_note|created_by)\b/.test(part), 'every value goes through esc()');
});
test('no em dash in the approval items code', () => {
  for (const p of ['src/items.js', 'public/app/door.js', 'public/app/js/clients.js', 'migrations/0036_client_items.sql']) assert.ok(!rd(p).includes('—'), p);
});

// 1.9.33: telling the client by WhatsApp or email that an item is ready
import { itemMessage, itemMailSubject } from '../../src/items.js';
test('the message to the client names the item and carries the link', () => {
  const m = itemMessage({ client: 'Katarzyna Slezak', title: 'Your offer and the competition', url: 'https://unscrollable.studio/app/' });
  assert.ok(m.startsWith('Hi Katarzyna, '), m);
  assert.ok(m.includes('"Your offer and the competition"'), m);
  assert.ok(m.endsWith('https://unscrollable.studio/app/'), m);
  assert.ok(!/[—–]/.test(m), 'no dashes of the long kind');
  assert.ok(!/kasia/i.test(m));
});
test('the message copes with no name, a long title, new lines and HTML', () => {
  assert.ok(itemMessage({ client: '', title: 'x', url: 'u' }).startsWith('Hi there, '));
  assert.ok(itemMessage({ client: null, title: 'x', url: 'u' }).startsWith('Hi there, '));
  const long = itemMessage({ client: 'A B', title: 'T'.repeat(500), url: 'u' });
  assert.ok(long.length < 400, long.length);
  const nl = itemMessage({ client: 'A', title: 'line one\nline two\u0007', url: 'u' });
  assert.ok(!/[\u0000-\u0008\u000b-\u001f]/.test(nl.split('\n')[0]), 'the first line stays one line');
  assert.equal(itemMessage({ client: 'A', title: '<b>x</b>', url: 'u' }).includes('"<b>x</b>"'), true, 'HTML stays plain text');
});
test('the email subject is one line and short', () => {
  assert.equal(itemMailSubject('Your offer and the competition'), 'Ready for your yes: Your offer and the competition');
  assert.ok(!/[\r\n]/.test(itemMailSubject('a\r\nBcc: evil@example.com')));
  assert.ok(itemMailSubject('x'.repeat(500)).length <= 100);
});

test('the team card shows the tell-the-client block safely: the message is escaped and only a WhatsApp link is used', () => {
  const src = readFileSync(new URL('../../public/app/js/clients.js', import.meta.url), 'utf8');
  assert.ok(src.includes("esc(sh.text)"), 'the message goes through esc()');
  assert.ok(src.includes("sh.whatsapp.indexOf('https://wa.me/?text=') === 0"), 'the WhatsApp link is checked before it is used');
  assert.ok(src.includes('data-act="itmail"') && src.includes('data-act="itmsgcopy"'));
  assert.ok(src.includes('data-act="itnewfile"'), 'the first form has a file button');
  assert.ok(!/[—–]/.test(src.split('1.9.33')[1] || ''), 'no long dashes');
});
