// UNS Sign (1.9.25): the pure rules for signing links, and the PDF work (reading a PDF, adding the certificate page).
// The PDF output is read back with the real pdf.js, so a page that a viewer cannot open fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  isSignToken, signLinkExpiry, signerState, signerStatus, cleanSignerName, cleanSignerEmail, readSignature, maskEmail,
  isCode, codeSendCheck, SIGN_LINK_DAYS, DOWNLOAD_DAYS, MAX_SIGNERS, CODE_SENDS_PER_HOUR, MAX_SIG_BYTES
} from '../../src/sign.js';
import { pdfInfo, appendCertificate, certificatePages, pdfText, jpegSize } from '../../src/pdfsign.js';

const fx = (f) => new Uint8Array(readFileSync(new URL('../fixtures/' + f, import.meta.url)));
const PDF = fx('sample-agreement.pdf'), SIG = fx('sig.jpg');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const b64 = (b) => Buffer.from(b).toString('base64');
const NOW = Date.parse('2026-12-04T10:00:00Z');

async function readBack(bytes) {
  const lib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await lib.getDocument({ data: bytes.slice(), isEvalSupported: false, verbosity: 0 }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i);
    pages.push((await p.getTextContent()).items.map((x) => x.str).join(' '));
    await p.getOperatorList();   // draws the page in memory: a broken content stream or image fails here
  }
  return { n: doc.numPages, pages };
}

// ---------- links and states ----------
test('a signing token is sg_ and 64 lowercase hex, nothing else', () => {
  assert.ok(isSignToken('sg_' + 'a1'.repeat(32)));
  for (const t of ['sg_' + 'A'.repeat(64), 'pl_' + 'a'.repeat(64), 'sg_' + 'a'.repeat(63), 'sg_' + 'a'.repeat(65), '', null, 5, 'sg_' + 'g'.repeat(64), '../sg_' + 'a'.repeat(64)]) assert.equal(isSignToken(t), false, String(t));
});
test('a signing link lasts 7 days', () => {
  assert.equal(SIGN_LINK_DAYS, 7);
  assert.equal(Date.parse(signLinkExpiry(NOW)) - NOW, 7 * 864e5);
});
test('signer state: void, revoked, expired, open, signed, completed', () => {
  const doc = { status: 'out' }, s = { revoked: 0, signed_at: null, expires_at: new Date(NOW + 3600e3).toISOString() };
  assert.equal(signerState({ doc: null, signer: s, nowMs: NOW }), 'invalid');
  assert.equal(signerState({ doc, signer: null, nowMs: NOW }), 'invalid');
  assert.equal(signerState({ doc, signer: s, nowMs: NOW }), 'open');
  assert.equal(signerState({ doc: { status: 'void' }, signer: s, nowMs: NOW }), 'void');
  assert.equal(signerState({ doc, signer: { ...s, revoked: 1 }, nowMs: NOW }), 'revoked');
  assert.equal(signerState({ doc, signer: { ...s, expires_at: new Date(NOW - 1).toISOString() }, nowMs: NOW }), 'expired');
  assert.equal(signerState({ doc, signer: { ...s, expires_at: 'nonsense' }, nowMs: NOW }), 'expired');
  assert.equal(signerState({ doc, signer: { ...s, signed_at: new Date(NOW).toISOString() }, nowMs: NOW }), 'signed');
  // signed but the link ran out while waiting for the others: still shows signed, read only
  assert.equal(signerState({ doc, signer: { ...s, signed_at: 'x', expires_at: new Date(NOW - 1).toISOString() }, nowMs: NOW }), 'signed');
  const done = { status: 'completed', completed_at: new Date(NOW - 864e5).toISOString() };
  assert.equal(signerState({ doc: done, signer: { ...s, signed_at: 'x', expires_at: new Date(NOW - 1).toISOString() }, nowMs: NOW }), 'completed');
  assert.equal(signerState({ doc: { ...done, completed_at: new Date(NOW - (DOWNLOAD_DAYS + 1) * 864e5).toISOString() }, signer: { ...s, signed_at: 'x' }, nowMs: NOW }), 'expired');
  // a revoked link stays closed even after the document is complete
  assert.equal(signerState({ doc: done, signer: { ...s, signed_at: 'x', revoked: 1 }, nowMs: NOW }), 'revoked');
});
test('signer status for the owner screen: not sent, sent, viewed, signed, link off, link expired', () => {
  const fut = new Date(NOW + 864e5).toISOString(), past = new Date(NOW - 1).toISOString();
  assert.equal(signerStatus({ token_hash: null }, NOW), 'not sent');
  assert.equal(signerStatus({ token_hash: 'h', expires_at: fut, opened: 0 }, NOW), 'sent');
  assert.equal(signerStatus({ token_hash: 'h', expires_at: fut, opened: 2 }, NOW), 'viewed');
  assert.equal(signerStatus({ token_hash: 'h', expires_at: past, opened: 2, signed_at: 'x' }, NOW), 'signed');
  assert.equal(signerStatus({ token_hash: 'h', expires_at: fut, revoked: 1 }, NOW), 'link off');
  assert.equal(signerStatus({ token_hash: 'h', expires_at: past }, NOW), 'link expired');
});

