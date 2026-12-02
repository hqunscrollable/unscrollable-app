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

// site 1.1.1: the hook looked crooked. The drawn hook sat 12 px left of where the line ended, and the line was a zig-zag.
import { readFileSync } from 'node:fs';
const HTML = readFileSync(new URL('../../site/public/index.html', import.meta.url), 'utf8');
const LAUNCH = readFileSync(new URL('../../site/public/launch/launch.js', import.meta.url), 'utf8');

test('the eye of every drawn hook is where the line ends (13/60 across, 13/82 down the box)', () => {
  // the symbol: its viewBox and the centre of its eye
  const sym = HTML.match(/<symbol id="uns-mk" viewBox="([^"]+)">([\s\S]*?)<\/symbol>/);
  assert.ok(sym, 'symbol found');
  const [sx, sy, sw, sh] = sym[1].split(/\s+/).map(Number);
  const eye = sym[2].match(/<circle[^>]*cx="([\d.]+)" cy="([\d.]+)" r="11"/);
  const cx = Number(eye[1]) - sx, cy = Number(eye[2]) - sy;          // the eye inside the symbol's own box
  // launch.js aims the line at this spot of each box
  assert.ok(LAUNCH.includes('r.width * 13 / 60') && LAUNCH.includes('r.height * 13 / 82'));
  assert.equal(cx / sw, 13 / 60); assert.equal(cy / sh, 13 / 82);
  // each picture that uses the symbol: the symbol is placed at 0,0 of the picture, so its viewBox must start at 0 0
  const uses = [...HTML.matchAll(/<svg[^>]*id="(ld-mk|ld-hookb|ld-hook)"[^>]*viewBox="([^"]+)"[^>]*>\s*<use href="#uns-mk"\/>/g)];
  assert.equal(uses.length, 3, 'three hook pictures');
  for (const [, id, vb] of uses) {
    const [ox, oy, ow, oh] = vb.split(/\s+/).map(Number);
    const fx = (cx * ow / sw - ox) / ow, fy = (cy * oh / sh - oy) / oh;   // where the eye lands, as a share of the box
    assert.ok(Math.abs(fx - 13 / 60) < 1e-9 && Math.abs(fy - 13 / 82) < 1e-9, id + ' eye at ' + fx.toFixed(3) + ', ' + fy.toFixed(3));
  }
});

test('the line is smooth while it is lowered: points close together and no sharp corners', () => {
  for (const [W, H] of [[375, 812], [402, 870], [1440, 900]]) {
    const F = run(env(W, H));
    let worst = 0, gap = 0;
    for (const f of F.filter((x) => x.t > 3.4 && x.t < 7.2)) {
      const p = f.points;
      for (let i = 1; i < p.length; i++) gap = Math.max(gap, Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
      for (let i = 1; i < p.length - 1; i++) {
        const a = Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]), b = Math.atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0]);
        let d = Math.abs(a - b) * 180 / Math.PI; if (d > 180) d = 360 - d; worst = Math.max(worst, d);
      }
    }
    assert.ok(gap <= 8, W + 'x' + H + ' points up to ' + gap.toFixed(1) + ' px apart');
    assert.ok(worst < 15, W + 'x' + H + ' sharpest corner ' + worst.toFixed(1) + ' degrees');
  }
});
