// 1.9.6: our own posts (Tabish, Ali, Mehak) skip the approval step. Client posts keep it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { canMove, editEffect } from '../../src/delivery.js';
import { publishProblem } from '../../src/publish.js';

const own = { own: true };

test('own posts go from draft straight to scheduled or published', () => {
  assert.equal(canMove('draft', 'scheduled', own), true);
  assert.equal(canMove('draft', 'published', own), true);
  assert.equal(canMove('draft', 'review', own), false);
  assert.equal(canMove('scheduled', 'published', own), true);
  assert.equal(canMove('scheduled', 'draft', own), true);
  assert.equal(canMove('published', 'draft', own), false);
});

test('old own posts stuck in the approval steps can leave them', () => {
  for (const s of ['review', 'feedback', 'approved']) {
    assert.equal(canMove(s, 'scheduled', own), true, s);
    assert.equal(canMove(s, 'published', own), true, s);
    assert.equal(canMove(s, 'draft', own), true, s);
  }
});

test('client posts keep the approval step', () => {
  assert.equal(canMove('draft', 'scheduled'), false);
  assert.equal(canMove('draft', 'published'), false);
  assert.equal(canMove('draft', 'review'), true);
  assert.equal(canMove('draft', 'scheduled', { own: false }), false);
});

test('editing a scheduled own post keeps it scheduled; a client post goes back to draft', () => {
  assert.deepEqual(editEffect('scheduled', true, own), { allowed: true, status: 'scheduled' });
  assert.deepEqual(editEffect('scheduled', true), { allowed: true, status: 'draft' });
  assert.equal(editEffect('published', true, own).allowed, false);
});

test('Publish now takes an own draft without approval, never a client draft', () => {
  const conn = { expires_at: new Date(Date.now() + 864e5).toISOString(), scope: 'openid w_member_social' };
  const base = { body: 'Hello', version: 2, approved_version: null, li_started_at: null, li_unsure: 0 };
  assert.equal(publishProblem({ post: { ...base, status: 'draft', for_founder: 'Tabish', client_id: null }, conn }), null);
  assert.equal(publishProblem({ post: { ...base, status: 'scheduled', for_founder: 'Ali', client_id: null }, conn }), null);
  assert.match(publishProblem({ post: { ...base, status: 'draft', client_id: 'c1' }, conn }), /approved/);
  assert.match(publishProblem({ post: { ...base, status: 'approved', client_id: 'c1' }, conn }), /not been approved/);
  assert.equal(publishProblem({ post: { ...base, status: 'published', for_founder: 'Tabish' }, conn }), 'This post is already live.');
});