// ---------- inputs ----------
test('signer name: plain text, 2 to 100 characters, has a letter', () => {
  assert.equal(cleanSignerName('  Katarzyna   Slezak '), 'Katarzyna Slezak');
  assert.equal(cleanSignerName('Zoë Ślęzak'), 'Zoë Ślęzak');
  for (const v of ['', ' ', 'a', '12345', null, 5, ['Ann'], { a: 1 }, 'x'.repeat(101), 'Ann\u0000Lee'.replace('\u0000', '\u0007') + '\u0000']) {
    const r = cleanSignerName(v);
    assert.ok(r === null || !/[\u0000-\u001f]/.test(r), String(v));
    if (typeof v !== 'string' || v.trim().length < 2 || !/\p{L}/u.test(v) || v.length > 100) assert.equal(r, null, String(v));
  }
  assert.equal(cleanSignerName('<b>Ann</b>'), '<b>Ann</b>', 'kept as text, shown with textContent');
});
test('signer email: one real looking address, lower case', () => {
  assert.equal(cleanSignerEmail(' Kata@Example.ORG '), 'kata@example.org');
  for (const v of ['', 'x', 'a@b', 'a b@c.de', 'a@b.c', null, 1, ['a@b.co'], 'a@b.co,c@d.co', 'a@b.co\r\nbcc: x@y.co', 'x'.repeat(250) + '@b.co']) assert.equal(cleanSignerEmail(v), null, String(v));
});
test('email is masked on the signer page', () => {
  assert.equal(maskEmail('kataslezak98@gmail.com'), 'k***@gmail.com');
  assert.equal(maskEmail('a@b.co'), 'a***@b.co');
  assert.equal(maskEmail(null), '');
});
test('a one-time code is exactly 6 digits', () => {
  assert.ok(isCode('012345'));
  for (const v of ['12345', '1234567', '12a456', ' 123456', 123456, null, '１２３４５６']) assert.equal(isCode(v), false, String(v));
});
test('code sends: 3 per hour per signer, then wait', () => {
  assert.equal(CODE_SENDS_PER_HOUR, 3);
  let st = { sends: 0, window: null };
  for (let i = 0; i < 3; i++) { const r = codeSendCheck(st, NOW + i); assert.ok(r.ok); st = r; }
  assert.equal(codeSendCheck(st, NOW + 10).ok, false);
  assert.ok(codeSendCheck(st, NOW + 3600e3 + 5).ok, 'a new hour starts again');
});
test('the drawn signature must be a real JPEG of a sensible size', () => {
  const good = readSignature('data:image/jpeg;base64,' + b64(SIG));
  assert.ok(good.bytes && good.w === 600 && good.h === 200, JSON.stringify(good.err));
  for (const v of [null, 5, '', 'data:image/png;base64,' + b64(SIG), 'data:image/jpeg;base64,' + b64(new Uint8Array(500)), 'data:image/jpeg;base64,!!!!', 'data:image/jpeg;base64,' + b64(new Uint8Array(MAX_SIG_BYTES + 10).fill(255)), 'javascript:alert(1)', { a: 1 }])
    assert.ok(readSignature(v).err, String(v).slice(0, 40));
});
test('jpegSize reads width and height from the frame header', () => {
  assert.deepEqual(jpegSize(SIG), { w: 600, h: 200 });
  assert.equal(jpegSize(new Uint8Array([0xff, 0xd8, 0xff])), null);
  assert.equal(jpegSize(new Uint8Array(10)), null);
});
test('at most 6 signers on one document', () => assert.equal(MAX_SIGNERS, 6));

