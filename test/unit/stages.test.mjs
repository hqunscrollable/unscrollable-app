// 1.9.21 Funnel stages: every post can carry one stage, Attract, Nurture or Close. Founders only, never the client.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { STAGES, fldStage } from '../../src/stages.js';

const ctx = { window: {} };
runInNewContext(readFileSync(new URL('../../public/app/js/calview.js', import.meta.url), 'utf8'), ctx);
const K = ctx.window.UNSCal;
const deq = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b);

test('the three stages, in funnel order', () => {
  assert.deepEqual(STAGES, ['attract', 'nurture', 'close']);
  deq(K.STAGES, [['attract', 'Attract'], ['nurture', 'Nurture'], ['close', 'Close']]);
});

test('server: a stage is read only when it is sent', () => {
  assert.deepEqual(fldStage({}), { has: false });
  assert.deepEqual(fldStage({ title: 'x' }), { has: false });
});

test('server: each real stage is kept as it is', () => {
  for (const s of STAGES) assert.deepEqual(fldStage({ stage: s }), { has: true, v: s });
});

test('server: null or empty clears the stage', () => {
  assert.deepEqual(fldStage({ stage: null }), { has: true, v: null });
  assert.deepEqual(fldStage({ stage: '' }), { has: true, v: null });
});

test('server: anything else is refused', () => {
  for (const s of ['Attract', 'ATTRACT', ' attract', 'sell', 'awareness', 1, true, [], {}, ['attract'], '<b>close</b>', 'close; DROP TABLE posts', 'x'.repeat(5000)]) {
    assert.ok(fldStage({ stage: s }).err, 'should refuse ' + JSON.stringify(s).slice(0, 40));
  }
  assert.ok(!('toString' in STAGES) || fldStage({ stage: 'toString' }).err, 'no prototype names');
  assert.ok(fldStage({ stage: '__proto__' }).err);
});

test('calendar: a post dot takes its stage colour', () => {
  assert.equal(K.founderTone({ kind: 'post', who: 'Ali', stage: 'attract' }), 'st-attract');
  assert.equal(K.founderTone({ kind: 'post', who: 'Tabish', stage: 'nurture' }), 'st-nurture');
  assert.equal(K.founderTone({ kind: 'post', client: true, stage: 'close' }), 'st-close');
});

test('calendar: a post with no stage, or a bad one, gets the plain No stage colour', () => {
  assert.equal(K.founderTone({ kind: 'post', who: 'Ali' }), 'st-none');
  assert.equal(K.founderTone({ kind: 'post', who: 'Ali', stage: null }), 'st-none');
  assert.equal(K.founderTone({ kind: 'post', who: 'Ali', stage: 'toString' }), 'st-none');
  assert.equal(K.founderTone({ kind: 'post', who: 'Ali', stage: '<b>x</b>' }), 'st-none');
});

test('calendar: calls, tasks and events stay hollow', () => {
  deq(K.founderDot({ kind: 'post', stage: 'close' }), { hollow: false, tone: 'st-close' });
  deq(K.founderDot({ kind: 'task' }), { hollow: true, tone: 'o-none' });
  deq(K.founderDot({ kind: 'call' }), { hollow: true, tone: 'o-none' });
});

test('stage label: the word, or nothing', () => {
  assert.equal(K.stageLabel('attract'), 'Attract');
  assert.equal(K.stageLabel('close'), 'Close');
  assert.equal(K.stageLabel(null), '');
  assert.equal(K.stageLabel('constructor'), '');
});

test('week mix: counts posts by stage and the ones with none', () => {
  const m = K.weekMix([{ kind: 'post', stage: 'attract' }, { kind: 'post', stage: 'attract' }, { kind: 'post', stage: 'nurture' }, { kind: 'post', stage: 'close' }, { kind: 'post' }, { kind: 'task' }, { kind: 'lead' }, null]);
  deq(m, { total: 5, attract: 2, nurture: 1, close: 1, none: 1 });
});

test('week mix: an empty week is all zeros', () => {
  deq(K.weekMix([]), { total: 0, attract: 0, nurture: 0, close: 0, none: 0 });
  deq(K.weekMix(null), { total: 0, attract: 0, nurture: 0, close: 0, none: 0 });
});

test('week mix: a bad stage counts as none, never as a new key', () => {
  deq(K.weekMix([{ kind: 'post', stage: '__proto__' }, { kind: 'post', stage: 'sell' }]), { total: 2, attract: 0, nurture: 0, close: 0, none: 2 });
});
