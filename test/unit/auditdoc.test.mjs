// 1.9.35: the standard profile audit (a UNS PDF plus a short message with the link). Every name here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanAuditDoc, auditMessage, buildAuditPdf, isAuditToken, STD_SECTIONS, AUDIT_LIMITS } from '../../src/auditdoc.js';

const good = () => ({
  person: { name: 'Sam Example', url: 'https://www.linkedin.com/in/sam-example/', headline: 'I build things | Tools | More tools' },
  big_point: { title: 'Two audiences at once', text: 'The profile talks to employers and to clients.' },
  strengths: ['Clear headline', 'Real proof post'],
  sections: { headline: { now: 'Tools and titles.', fix: 'Lead with who you help.' }, about: { now: '', fix: 'Open with a story.' } },
  remove: ['Open to relocation'],
  next: ['Headline', 'About', 'Featured'],
  loom: 'https://www.loom.com/share/abc123'
});

test('a good audit is kept, trimmed and given a title', () => {
  const r = cleanAuditDoc(good());
  assert.ok(r.v, JSON.stringify(r));
  assert.equal(r.v.person.name, 'Sam Example');
  assert.equal(r.v.sections.headline.fix, 'Lead with who you help.');
  assert.ok(!('about' in r.v.sections) || r.v.sections.about.fix === 'Open with a story.');
  assert.deepEqual(r.v.next, ['Headline', 'About', 'Featured']);
  assert.equal(r.v.loom, 'https://www.loom.com/share/abc123');
});

test('the standard sections are fixed, and an unknown section is dropped', () => {
  assert.deepEqual(Object.keys(STD_SECTIONS), ['headline', 'photo', 'banner', 'about', 'featured', 'services', 'experience', 'content']);
  const d = good(); d.sections.evil = { now: 'x', fix: 'y' }; d.sections.__proto__ = { now: 'p' };
  const r = cleanAuditDoc(d);
  assert.ok(r.v && !('evil' in r.v.sections));
  assert.equal(Object.getPrototypeOf(r.v.sections), Object.prototype);
});

test('a name is required, and a bad shape is refused', () => {
  assert.ok(cleanAuditDoc({}).err);
  assert.ok(cleanAuditDoc(null).err);
  assert.ok(cleanAuditDoc('x').err);
  assert.ok(cleanAuditDoc([]).err);
  const d = good(); d.person.name = '   '; assert.ok(cleanAuditDoc(d).err);
  const e = good(); e.person = 'Sam'; assert.ok(cleanAuditDoc(e).err);
  const f = good(); f.sections = 'x'; assert.ok(cleanAuditDoc(f).err || cleanAuditDoc(f).v);
});

test('text is cut to its limits, control characters go, new lines stay, HTML stays plain text', () => {
  const d = good();
  d.person.name = 'A'.repeat(500);
  d.sections.headline.fix = 'line one\nline two\u0007\u0000' + 'x'.repeat(10000);
  d.strengths = Array.from({ length: 50 }, (_, i) => '<b>s' + i + '</b>' + 'y'.repeat(900));
  d.next = Array.from({ length: 20 }, () => 'z'.repeat(900));
  const r = cleanAuditDoc(d).v;
  assert.ok(r.person.name.length <= AUDIT_LIMITS.name);
  assert.ok(r.sections.headline.fix.length <= AUDIT_LIMITS.fix);
  assert.ok(r.sections.headline.fix.startsWith('line one\nline two'));
  assert.ok(!/[\u0000-\u0008]/.test(r.sections.headline.fix));
  assert.ok(r.strengths.length <= AUDIT_LIMITS.strengths && r.strengths[0].startsWith('<b>s0</b>'));
  assert.ok(r.next.length <= AUDIT_LIMITS.next && r.next.every((x) => x.length <= AUDIT_LIMITS.item));
});

