import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDoorToken, redactPath, postLabel, doorView } from '../../src/door.js';

test('isDoorToken: cd_ plus 64 hex characters only', () => {
  assert.equal(isDoorToken('cd_' + 'a'.repeat(64)), true);
  for (const t of ['', 'cd_', 'cd_' + 'a'.repeat(63), 'cd_' + 'A'.repeat(64), 'pl_' + 'a'.repeat(64), 'cd_' + 'a'.repeat(64) + ' ', null, 5, ['cd_' + 'a'.repeat(64)]]) assert.equal(isDoorToken(t), false, String(t));
});
test('redactPath: link tokens never reach the logs', () => {
  const pl = 'pl_' + 'b'.repeat(64), cd = 'cd_' + 'c'.repeat(64);
  const out = redactPath('/app/api/review/' + pl + '/files/f_1 and /app/c/' + cd);
  assert.ok(!out.includes(pl) && !out.includes(cd));
  assert.ok(out.includes('/app/api/review/pl_[hidden]/files/f_1'));
  assert.equal(redactPath('/app/api/me'), '/app/api/me');
  assert.equal(redactPath(null), '');
});
test('postLabel: first line with words, cut short', () => {
  assert.equal(postLabel('\n\n  Hello there  \nsecond'), 'Hello there');
  assert.equal(postLabel('x'.repeat(200)).length, 80);
  assert.ok(postLabel('x'.repeat(200)).endsWith('...'));
  assert.equal(postLabel(''), 'Untitled post');
  assert.equal(postLabel(null), 'Untitled post');
});

const C = { id: 'c_kat', name: 'Katarzyna', company: 'Hired Abroad', next_checkin: '2026-12-02', pilot_end: '2027-01-15', notes: 'internal note', owner: 'Tabish' };
const P = (o) => ({ client_id: 'c_kat', ref_no: 7, version: 1, body: 'Body', scheduled_date: null, post_time: null, tz: null, url: null, published_at: null, title: 'Internal title', owner: 'Tabish', ...o });
const view = doorView({
  client: C, today: '2026-11-27',
  posts: [
    P({ id: 'p1', status: 'review', version: 2, body: 'Waiting one\nmore', scheduled_date: '2026-12-01', post_time: '09:00', tz: 'Europe/Warsaw' }),
    P({ id: 'p2', status: 'draft', body: 'Still with us' }),
    P({ id: 'p3', status: 'feedback', body: 'Being changed' }),
    P({ id: 'p4', status: 'scheduled', body: 'Going out', scheduled_date: '2026-12-03' }),
    P({ id: 'p5', status: 'approved', body: 'Approved no date' }),
    P({ id: 'p6', status: 'published', body: 'Old live', published_at: '2026-11-01T10:00:00Z', url: 'https://www.linkedin.com/feed/update/1' }),
    P({ id: 'p7', status: 'published', body: 'New live', published_at: '2026-11-20T10:00:00Z' }),
    P({ id: 'px', client_id: 'c_other', status: 'review', body: 'Another client' }),
    P({ id: 'py', client_id: null, status: 'review', body: 'Our own post' })
  ],
  stats: [
    { post_id: 'p6', impressions: 1000, reactions: 20, comments: 10, reposts: 0, profile_views: 5, dms: 1 },
    { post_id: 'px', impressions: 999999, reactions: 1, comments: 1, reposts: 1, profile_views: 1, dms: 1 }
  ],
  events: [
    { id: 'e1', client_id: 'c_kat', visible_to_client: 1, date: '2026-12-05', start_time: '14:00', title: 'Strategy call', kind: 'call' },
    { id: 'e2', client_id: 'c_kat', visible_to_client: 0, date: '2026-12-06', title: 'Internal prep', kind: 'meeting' },
    { id: 'e3', client_id: 'c_other', visible_to_client: 1, date: '2026-12-07', title: 'Other client call', kind: 'call' },
    { id: 'e4', client_id: 'c_kat', visible_to_client: 1, date: '2026-11-01', title: 'Past call', kind: 'call' }
  ]
});