// ---------- PDF ----------
test('pdfInfo reads a Chrome PDF: 2 pages, signable', () => {
  const i = pdfInfo(PDF);
  assert.equal(i.ok, true, i.why);
  assert.equal(i.pages, 2);
});
test('pdfInfo refuses what it cannot sign safely', () => {
  assert.equal(pdfInfo(new TextEncoder().encode('hello world')).why, 'notpdf');
  assert.equal(pdfInfo(PDF.slice(0, 2000)).why, 'broken');
  const s = Buffer.from(PDF).toString('latin1');
  const enc = new Uint8Array(Buffer.from(s.replace(/trailer\s*<</, (m) => m + '/Encrypt 99 0 R '), 'latin1'));
  assert.equal(pdfInfo(enc).why, 'encrypted');
  const xs = '%PDF-1.5\n1 0 obj\n<</Type/XRef/Size 2/W[1 1 1]/Root 2 0 R/Length 0>>\nstream\n\nendstream\nendobj\nstartxref\n9\n%%EOF\n';
  assert.equal(pdfInfo(new TextEncoder().encode(xs)).why, 'xrefstream');
});

const CERT = {
  title: 'Sample agreement (test)', file_name: 'sample-agreement.pdf', doc_id: 'sd_0123456789ab', sha256: sha(PDF), pages: 2,
  completed_at: '2026-12-04T10:05:00.000Z',
  signers: [
    { name: 'Sample Client', typed: 'Zoë Ślęzak', email: 'client@example.org', signed_at: '2026-12-04T10:00:00.000Z', viewed_at: '2026-12-04T09:58:00.000Z', ip: '203.0.113.7', ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', code: true, sig: SIG },
    { name: 'Sample Studio', typed: 'Sam (Studio) \\ Lead', email: 'studio@example.org', signed_at: '2026-12-04T10:05:00.000Z', viewed_at: '2026-12-04T10:04:00.000Z', ip: '198.51.100.2', ua: 'Mozilla/5.0', code: false, sig: SIG }
  ]
};
test('certificate text: plain Latin letters for the built-in PDF font, nothing that breaks a PDF string', () => {
  assert.equal(pdfText('Zoë Ślęzak – “ok”'), 'Zoë Slezak - "ok"');
  assert.equal(pdfText('a\u0000b\nc'), 'a b c');
  assert.equal(pdfText('日本'), '??');
});
test('the final PDF keeps the original bytes untouched and adds the certificate page', async () => {
  const out = appendCertificate(PDF, CERT);
  assert.ok(out.length > PDF.length);
  assert.equal(sha(out.slice(0, PDF.length)), sha(PDF), 'the original document is the first bytes of the final file');
  const rb = await readBack(out);
  assert.equal(rb.n, 3);
  const last = rb.pages[2];
  for (const want of ['Signing certificate', 'Sample agreement (test)', CERT.sha256.slice(0, 32), 'Sample Client', 'client@example.org', '203.0.113.7', '2026-12-04 10:00:00 UTC', 'Zoë Slezak', 'Sam (Studio) \\ Lead', 'Email code checked'])
    assert.ok(last.replace(/\s+/g, ' ').includes(want), 'missing: ' + want + '\n' + last.slice(0, 600));
  assert.ok(rb.pages[0].includes('Sample agreement for tests'), 'page 1 is the original');
});
test('six signers spread over more certificate pages, and the PDF still opens', async () => {
  const many = { ...CERT, signers: Array.from({ length: 6 }, (_, i) => ({ ...CERT.signers[0], name: 'Signer ' + (i + 1), typed: 'Signer ' + (i + 1) })) };
  const pages = certificatePages(many);
  assert.ok(pages.length >= 2);
  const rb = await readBack(appendCertificate(PDF, many));
  assert.equal(rb.n, 2 + pages.length);
  const all = rb.pages.slice(2).join(' ');
  for (let i = 1; i <= 6; i++) assert.ok(all.includes('Signer ' + i), 'Signer ' + i);
  assert.ok(rb.pages[rb.n - 1].includes('Page ' + pages.length + ' of ' + pages.length));
});
test('a PDF that was already signed once can take another certificate (update chain)', async () => {
  const once = appendCertificate(PDF, CERT), twice = appendCertificate(once, CERT);
  assert.equal(pdfInfo(once).pages, 3);
  assert.equal((await readBack(twice)).n, 4);
});
test('appendCertificate refuses a PDF it cannot read', () => {
  assert.throws(() => appendCertificate(new TextEncoder().encode('nope'), CERT));
});