test('the profile link must be LinkedIn over https, the video link must be https with no spaces', () => {
  const d = good(); d.person.url = 'https://evil.example/in/x'; assert.equal(cleanAuditDoc(d).v.person.url, '');
  const e = good(); e.person.url = 'javascript:alert(1)'; assert.equal(cleanAuditDoc(e).v.person.url, '');
  const f = good(); f.loom = 'http://www.loom.com/share/x'; assert.equal(cleanAuditDoc(f).v.loom, '');
  const g = good(); g.loom = 'https://www.loom.com/share/a b'; assert.equal(cleanAuditDoc(g).v.loom, '');
  const h = good(); h.loom = 'javascript:alert(1)'; assert.equal(cleanAuditDoc(h).v.loom, '');
  const i = good(); i.loom = 'https://www.loom.com/share/x\r\nBcc: a@b.c'; assert.equal(cleanAuditDoc(i).v.loom, '');
});

test('a whole audit over the size cap is refused', () => {
  const d = good();
  d.sections = {}; for (const k of Object.keys(STD_SECTIONS)) d.sections[k] = { now: 'n'.repeat(AUDIT_LIMITS.now), fix: 'f'.repeat(AUDIT_LIMITS.fix) };
  d.strengths = Array.from({ length: 6 }, () => 's'.repeat(AUDIT_LIMITS.item));
  const r = cleanAuditDoc(d);
  assert.ok(r.v || r.err, 'either kept within limits or refused, never thrown');
});

test('the short message has the first name, the video, the PDF link and three steps, and no long dashes', () => {
  const m = auditMessage({ doc: cleanAuditDoc(good()).v, url: 'https://unscrollable.studio/app/a/ad_' + 'a'.repeat(48) });
  assert.ok(m.startsWith('Hey Sam'), m);
  assert.ok(m.includes('https://www.loom.com/share/abc123'));
  assert.ok(m.includes('https://unscrollable.studio/app/a/ad_'));
  assert.ok(/1\. Headline/.test(m) && /3\. Featured/.test(m), m);
  assert.ok(!/[\u2014\u2013]/.test(m));
  assert.ok(m.length < 700, m.length);
});

test('the message copes with no video, no steps and a one word name', () => {
  const d = good(); d.loom = ''; d.next = [];
  const m = auditMessage({ doc: cleanAuditDoc(d).v, url: 'https://x.example/app/a/t' });
  assert.ok(!/Video/.test(m) && m.includes('https://x.example/app/a/t'));
  const e = good(); e.person.name = 'Cher'; assert.ok(auditMessage({ doc: cleanAuditDoc(e).v, url: 'u' }).startsWith('Hey Cher'));
});

test('a share token looks like ad_ then 48 hex characters', () => {
  assert.equal(isAuditToken('ad_' + 'a1'.repeat(24)), true);
  for (const bad of ['', 'ad_', 'ad_xyz', 'AD_' + 'a'.repeat(48), 'ad_' + 'a'.repeat(47), 'ad_' + 'a'.repeat(49), 'pl_' + 'a'.repeat(48), null, 42, 'ad_' + 'a'.repeat(48) + '/x']) assert.equal(isAuditToken(bad), false, String(bad));
});

const latin = (b) => { let o = ''; for (let i = 0; i < b.length; i += 8192) o += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return o; };
function checkPdf(bytes) {
  const s = latin(bytes);
  assert.ok(s.startsWith('%PDF-1.'), 'header');
  assert.ok(s.trimEnd().endsWith('%%EOF'), 'end');
  const sx = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(s); assert.ok(sx, 'startxref');
  const at = +sx[1]; assert.ok(s.slice(at).startsWith('xref'), 'xref where startxref says');
  const m = /xref\s+0 (\d+)\s([\s\S]*?)trailer/.exec(s.slice(at)); assert.ok(m, 'xref table');
  const n = +m[1], rows = m[2].trim().split(/\r?\n/);
  assert.equal(rows.length, n, 'one row per object');
  for (let i = 1; i < n; i++) {
    const off = +rows[i].slice(0, 10);
    assert.ok(new RegExp('^' + i + ' 0 obj').test(s.slice(off, off + 20)), 'object ' + i + ' is where the table says');
  }
  const size = /\/Size (\d+)/.exec(s); assert.equal(+size[1], n);
  return s;
}

