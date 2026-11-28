// 1.9.10: Save to UNS (the Chrome button). The exact time from a LinkedIn post id, cleaning what the button sends, and guessing whose post it is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { timeFromId, cleanSave, guessWhose, isSaveKey } from '../../src/savepost.js';

test('a LinkedIn post id holds the moment it went out', () => {
  assert.equal(timeFromId('7532099869776175105'), '2026-11-27T15:15:48.603Z');   // Tabish, 27 Nov 2026, 8:15 PM Pakistan time
  assert.equal(timeFromId('urn:li:activity:7532099905964732418'), '2026-11-27T15:15:57.231Z');
  assert.equal(timeFromId('12'), null);            // too short to be a post
  assert.equal(timeFromId('abc'), null);
  assert.equal(timeFromId(null), null);
  assert.equal(timeFromId('9' + '9'.repeat(19)), null);   // far in the future: not trusted
});

test('what the button sends is checked and cut to size', () => {
  const ok = cleanSave({ url: 'https://www.linkedin.com/feed/update/urn:li:activity:7532099905964732418/', text: '  Hello <b>world</b>  ', author: 'Tabish Hassan' });
  assert.equal(ok.v.url, 'https://www.linkedin.com/feed/update/urn:li:activity:7532099905964732418/');
  assert.equal(ok.v.text, 'Hello <b>world</b>');   // kept as text, screens escape it
  assert.equal(ok.v.author, 'Tabish Hassan');
  assert.equal(ok.v.at, '2026-11-27T15:15:57.231Z');
  assert.equal(cleanSave({ url: 'https://www.linkedin.com/feed/update/urn:li:activity:7532099905964732418/', text: 'x'.repeat(5000) }).v.text.length, 3000);
  assert.match(cleanSave({ url: 'https://evil.example/urn:li:activity:7532099905964732418' }).err, /LinkedIn/);
  assert.match(cleanSave({ url: 'https://www.linkedin.com/in/someone' }).err, /post/);
  assert.match(cleanSave({ url: 'https://www.linkedin.com/feed/update/urn:li:activity:7532099905964732418/', text: ['x'] }).err, /text/i);
  assert.ok(cleanSave(null).err);
});

test('whose post: the LinkedIn connected to us or a client first, then the name', () => {
  const founders = [{ short: 'Tabish', full: 'Tabish Hassan' }, { short: 'Ali', full: 'Ali Hamza' }, { short: 'Mehak', full: 'Mehak Nisar' }];
  const clients = [{ id: 'c1', name: 'Katarzyna Slezak' }, { id: 'c2', name: 'Acme Ltd' }];
  const linked = [{ owner_kind: 'client', owner_id: 'c2', name: 'Jane Doe' }, { owner_kind: 'user', short: 'Ali', name: 'Ali H.' }];
  assert.equal(JSON.stringify(guessWhose('Tabish Hassan', { founders, clients, linked })), JSON.stringify({ for_founder: 'Tabish' }));
  assert.equal(JSON.stringify(guessWhose('katarzyna slezak', { founders, clients, linked })), JSON.stringify({ client_id: 'c1' }));
  assert.equal(JSON.stringify(guessWhose('Jane Doe', { founders, clients, linked })), JSON.stringify({ client_id: 'c2' }));
  assert.equal(JSON.stringify(guessWhose('Ali H.', { founders, clients, linked })), JSON.stringify({ for_founder: 'Ali' }));
  assert.equal(guessWhose('Someone Else', { founders, clients, linked }), null);
  assert.equal(guessWhose('', { founders, clients, linked }), null);
  assert.equal(guessWhose('Tabish', { founders, clients, linked }), null);   // a first name alone is not enough
});

test('save keys look like uk_ and 64 hex characters', () => {
  assert.equal(isSaveKey('uk_' + 'a'.repeat(64)), true);
  assert.equal(isSaveKey('cl_' + 'a'.repeat(64)), false);
  assert.equal(isSaveKey('uk_' + 'g'.repeat(64)), false);
  assert.equal(isSaveKey(undefined), false);
});
