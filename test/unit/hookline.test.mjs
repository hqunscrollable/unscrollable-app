// site 1.1.0: the hook loader on the launch page. A line swings down, clips into the hook in the UNS lockup, lowers it,
// catches the bottom edge of the loading screen in the bend and lifts it away. Pure timeline and physics, tested on many screens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { valuesAt, makeSwing, frame, lockupScale, INTRO_AT, END, AY } from '../../site/public/launch/hookline.js';

// Screens to try: small and normal phones, a tablet each way, a laptop, a wide monitor.
const SCREENS = [[320, 568], [375, 812], [430, 932], [768, 1024], [1024, 768], [1440, 900], [1920, 1080], [2560, 1440]];
// Where the eye of the hook in the lockup sits: the lockup is centred, so for a test a plausible spot is enough.
const env = (W, H) => { const MS = lockupScale(W, H); return { W, H, MS, MX: W / 2 - 80 * MS, MY: H / 2 - 18 * MS }; };
// Run the whole loader at a frame rate and collect what each frame shows.
function run(E, fps = 60) {
  const P = makeSwing(), out = [];
  for (let t = 0; t <= END + 0.5; t += 1 / fps) out.push({ t, ...frame(valuesAt(t), P, E, t) });
  return out;
}
const at = (frames, t) => frames.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));

test('the timeline: the clip arrives, the hook is held, lowered, tucked, caught, lifted; the page opens after', () => {
  assert.equal(valuesAt(0).show, 0);
  assert.equal(valuesAt(3.0).att, 0);
  assert.equal(valuesAt(3.3).att, 1);
  assert.equal(valuesAt(6.2).tuck, 0);
  assert.equal(valuesAt(6.4).tuck, 1);
  assert.equal(valuesAt(5).lift, 0);
  assert.equal(valuesAt(END).lift, 1);
  assert.ok(INTRO_AT > 7.4 && INTRO_AT < END);
  for (const k of Object.keys(valuesAt(5))) assert.ok(valuesAt(-1)[k] >= 0 && valuesAt(99)[k] <= 1, k);
});

test('the lockup is sized for the screen: never tiny on a phone, never huge on a big monitor', () => {
  for (const [W, H] of SCREENS) { const s = lockupScale(W, H); assert.ok(s >= 0.76 && s <= 1.25, W + 'x' + H + ' ' + s); }
  assert.ok(lockupScale(320, 568) < lockupScale(1920, 1080));
});

for (const [W, H] of SCREENS) {
  test('on a ' + W + ' x ' + H + ' screen the move makes sense from start to end', () => {
    const E = env(W, H), F = run(E);
    for (const f of F) {
      for (const v of [f.ex, f.ey, f.sheetY, f.L]) assert.ok(Number.isFinite(v), 'a number at ' + f.t.toFixed(2));
      assert.ok(f.ex > -20 && f.ex < W + 20, 'the line stays on the screen sideways at ' + f.t.toFixed(2) + ': ' + f.ex);
    }
    // the clip touches the top of the eye, right above it, before it clips in
    const c = at(F, 3.1); assert.ok(c.clip.show && Math.abs(c.clip.x - E.MX) < 1.5 && c.clip.y < E.MY && E.MY - c.clip.y < 12 * E.MS + 6, JSON.stringify(c.clip));
    // the hook takes over exactly where the eye was: no jump
    const h = at(F, 3.3); assert.ok(h.hook.show && Math.abs(h.hook.x - E.MX) < 1 && Math.abs(h.hook.y - E.MY) < 1, JSON.stringify(h.hook));
    // at the catch the bottom edge sits in the bend, the line is straight and taut, the point is behind the screen
    const k = at(F, 7.3); assert.ok(k.hook.tucked && Math.abs(k.hook.x - E.MX) < 2 && Math.abs(k.hook.rot) < 1, JSON.stringify(k.hook));
    assert.ok(Math.abs((k.hook.y + 52 * (68 / 82) * E.MS) - (H + k.sheetY)) < 1.5, 'the edge is in the bend: ' + (k.hook.y + 52 * (68 / 82) * E.MS) + ' vs ' + (H + k.sheetY));
    // the screen goes up with the hook and both are fully gone at the end
    const e = F[F.length - 1]; assert.ok(e.gone && !e.hook.show && e.sheetY <= -H && e.points.length === 0, JSON.stringify({ gone: e.gone, sheetY: e.sheetY }));
    // the swing is gentle: never more than a sliver of the screen
    assert.ok(Math.max(...F.filter((f) => f.t > 4 && f.t < 6.3).map((f) => Math.abs(f.ex - E.MX))) < Math.max(40, W * 0.1));
  });
}

test('the same move at 30, 60 and 144 frames a second', () => {
  const E = env(375, 812), ends = [30, 60, 144].map((fps) => at(run(E, fps), 5.0).ex);
  assert.ok(Math.max(...ends) - Math.min(...ends) < 1.5, ends.join(' '));
});

test('the line hangs from just above the screen and has no nonsense in it', () => {
  assert.ok(AY < 0 && AY > -80);
  const f = frame(valuesAt(2), makeSwing(), env(375, 812), 2);
  assert.ok(f.points.length > 10 && f.points.every((p) => p.every(Number.isFinite)));
});