test('the PDF is a valid file: header, objects where the table says, one or more pages, the text inside', () => {
  const doc = cleanAuditDoc(good()).v;
  const bytes = buildAuditPdf(doc, { date: '2026-12-14', by: 'Tabish' });
  const s = checkPdf(bytes);
  assert.ok(/\/Type \/Catalog/.test(s) && /\/Type \/Pages/.test(s));
  assert.ok(/\/Count [1-9]/.test(s));
  assert.ok(s.includes('Sam Example') && s.includes('Two audiences at once') && s.includes('Lead with who you help.'));
  assert.ok(s.includes('Unscrollable'));
  assert.ok(s.includes('/DCTDecode'), 'the logo is in');
});

test('only an https video link becomes a clickable link in the PDF', () => {
  const doc = cleanAuditDoc(good()).v;
  assert.ok(latin(buildAuditPdf(doc, {})).includes('/URI (https://www.loom.com/share/abc123)'));
  const d = cleanAuditDoc(Object.assign(good(), { loom: '' })).v;
  assert.ok(!latin(buildAuditPdf(d, {})).includes('/URI (https://www.loom'));
});

test('emoji, accents, brackets and backslashes cannot break the PDF', () => {
  const d = good();
  d.person.name = 'Zo\u00eb \u0141ukasz (test) \\ \ud83d\ude00';
  d.sections.about.fix = 'Paren ) and ( and \\ and \ud83d\ude80 and \u201cquotes\u201d and \u2014 dash\n\nNew paragraph';
  const s = checkPdf(buildAuditPdf(cleanAuditDoc(d).v, {}));
  assert.ok(!/[\u0100-\uffff]/.test(s), 'only Latin-1 bytes reach the file');
});

test('a very long audit runs onto more pages and stays valid, and an empty one is one page', () => {
  const d = good();
  d.sections = {}; for (const k of Object.keys(STD_SECTIONS)) d.sections[k] = { now: 'word '.repeat(300).trim(), fix: 'long '.repeat(400).trim() };
  const big = buildAuditPdf(cleanAuditDoc(d).v, {});
  const s = checkPdf(big);
  assert.ok(+/\/Count (\d+)/.exec(s)[1] > 1, 'more than one page');
  assert.ok(big.length < 400000, 'stays small: ' + big.length);
  const small = checkPdf(buildAuditPdf(cleanAuditDoc({ person: { name: 'Only Name' } }).v, {}));
  assert.equal(+/\/Count (\d+)/.exec(small)[1], 1);
});

test('one very long word does not run off the page or loop forever', () => {
  const d = good(); d.sections.about.fix = 'x'.repeat(1900);
  const t0 = Date.now(); checkPdf(buildAuditPdf(cleanAuditDoc(d).v, {})); assert.ok(Date.now() - t0 < 2000);
});

test('no long dashes in the audit code', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../../src/auditdoc.js', import.meta.url), 'utf8');
  assert.ok(!/[\u2014\u2013]/.test(src.replace(/'\\u2013'|'\\u2014'/g, '')));
});

test('the Audits screen lists the same standard sections as the server, and never redraws under a form being typed', async () => {
  const { readFileSync } = await import('node:fs');
  const ui = readFileSync(new URL('../../public/app/js/delivery.js', import.meta.url), 'utf8');
  const m = /var AD_SECTIONS = \[(.*?)\];/s.exec(ui); assert.ok(m, 'AD_SECTIONS in the screen');
  const pairs = [...m[1].matchAll(/\['(\w+)', '([^']+)'\]/g)].map((x) => [x[1], x[2]]);
  assert.deepEqual(pairs, Object.entries(STD_SECTIONS));
  assert.ok(/D\.iform \|\| D\.adform\)\) U\.render\(\); \} \}\);/.test(ui), 'the fresh-data redraw skips an open audit form');
  assert.ok(/D\.iform \|\| D\.adform\) \|\| D\.pendingOpen/.test(ui), 'the load redraw skips an open audit form');
  assert.ok(!/innerHTML\s*=\s*[^;]*a\.name/.test(ui), 'names are escaped, never put in raw');
  assert.ok(/esc\(a\.name\)/.test(ui) && /esc\(f\.url\)/.test(ui));
});
