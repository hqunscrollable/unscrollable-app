// site 1.0.0: the launch page. Opening animation, the countdown and the launch list form.
// The page is complete without this script; it only adds motion, the live clock and sending the form.
// site 1.1.0: the hook loader plays first (hookline.js), then the page opening.
import { countdown } from './countdown.js';
import { valuesAt, makeSwing, frame, lockupScale, INTRO_AT, END } from './hookline.js';

const $ = (id) => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const stage = $('stage'), word = $('word'), rest = $('rest');

/* ---- the wordmark, letter by letter ---- */
const letters = [...word.textContent];
word.setAttribute('aria-label', word.textContent);
word.replaceChildren(...letters.map((ch, i) => {
  const s = document.createElement('span');
  s.textContent = ch; s.setAttribute('aria-hidden', 'true');
  if (ch === '.') s.className = 'dot';
  s.style.transitionDelay = (i * 28) + 'ms';
  return s;
}));

/* ---- the feed behind ---- */
const feed = $('feed'), cols = [];
const el = (cls) => { const d = document.createElement('div'); d.className = cls; return d; };
// Enough columns for the widest screen this device can have (the window may be tiny or hidden at load, then grow).
const nCols = Math.ceil(Math.max(innerWidth, (screen && screen.width) || 0, 1280) / 218) + 1;
for (let c = 0; c < nCols; c++) {
  const col = el('col');
  for (let k = 0; k < 14; k++) {
    const card = el('card'), who = el('who'), nb = el('bar');
    nb.style.width = (40 + ((c * 7 + k * 13) % 40)) + '%';
    who.append(el('av'), nb); card.append(who);
    for (let b = 0; b < 2 + ((c + k) % 3); b++) { const bar = el('bar'); bar.style.width = (55 + ((c * 11 + k * 5 + b * 17) % 45)) + '%'; card.append(bar); }
    if ((c + k) % 3 === 0) card.append(el('img'));
    col.append(card);
  }
  feed.append(col);
  cols.push({ el: col, y: -((c * 137) % 400), rate: 0.8 + ((c * 3) % 5) * 0.12 });
}
let speed = reduce ? 0 : 220, target = speed, last = performance.now();
function place() { for (const o of cols) o.el.style.transform = 'translateY(' + o.y + 'px)'; }
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  speed += (target - speed) * Math.min(1, dt * 4.5);
  for (const o of cols) {
    o.y -= speed * o.rate * dt;
    const h = o.el.scrollHeight / 2;
    if (-o.y > h) o.y += h;
  }
  place();
  if (speed > 0.5 || target > 0) requestAnimationFrame(loop);
}
place();
if (!reduce) requestAnimationFrame(loop);

