// 1.9.23 Sign-in hardening: a two-factor code can only be used once. totpStep says which 30 second step a code belongs to,
// so the server can refuse a code from a step it has already seen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totpNow, totpStep, verifyTotp, newTotpSecret } from '../../src/crypto.js';

const S = newTotpSecret();
const T = 1_800_000_000_000;            // a fixed moment, so the test never crosses a step by luck
const step = Math.floor(T / 30000);

test('the code of this step gives this step', async () => {
  assert.equal(await totpStep(S, await totpNow(S, T), T), step);
});

test('a code from the step before or after still works (clock drift) and says which step it was', async () => {
  assert.equal(await totpStep(S, await totpNow(S, T - 30000), T), step - 1);
  assert.equal(await totpStep(S, await totpNow(S, T + 30000), T), step + 1);
});

test('a code two steps away, a wrong code or junk gives null', async () => {
  assert.equal(await totpStep(S, await totpNow(S, T - 60000), T), null);
  assert.equal(await totpStep(S, await totpNow(S, T + 60000), T), null);
  for (const c of ['000000x', '', null, undefined, 123456, ['123456'], '12345', '1234567', '<b>1</b>']) assert.equal(await totpStep(S, c, T), null, String(c));
});

test('spaces inside the code are fine', async () => {
  const c = await totpNow(S, T);
  assert.equal(await totpStep(S, c.slice(0, 3) + ' ' + c.slice(3), T), step);
});

test('verifyTotp still answers yes or no the same way', async () => {
  assert.equal(await verifyTotp(S, await totpNow(S, T), T), true);
  assert.equal(await verifyTotp(S, await totpNow(S, T - 90000), T), false);
});