test('doorView: only this client\'s posts, sorted into what needs her and what is with us', () => {
  assert.deepEqual(view.waiting.map((x) => x.id), ['p1']);
  assert.equal(view.waiting[0].label, 'Waiting one');
  assert.equal(view.waiting[0].draft, 2);
  assert.equal(view.waiting[0].ref, 'PO-0007');
  assert.deepEqual(view.with_us.map((x) => x.id).sort(), ['p2', 'p3']);
  assert.deepEqual(view.coming.map((x) => x.id), ['p4', 'p5']);   // dated first
  assert.deepEqual(view.live.map((x) => x.id), ['p7', 'p6']);     // newest first
});
test('doorView: numbers only for her posts', () => {
  assert.equal(view.numbers.impressions, 1000);
  assert.equal(view.numbers.posts, 1);
  assert.equal(view.live.find((x) => x.id === 'p6').numbers.impressions, 1000);
  assert.equal(view.live.find((x) => x.id === 'p7').numbers, null);
});
test('doorView: calendar has her post dates, shared calls, check-in and pilot end, from today on', () => {
  const kinds = view.calendar.map((x) => x.date + ' ' + x.kind);
  assert.deepEqual(kinds, ['2026-12-01 post', '2026-12-02 checkin', '2026-12-03 post', '2026-12-05 call', '2027-01-15 pilot_end']);
  assert.equal(view.calendar[3].label, 'Strategy call');
  assert.equal(view.calendar[3].time, '14:00');
});
test('doorView: nothing internal leaks', () => {
  const raw = JSON.stringify(view);
  for (const bad of ['Internal title', 'internal note', 'Internal prep', 'Another client', 'Our own post', 'Other client call', 'c_other', '"owner"', 'Tabish', '999999']) assert.ok(!raw.includes(bad), bad);
  assert.equal(view.name, 'Katarzyna');
  assert.equal(view.company, 'Hired Abroad');
});

// 1.9.13: her calendar never shows the words of a draft we are still writing; her own idea shows as hers.
test('a draft on her calendar: her idea says so, our unsent edits stay hidden', () => {
  const client = { id: 'c1' };
  const v = doorView({ client, today: '2026-11-29', events: [], stats: [], posts: [
    { id: 'a', client_id: 'c1', status: 'draft', scheduled_date: '2026-12-02', body: 'Her own words here', suggested: 1, version: 1 },
    { id: 'b', client_id: 'c1', status: 'draft', scheduled_date: '2026-12-03', body: 'Our secret edit', suggested: 1, version: 2 },
    { id: 'c', client_id: 'c1', status: 'feedback', scheduled_date: '2026-12-04', body: 'Another unsent edit', version: 3 },
    { id: 'd', client_id: 'c1', status: 'scheduled', scheduled_date: '2026-12-05', body: 'Approved words', version: 2 }] });
  const lab = (id) => v.calendar.find((x) => x.id === id).label;
  assert.match(lab('a'), /^Your idea, we are on it/);
  assert.equal(lab('b'), 'Being written');
  assert.equal(lab('c'), 'Being written');
  assert.ok(!JSON.stringify(v.calendar).includes('secret') && !JSON.stringify(v.calendar).includes('unsent'));
  assert.equal(lab('d'), 'Approved words');
});

test('doorView (1.9.14): the With us list never shows the words of a draft we are writing, only her own idea', () => {
  const v = doorView({
    client: C, today: '2026-11-27', stats: [], events: [],
    posts: [
      P({ id: 'w1', status: 'draft', body: 'SECRET founder words\nline two' }),
      P({ id: 'w2', status: 'feedback', version: 2, body: 'SECRET second draft' }),
      P({ id: 'w3', status: 'draft', suggested: 1, version: 1, body: 'Her own idea about hooks' })
    ]
  });
  const by = (id) => v.with_us.find((x) => x.id === id);
  assert.equal(by('w1').label, 'Being written');
  assert.equal(by('w2').label, 'Being written');
  assert.equal(by('w3').label, 'Your idea, we are on it: Her own idea about hooks');
  assert.ok(!JSON.stringify(v).includes('SECRET'));
});