/* ---- the hook: draws in, catches, the feed stops ---- */
const mark = $('mark'), outline = $('outline');
const canAnimate = !reduce && !!mark.animate;
function holdIntro() { if (canAnimate) stage.classList.add('intro'); }   // the page waits, still and hidden, under the loader
let introStarted = false;
function startIntro() {
  if (introStarted) return; introStarted = true;
  if (!canAnimate) { stage.classList.add('ready'); return; }
  stage.classList.add('intro');
  const len = outline.getTotalLength();
  outline.style.strokeDasharray = len; outline.style.strokeDashoffset = len;
  const ease = 'cubic-bezier(.65,0,.35,1)';
  outline.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 1100, delay: 250, easing: ease, fill: 'forwards' });
  $('body').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, delay: 1150, fill: 'forwards' });
  outline.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, delay: 1350, fill: 'forwards' });
  $('eye').animate([{ transform: 'scale(0)' }, { transform: 'scale(1.25)', offset: 0.6 }, { transform: 'scale(1)' }], { duration: 520, delay: 1100, easing: 'ease-out', fill: 'forwards' });
  $('hole').animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 380, delay: 1300, easing: 'cubic-bezier(.2,.9,.25,1.4)', fill: 'forwards' });
  setTimeout(() => {
    target = 0;
    mark.animate([
      { transform: 'translateY(0) rotate(0)' },
      { transform: 'translateY(12px) rotate(-4deg)', offset: 0.28, easing: 'cubic-bezier(.3,0,.2,1)' },
      { transform: 'translateY(-4px) rotate(1.5deg)', offset: 0.62 },
      { transform: 'translateY(1px) rotate(-.4deg)', offset: 0.84 },
      { transform: 'translateY(0) rotate(0)' }
    ], { duration: 900, easing: 'ease-out' });
    $('ripple').animate([{ opacity: 0.7, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(3.2)' }], { duration: 900, easing: 'ease-out' });
  }, 1650);
  setTimeout(() => word.classList.add('in'), 1950);
  setTimeout(() => { rest.classList.add('in'); stage.classList.add('ready'); }, 2550);
}

/* ---- site 1.1.0: the hook loader (hookline.js has the timeline and the physics) ----
   Once per visit, not with reduced motion. Tap, click or any key skips to the lift. */
const ld = $('ld');
let seen = false;
try { seen = sessionStorage.getItem('uns-loader') === '1'; } catch { /* storage blocked: show it */ }
if (!ld || !canAnimate || seen) { if (ld) ld.remove(); startIntro(); }
else runLoader();

function runLoader() {
  try { sessionStorage.setItem('uns-loader', '1'); } catch { /* fine */ }
  ld.classList.add('run');                                  // the script is here: no need for the fade-out safety net
  holdIntro();
  const sheet = $('ld-sheet'), lock = $('ld-lock'), word = $('ld-word'), lmk = $('ld-mk'), wire = $('ld-wire'), line = $('ld-line'), clip = $('ld-clip');
  const hook = $('ld-hook'), hookB = $('ld-hookb');
  const P = makeSwing(); let E = null;
  function measure() {
    const W = innerWidth, H = innerHeight, MS = lockupScale(W, H);
    ld.style.setProperty('--ms', MS);
    wire.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    const r = lmk.getBoundingClientRect();
    E = { W, H, MS, MX: r.left + r.width * 13 / 60, MY: r.top + r.height * 13 / 82 };
  }
  measure(); addEventListener('resize', measure);
  let t0 = performance.now(), offset = 0, done = false;
  function skip() { const t = (performance.now() - t0) / 1000 + offset; if (t < 7.0) offset += 7.0 - t; }   // jump to the catch, then the lift plays
  addEventListener('pointerdown', skip); addEventListener('keydown', skip);
  function draw(now) {
    if (done) return;
    const t = (now - t0) / 1000 + offset, f = frame(valuesAt(t), P, E, t);
    lock.style.opacity = f.show; word.style.opacity = 1 - f.txt; word.style.transform = 'translateX(' + (10 * f.txt).toFixed(1) + 'px)';
    lmk.style.transform = 'translateY(' + (2.5 * f.bob).toFixed(2) + 'px)'; lmk.style.visibility = f.hook.show || f.gone ? 'hidden' : 'visible';
    sheet.style.transform = 'translate3d(0,' + f.sheetY.toFixed(1) + 'px,0)';
    line.setAttribute('points', f.points.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' '));
    clip.style.display = f.clip.show ? '' : 'none'; clip.setAttribute('cx', f.clip.x.toFixed(1)); clip.setAttribute('cy', f.clip.y.toFixed(1));
    const tf = 'translate3d(' + (f.hook.x - 11).toFixed(1) + 'px,' + (f.hook.y - 11).toFixed(1) + 'px,0) rotate(' + f.hook.rot.toFixed(2) + 'deg) scale(' + f.hook.scale.toFixed(3) + ')';
    hook.style.transform = tf; hookB.style.transform = tf;
    hook.style.visibility = f.hook.show ? 'visible' : 'hidden';
    hookB.style.visibility = f.hook.show && f.hook.tucked ? 'visible' : 'hidden';
    hook.style.clipPath = f.hook.tucked ? 'inset(0 23.6px 0 0)' : 'none';   // the stem in front of the screen, the point behind it
    hookB.style.clipPath = 'inset(0 0 0 26.4px)';
    if (t >= INTRO_AT) startIntro();
    if (t >= END) { done = true; removeEventListener('pointerdown', skip); removeEventListener('keydown', skip); removeEventListener('resize', measure); ld.remove(); return; }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}

/* ---- the countdown ---- */
const nums = { d: $('d'), h: $('h'), m: $('m'), s: $('s') }, shown = {};
let started = false;
function tick() {
  const t = countdown(Date.now());
  if (!t) { $('clock').hidden = true; $('soon').hidden = false; return; }
  for (const k of Object.keys(nums)) {
    if (shown[k] === t[k]) continue;
    shown[k] = t[k];
    const i = document.createElement('i'); i.textContent = t[k];
    if (started && !reduce) i.className = 'tick';
    nums[k].replaceChildren(i);
  }
  started = true;
  setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
}
tick();

/* ---- the launch list ---- */
const form = $('signup'), email = $('email'), msg = $('msg'), go = $('go');
const say = (cls, text) => { msg.className = 'msg ' + cls; msg.textContent = text; };
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = email.value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || v.length > 254) { say('err', 'Please enter a full email address, like you@company.com.'); email.focus(); return; }
  go.disabled = true;
  try {
    const r = await fetch('/launch/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: v, website: $('website').value }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) { say('ok', 'You are on the list. We will email you on launch day.'); email.value = ''; }
    else say('err', j.error || 'That did not go through. Try again in a minute.');
  } catch {
    say('err', 'Could not reach us. Check your connection and try again.');
  } finally {
    go.disabled = false;
  }
});
