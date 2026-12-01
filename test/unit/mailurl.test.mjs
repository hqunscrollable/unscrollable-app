// 1.9.16: the mail address can be pointed at a local catcher (RESEND_URL), only with a plain http(s) address. Pure logic plus one local server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { resendUrl, sendMail } from '../../src/mail.js';

test('resendUrl: Resend by default, a local address only when it is http(s)', () => {
  assert.equal(resendUrl({}), 'https://api.resend.com/emails');
  assert.equal(resendUrl({ RESEND_URL: 'http://127.0.0.1:9/mail' }), 'http://127.0.0.1:9/mail');
  assert.equal(resendUrl({ RESEND_URL: 'javascript:alert(1)' }), 'https://api.resend.com/emails');
  assert.equal(resendUrl({ RESEND_URL: 'file:///etc/passwd' }), 'https://api.resend.com/emails');
  assert.equal(resendUrl({ RESEND_URL: 'http://a b' }), 'https://api.resend.com/emails');
});

test('sendMail posts to the local catcher when RESEND_URL is set', async () => {
  let got = null;
  const srv = createServer((req, res) => { let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => { got = { auth: req.headers.authorization, body: JSON.parse(b) }; res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"id":"x"}'); }); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  try {
    await sendMail({ RESEND_API_KEY: 'k', RESEND_URL: 'http://127.0.0.1:' + srv.address().port + '/emails' }, { to: 'a@example.com', subject: 'Hi', text: 'Body' });
    assert.equal(got.auth, 'Bearer k'); assert.deepEqual(got.body.to, ['a@example.com']); assert.equal(got.body.subject, 'Hi');
  } finally { srv.close(); }
});
