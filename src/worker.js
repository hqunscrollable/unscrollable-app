import {
  randomHex, sha256hex, safeEqual, hashPassword, newSalt, ITERATIONS,
  encryptSecret, decryptSecret, newTotpSecret, totpStep
} from './crypto.js';
import { notify } from './discord.js';
import { fldStage } from './stages.js';
import { PILLAR_COLORS, MAX_PILLARS, MIN_PILLARS, MIN_FOR_BEST, cleanPillar, parseWho, ownerKeyOf, fldPillar, weekRange, monthRange, mixOf, performanceOf } from './pillars.js';
import { feedbackOf, openNote, parseFeedback } from './feedback.js';
import { headlineOk } from './people.js';   // 1.9.32
import { sendMail, emailOk } from './mail.js';
import { wordDiff } from './diff.js';
import { MAX_FILE_BYTES, MAX_IMAGES, sniffType, kindOf, cleanFileName, dimHint, imageSize, canAdd, contentDisposition } from './files.js';
import { LINK_HOURS, MAX_COMMENTS, isLinkToken, linkExpiry, linkState, cleanQuote, cleanName } from './review.js';
import { isSignToken, signLinkExpiry, signerState, signerStatus, cleanSignerName, cleanSignerEmail, readSignature, maskEmail, isCode, codeSendCheck, MAX_SIGNERS, MAX_PDF_BYTES, CODE_MINUTES, CODE_TRIES } from './sign.js';
import { pdfInfo, appendCertificate } from './pdfsign.js';
import { computeAnalytics, computePeriods, mondayOf, FOUNDERS } from './analytics.js';
import { cleanStats, statTotals, teamToday, STAT_KEYS } from './stats.js';
import { isDoorToken, redactPath, postLabel, doorView, numbersOf, itemDoorUrl, itemDoorOpen, itemLinkReusable, itemLinkExpiry, ITEM_LINKS_LIVE } from './door.js';
import { ITEM_MAX_PER_CLIENT, ITEM_MAX_FILES, ITEM_MAX_BYTES, ITEM_COMMENT_MAX, ALWAYS_TOLD, cleanItemTitle, cleanParts, cleanText, partsFromJson, filesInParts, afterEdit, canAnswer, cleanPart, alertTo, itemsForDoor, itemForDoor, itemMessage, itemMailSubject } from './items.js';
import { REPORT_MAX_BYTES, REPORT_MAX_PER_CLIENT, isPdf, cleanTitle, cleanPeriod, readMeta, reportsForDoor, reportDisposition } from './reports.js';
import { readAudienceFile, AUDIENCE_FILE_MAX } from './liaudience.js';
import { parseLiFile, postIdsOf, sameLinkedInPost, zonedToUtc, EXPORT_KEYS, FILE_MAX } from './liexport.js';
import { newType, liveEditProblem, keepDraft } from './delivery.js';
import { formatFromFiles, formatFromHint, upgradeType } from './postformat.js';
import { isFullerText, cleanSave, guessWhose, isSaveKey, idTimes, isTwin } from './savepost.js';
import { readLiPage, readLiTable, profileSlug, PAGE_MAX } from './linumbers.js';   // 1.9.27
import { sessionEnd, cleanSuggestion, suggestTitle, dueToPublish, approvalMessage, whatsappLink, SUGGEST_PER_DAY } from './clientspace.js';
import { cleanInspEdit, cleanPerson, personKey, profileLink } from './inspiration.js';
import { cleanTakeaway, typeResults } from './stats.js';
import { DEFAULT_REC_TEMPLATE, FEEDBACK_QUESTIONS, cleanFeedbackAnswers, cleanProfileLink, cleanRecTemplate, recRequestMessage, feedbackMessage, feedbackView, isFeedbackToken, publicQuote, reminderMessage } from './auditfeedback.js';
import { INTAKE_QUESTIONS, AUDITOR_URL, cleanIntakeAnswers, intakeMessage, intakeToDoc, intakeView, isIntakeToken } from './auditintake.js';
import { cleanAuditDoc, auditMessage, buildAuditPdf, isAuditToken } from './auditdoc.js';
import { CURRENCIES, PAY_METHODS, EXPENSE_CATS, EXPENSE_PAYERS, fmtMoney, cleanPlan as cleanBillPlan, cleanInvoice, invoiceTotal, cleanPayment, cleanExpense, invoiceStatus, daysLate, monthSummary, splitShares, isInvoiceToken, dueFromPlan, invoiceMessage } from './billing.js';
import { buildInvoicePdf } from './invoicepdf.js';   // 1.9.36
import { POST_TYPES, refLabel, isValidTimeZone, POST_STATUS, canMove, editEffect, isLinkedInUrl, cleanFixes, buildAudit, statusLabel, TEMPLATE_KINDS, INBOX_KINDS } from './delivery.js';
import { isRealDate, isTimeOfDay, isPlainObject, addDays as addDay, daysBetween as dayDiffUtil } from './validate.js';
import { photoTargets, STATE_MINUTES, TICKET_MINUTES, isRandomValue, endpoints, authorizeUrl, stateProblem, readTokenAnswer, readUserinfo, expiryOf, connectionStatus, signinRefusal, findSigninLink, ticketProblem, scrub } from './linkedin.js';
import { googleEndpoints, googleAuthorizeUrl, readIdToken, chooseUser } from './google.js';
import { pktDayStart, launchSummary } from './launchlist.js';
import { cleanPlan, dueAt, commentState, whatToSend, commentRequest, commentVerdict, refusalReason, blockedRecently, commentConnProblem, autoCommentProblem } from './comments.js';
import { trapFor, trapResponse, hitRow, alertMail, cleanPath, ALERT_WINDOW_MS, IP_LOG_CAP, ALL_LOG_CAP, ALL_ALERT_CAP, DAY_ALERT_CAP, KEEP_DAYS } from './traps.js';
import { cleanName as cleanMentionName, readTarget, findMentions, NAME_MAX as MENTION_NAME_MAX } from './mentions.js';   // 1.9.48
import { LI_VERSION, CLAIM_MINUTES, publishTarget, publishProblem, postBody, postLink, readUpload, readPostId } from './publish.js';
import STATUS from '../STATUS.json';
import HQ from '../HQ.json';

const TZ = 'Asia/Karachi';             // assumption: the founders' working day. Confirm.
const SESSION_DAYS = 30;
const COOKIE = 'uns_app';
const TRUST_COOKIE = 'uns_dev', TRUST_DAYS = 30;     // remembered device: skips the authenticator code, never the password
// 1.9.26: the account lock is above the per-address limit, so one stranger with 5 tries can no longer lock a founder out.
const LOCK_AFTER = 10, LOCK_MINUTES = 15;
const TRY_PER_ID = 5, TRY_MINUTES = 15;            // sign-in tries per address and ID
const FORGOT_PER_IP_HOUR = 5, RESET_FAILS = 20;    // forgot password per address per hour, wrong reset links per address per 15 minutes
const PW_TRIES = 5;                                // wrong current passwords per person per 15 minutes (setup, change password, codes, email)
const PUBLIC_PAGES = new Set(['/app/door.js', '/app/door.css', '/app/login.html', '/app/login.js', '/app/login.css', '/app/reset.html', '/app/reset.js', '/app/forgot.html', '/app/forgot.js', '/app/eye.js', '/app/review.js', '/app/review.css', '/app/intake-link.js', '/app/intake-link.css', '/app/feedback-link.js', '/app/intake-mark-on-brand.svg', '/app/intake-mark-on-white.svg', '/app/sign.js', '/app/sign.css', '/app/js/feed.js', '/app/js/calview.js', '/app/vendor/pdfjs/pdf.min.mjs', '/app/vendor/pdfjs/pdf.worker.min.mjs',
  '/app/sw.js', '/app/favicon.svg', '/app/icon-180.png', '/app/icon-192.png', '/app/icon-512.png', '/app/icon-maskable-512.png', '/app/manifest.webmanifest']);
const OWNERS = ['Tabish', 'Ali', 'Mehak'];

/* Owner key: the app keys leads, tasks and the Watchlist by first name (Tabish, Ali, Mehak). Logins carry full names (Ali Hamza, Mehak Nisar). */
function ownerOf(user) {
  const n = String((user && user.name) || '').trim(), l = n.toLowerCase();
  return OWNERS.find(o => o.toLowerCase() === l) || OWNERS.find(o => l.startsWith(o.toLowerCase() + ' ')) || n;
}
const T_STATUS = ['todo', 'doing', 'blocked', 'done'];
const T_PRIO = ['high', 'normal', 'low'];
const STAGES = ['sent', 'accepted', 'comment', 'dm', 'guide', 'audit', 'pitched', 'booked', 'away'];   // 'pitched' is kept only so older rows stay valid
const LISTS = ['icp', 'any'];
const W_KIND = ['outlier', 'icp', 'other'];
const CLAUDE_MAX_MIN = 240;
const TAGS = ['hot', 'warm', 'quiet'];
const AWAY = ['no reply', 'not ICP', 'no budget', 'timing', 'other'];
const R_STATE = ['now', 'waiting', 'parked', 'stale'];
const C_STAGES = ['onboarding', 'pilot', 'active', 'review', 'ended'];
const C_TERMS = ['open', 'sent', 'agreed'];
const C_LABEL = { onboarding: 'Onboarding', pilot: 'Pilot', active: 'Active', review: 'Review', ended: 'Ended' };

const SEC = {
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'strict-transport-security': 'max-age=31536000',
  'cache-control': 'no-store'
};
function withSec(res) {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(SEC)) r.headers.set(k, v);
  return r;
}
const json = (data, status = 200, extra = {}) => {
  const h = new Headers({ 'content-type': 'application/json' });
  for (const [k, v] of Object.entries(extra)) { if (Array.isArray(v)) v.forEach(x => h.append(k, x)); else h.set(k, v); }
  return withSec(new Response(JSON.stringify(data), { status, headers: h }));
};
const bad = (msg, status = 400) => json({ error: msg }, status);

const todayStr = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
const nowIso = () => new Date().toISOString();
const id = (p) => p + randomHex(6);

function cookieOf(req, name) {
  const m = (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(name + '='));
  return m ? m.slice(name.length + 1) : null;
}
async function readJson(req) {
  const t = await req.text();
  if (t.length > 100000) throw new HttpError(413, 'Too large');
  let v; try { v = t ? JSON.parse(t) : {}; } catch { throw new HttpError(400, 'Bad JSON'); }
  if (!isPlainObject(v)) throw new HttpError(400, 'Bad JSON');   // null, a list, a number or text would crash the handlers
  return v;
}
class HttpError extends Error { constructor(s, m) { super(m); this.status = s; } }

async function log(env, actor, action, entity, entityId, detail) {
  await env.DB.prepare('INSERT INTO activity_log(actor,action,entity,entity_id,detail) VALUES (?,?,?,?,?)')
    .bind(actor || null, action, entity || null, entityId || null, detail ? String(detail).slice(0, 300) : null).run();
}

// ---------- sessions ----------
async function sessionUser(env, req) {
  const tok = cookieOf(req, COOKIE);
  if (!tok || tok.length < 40) return null;
  const h = await sha256hex(tok);
  const row = await env.DB.prepare(
    `SELECT u.id, u.login_id, u.name, u.role, u.is_dev, u.active, u.client_id, c.totp_enabled, c.must_reset
     FROM sessions s JOIN users u ON u.id = s.user_id JOIN credentials c ON c.user_id = u.id
     WHERE s.token_hash = ? AND s.expires_at > ?`).bind(h, nowIso()).first();
  if (!row || !row.active || row.must_reset) return null;
  return row;
}
async function startSession(env, req, userId) {
  const tok = randomHex(32);
  const who = await env.DB.prepare('SELECT role FROM users WHERE id = ?').bind(userId).first();
  const days = who && who.role === 'client' ? 90 : SESSION_DAYS;   // 1.9.13: a client stays signed in on her phone
  const exp = new Date(Date.now() + days * 864e5).toISOString();
  await env.DB.prepare('INSERT INTO sessions(token_hash,user_id,expires_at,ua) VALUES (?,?,?,?)')
    .bind(await sha256hex(tok), userId, exp, (req.headers.get('user-agent') || '').slice(0, 120)).run();
  await env.DB.prepare('UPDATE users SET last_seen = ? WHERE id = ?').bind(nowIso(), userId).run();
  return `${COOKIE}=${tok}; Path=/app; HttpOnly; Secure; SameSite=Lax; Max-Age=${days * 86400}`;
}
// Sliding session: every time the app opens, the session gets 30 more days, but never more than 90 days after sign-in.
const SESSION_CAP_DAYS = 90;
async function renewSession(env, req) {
  const tok = cookieOf(req, COOKIE);
  if (!tok || tok.length < 40) return null;
  const h = await sha256hex(tok);
  const row = await env.DB.prepare('SELECT s.created_at, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?').bind(h).first();
  if (!row) return null;
  let t0 = Date.parse(String(row.created_at || '').replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(row.created_at || '')) ? '' : 'Z'));
  if (!Number.isFinite(t0)) t0 = Date.now();
  const end = sessionEnd({ role: row.role, createdMs: t0, nowMs: Date.now() });   // founders: 30 days, at most 90; a client: 90 more each visit
  const left = Math.floor((end - Date.now()) / 1000);
  if (left < 3600) return null;
  await env.DB.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').bind(new Date(end).toISOString(), h).run();
  return `${COOKIE}=${tok}; Path=/app; HttpOnly; Secure; SameSite=Lax; Max-Age=${left}`;
}
const clearCookie = `${COOKIE}=; Path=/app; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

// ---------- recovery codes and remembered devices ----------
const normCode = (c) => String(c || '').toLowerCase().replace(/[\s-]/g, '');
const isRecovery = (n) => /^[0-9a-f]{10}$/.test(n);            // 10 hex characters. An authenticator code is 6 digits.
async function makeRecoveryCodes(env, userId) {
  const codes = [], stmts = [env.DB.prepare('DELETE FROM recovery_codes WHERE user_id = ?').bind(userId)];
  for (let i = 0; i < 10; i++) {
    const c = randomHex(5);
    codes.push(c.slice(0, 5) + '-' + c.slice(5));
    stmts.push(env.DB.prepare('INSERT INTO recovery_codes(code_hash,user_id) VALUES (?,?)').bind(await sha256hex(userId + ':' + c), userId));
  }
  await env.DB.batch(stmts);
  return codes;
}
async function useRecoveryCode(env, userId, norm) {
  const r = await env.DB.prepare('UPDATE recovery_codes SET used_at = ? WHERE code_hash = ? AND user_id = ? AND used_at IS NULL')
    .bind(nowIso(), await sha256hex(userId + ':' + norm), userId).run();
  return !!(r.meta && r.meta.changes > 0);
}
async function recoveryLeft(env, userId) {
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM recovery_codes WHERE user_id = ? AND used_at IS NULL').bind(userId).first();
  return r ? r.n : 0;
}
async function trustedValid(env, userId, tok) {
  if (!tok || tok.length < 40) return false;
  const h = await sha256hex(tok);
  const row = await env.DB.prepare('SELECT token_hash FROM trusted_devices WHERE token_hash = ? AND user_id = ? AND expires_at > ?').bind(h, userId, nowIso()).first();
  if (!row) return false;
  await env.DB.prepare('UPDATE trusted_devices SET last_used_at = ? WHERE token_hash = ?').bind(nowIso(), h).run();
  return true;
}
async function trustDevice(env, req, userId) {
  const tok = randomHex(32);
  await env.DB.prepare('INSERT INTO trusted_devices(token_hash,user_id,expires_at,ua) VALUES (?,?,?,?)')
    .bind(await sha256hex(tok), userId, new Date(Date.now() + TRUST_DAYS * 864e5).toISOString(), (req.headers.get('user-agent') || '').slice(0, 120)).run();
  return `${TRUST_COOKIE}=${tok}; Path=/app; HttpOnly; Secure; SameSite=Lax; Max-Age=${TRUST_DAYS * 86400}`;
}
const clearTrustCookie = `${TRUST_COOKIE}=; Path=/app; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

function passwordProblem(pw, loginId) {
  if (typeof pw !== 'string' || pw.length < 12) return 'Use at least 12 characters.';
  if (pw.length > 200) return 'Too long.';
  if (loginId && pw.toLowerCase().includes(String(loginId).toLowerCase())) return 'Do not include your ID.';
  return null;
}

// ---------- auth routes ----------
async function login(env, req) {
  const b = await readJson(req);
  const generic = () => bad('Wrong ID, password or code.', 401);
  const wait = () => json({ error: 'Too many tries. Wait and try again.' }, 429);
  // a list or an object is never an ID or a password (a list of one ID used to be read as that ID)
  if (typeof b.login_id !== 'string' || typeof b.password !== 'string') { await hashPassword('', newSalt()); return generic(); }
  const loginId = b.login_id.trim().toLowerCase().slice(0, 60);
  const pw = b.password;
  // 1.9.26: 5 tries per address and ID, counted before any other work, the same for IDs that do not exist
  const tryKey = (await sha256hex((await ipKey(req)) + '|' + loginId)).slice(0, 32);
  if (await addTry(env, 'login', tryKey, TRY_MINUTES) > TRY_PER_ID) { await hashPassword(pw, newSalt()); return wait(); }
  const u = await env.DB.prepare(
    `SELECT u.id, u.name, u.active, c.* FROM users u JOIN credentials c ON c.user_id = u.id WHERE u.login_id = ?`)
    .bind(loginId).first();
  if (!u || !u.active) {                       // same work and same answer for unknown IDs
    await hashPassword(pw, newSalt());
    return generic();
  }
  if (u.locked_until && u.locked_until > nowIso()) {
    await hashPassword(pw, newSalt());
    return wait();
  }
  const ok = safeEqual(await hashPassword(pw, u.salt, u.iterations), u.password_hash);
  let codeOk = true, trusted = false, usedRecovery = false;
  if (ok && u.totp_enabled) {
    const n = normCode(b.code);
    if (await trustedValid(env, u.id, cookieOf(req, TRUST_COOKIE))) trusted = true;
    else if (isRecovery(n)) { codeOk = await useRecoveryCode(env, u.id, n); usedRecovery = codeOk; }
    else codeOk = await useTotp(env, u, b.code);
  }
  if (!ok || !codeOk) {
    await countFailure(env, u, loginId, null);   // shared with the LinkedIn code step (1.9.3)
    return generic();
  }
  await env.DB.batch([
    env.DB.prepare('UPDATE credentials SET failed_count = 0, locked_until = NULL WHERE user_id = ?').bind(u.id),
    env.DB.prepare("DELETE FROM auth_tries WHERE kind = 'login' AND k = ?").bind(tryKey)
  ]);
  if (u.must_reset) return json({ must_reset: true, error: 'Your password has to be set first. Open the setup link Tabish sent you, or ask him for a new one.' }, 403);
  const cookies = [await startSession(env, req, u.id)];
  if (u.totp_enabled && !trusted && b.remember === true) cookies.push(await trustDevice(env, req, u.id));
  await log(env, loginId, 'login', 'user', u.id, trusted ? 'remembered device' : usedRecovery ? 'recovery code' : (cookies.length > 1 ? 'device remembered' : null));
  let left;
  if (usedRecovery) {
    left = await recoveryLeft(env, u.id);
    await log(env, loginId, 'recovery_code_used', 'user', u.id, left + ' left');
    await notify(env, 'alerts', `${u.name} signed in with a recovery code. ${left} left.`);
  }
  return json({ ok: true, totp_enabled: !!u.totp_enabled, recovery_left: left }, 200, { 'set-cookie': cookies });
}

async function logout(env, req) {
  const tok = cookieOf(req, COOKIE);
  if (tok) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256hex(tok)).run();
  return json({ ok: true }, 200, { 'set-cookie': clearCookie });
}

// 1.9.26: the current password, checked with a limit, so a stolen session cannot guess it over and over.
// Gives null when right, or the answer to send back.
async function currentPwProblem(env, user, cred, given) {
  const k = 'u:' + user.id;
  if (await addTry(env, 'pw', k, TRY_MINUTES) > PW_TRIES) return json({ error: 'Too many tries. Wait and try again.' }, 429);
  if (!cred || typeof given !== 'string' || !safeEqual(await hashPassword(given, cred.salt, cred.iterations), cred.password_hash)) return bad('Current password is wrong.', 403);
  await env.DB.prepare("DELETE FROM auth_tries WHERE kind = 'pw' AND k = ?").bind(k).run();
  return null;
}
async function changePassword(env, user, req) {
  const b = await readJson(req);
  const cred = await env.DB.prepare('SELECT * FROM credentials WHERE user_id = ?').bind(user.id).first();
  const cp = await currentPwProblem(env, user, cred, b.current); if (cp) return cp;
  const p = passwordProblem(b.new, user.login_id); if (p) return bad(p);
  const salt = newSalt();
  await env.DB.prepare('UPDATE credentials SET password_hash=?, salt=?, iterations=?, updated_at=? WHERE user_id=?')
    .bind(await hashPassword(b.new, salt), salt, ITERATIONS, nowIso(), user.id).run();
  const tok = cookieOf(req, COOKIE);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').bind(user.id, await sha256hex(tok)),
    env.DB.prepare('DELETE FROM trusted_devices WHERE user_id = ?').bind(user.id)
  ]);
  await log(env, user.login_id, 'password_changed', 'user', user.id);
  return json({ ok: true }, 200, { 'set-cookie': clearTrustCookie });
}

async function resetWithToken(env, req) {
  const b = await readJson(req);
  const ik = await ipKey(req);
  if (await countTries(env, 'reset', ik, TRY_MINUTES) >= RESET_FAILS) return json({ error: 'Too many tries. Wait and try again.' }, 429);
  const th = await sha256hex(String(b.token || ''));
  const row = await env.DB.prepare(
    'SELECT r.user_id, u.login_id FROM reset_tokens r JOIN users u ON u.id = r.user_id WHERE r.token_hash = ? AND r.used_at IS NULL AND r.expires_at > ?')
    .bind(th, nowIso()).first();
  if (!row) { await addTry(env, 'reset', ik, TRY_MINUTES); return bad('This link is not valid any more.', 400); }
  const p = passwordProblem(b.password, row.login_id); if (p) return bad(p);
  const salt = newSalt();
  await env.DB.batch([
    env.DB.prepare('UPDATE credentials SET password_hash=?, salt=?, iterations=?, must_reset=0, failed_count=0, locked_until=NULL, updated_at=? WHERE user_id=?')
      .bind(await hashPassword(b.password, salt), salt, ITERATIONS, nowIso(), row.user_id),
    env.DB.prepare('UPDATE reset_tokens SET used_at = ? WHERE token_hash = ?').bind(nowIso(), th),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(row.user_id),
    env.DB.prepare('DELETE FROM trusted_devices WHERE user_id = ?').bind(row.user_id)
  ]);
  await log(env, row.login_id, 'password_reset', 'user', row.user_id);
  return json({ ok: true });
}

// 1.3.0: forgot password by email. Same answer for every request, so nobody can learn who has an account.
const FORGOT_MINUTES = 30, FORGOT_PER_USER_HOUR = 3, FORGOT_ALL_HOUR = 20;
async function forgot(env, req, ctx) {
  const b = await readJson(req);
  const loginId = String(b.login_id || '').trim().toLowerCase().slice(0, 60);
  const done = () => json({ ok: true });
  // 1.9.26: 5 requests per address per hour, so one address cannot use up the hourly budget for everyone
  if (await addTry(env, 'forgot', await ipKey(req), 60) > FORGOT_PER_IP_HOUR) return done();
  if (!loginId) return done();
  const u = await env.DB.prepare('SELECT id, login_id, name, email, active FROM users WHERE login_id = ?').bind(loginId).first();
  if (!u || !u.active || !emailOk(u.email)) return done();
  const hourAgo = new Date(Date.now() - 3600e3).toISOString();
  const mine = await env.DB.prepare("SELECT COUNT(*) n FROM reset_tokens WHERE via='mail' AND user_id=? AND created_at > ?").bind(u.id, hourAgo).first();
  const all = await env.DB.prepare("SELECT COUNT(*) n FROM reset_tokens WHERE via='mail' AND created_at > ?").bind(hourAgo).first();
  if (mine.n >= FORGOT_PER_USER_HOUR || all.n >= FORGOT_ALL_HOUR) { await log(env, u.login_id, 'reset_mail_limited', 'user', u.id); return done(); }
  const tok = randomHex(24), now = nowIso();
  await env.DB.batch([
    env.DB.prepare("UPDATE reset_tokens SET used_at = ? WHERE user_id = ? AND via = 'mail' AND used_at IS NULL").bind(now, u.id),
    env.DB.prepare("INSERT INTO reset_tokens(token_hash,user_id,expires_at,created_at,via) VALUES (?,?,?,?,'mail')")
      .bind(await sha256hex(tok), u.id, new Date(Date.now() + FORGOT_MINUTES * 60e3).toISOString(), now)
  ]);
  const link = new URL(req.url).origin + '/app/reset.html#' + tok;
  const text = 'Hi ' + u.name + ',\n\nSomeone asked to reset the password for your Unscrollable sign-in (' + u.login_id + '). Open this link to choose a new one:\n\n' + link
    + '\n\nThe link works once and expires in ' + FORGOT_MINUTES + ' minutes. You will still need your authenticator code or a recovery code to sign in afterwards.\n\nIf you did not ask for this, ignore this email. Nothing changes.\n\nUnscrollable';
  ctx.waitUntil((async () => {
    try { await sendMail(env, { to: u.email, subject: 'Reset your Unscrollable password', text }); await log(env, u.login_id, 'reset_mail_sent', 'user', u.id); }
    catch (e) { await log(env, u.login_id, 'reset_mail_failed', 'user', u.id, String(e.message || e).slice(0, 120)); await notify(env, 'errors', 'Reset email failed for ' + u.login_id + ': ' + String(e.message || e).slice(0, 120)); }
  })());
  return done();
}
// Own email: needs the current password, so a stolen session cannot redirect resets.
async function setMyEmail(env, user, req) {
  const b = await readJson(req);
  const cred = await env.DB.prepare('SELECT * FROM credentials WHERE user_id = ?').bind(user.id).first();
  const cp = await currentPwProblem(env, user, cred, b.current); if (cp) return cp;
  const e = String(b.email || '').trim().toLowerCase();
  if (e && !emailOk(e)) return bad('That email address does not look right.');
  await env.DB.prepare('UPDATE users SET email = ?, google_sub = NULL WHERE id = ?').bind(e || null, user.id).run();
  await log(env, user.login_id, 'email_set', 'user', user.id);
  return json({ ok: true, email: e || null });
}
// A second Google address, for signing in only (password reset stays on the first one). Founders only.
// An address that already belongs to another sign-in is refused: two matches would lock both out of Google.
async function saveSecondEmail(env, target, raw) {
  if (typeof raw !== 'string') return bad('That email address does not look right.');
  const e = raw.trim().toLowerCase();
  if (e && !emailOk(e)) return bad('That email address does not look right.');
  if (e) {
    if (String(target.email || '').toLowerCase() === e) return bad('That is already your first email.');
    const taken = await env.DB.prepare('SELECT id FROM users WHERE id <> ? AND (lower(email) = ? OR lower(email2) = ?) LIMIT 1').bind(target.id, e, e).first();
    if (taken) return bad('That address is already on another sign-in.');
  }
  // The same check again inside the write, so two saves at the same moment cannot both take one address.
  const w = await env.DB.prepare('UPDATE users SET google_sub2 = CASE WHEN email2 IS ? THEN google_sub2 ELSE NULL END, email2 = ? WHERE id = ? AND NOT EXISTS (SELECT 1 FROM users o WHERE o.id <> ? AND (lower(o.email) = ? OR lower(o.email2) = ?))').bind(e || null, e || null, target.id, target.id, e, e).run();
  if (!(w.meta && w.meta.changes > 0)) return bad('That address is already on another sign-in.');
  return json({ ok: true, email2: e || null });
}
async function setMySecondEmail(env, user, req) {
  if (user.claude || user.role !== 'founder') return bad('Not allowed.', 403);
  const b = await readJson(req);
  const cred = await env.DB.prepare('SELECT * FROM credentials WHERE user_id = ?').bind(user.id).first();
  const cp = await currentPwProblem(env, user, cred, b.current); if (cp) return cp;
  const me = await env.DB.prepare('SELECT id, email FROM users WHERE id = ?').bind(user.id).first();
  const r = await saveSecondEmail(env, me, b.email);
  if (r.status === 200) await log(env, user.login_id, 'email2_set', 'user', user.id);
  return r;
}
async function setSeenRelease(env, user, req) {
  if (user.claude) return bad('Not allowed.', 403);
  const b = await readJson(req);
  const v = String(b.v || '');
  if (!/^[0-9.]{1,12}$/.test(v)) return bad('Bad version.');
  await env.DB.prepare('UPDATE users SET seen_release = ? WHERE id = ?').bind(v, user.id).run();
  return json({ ok: true });
}
async function adminSetEmail(env, user, req) {
  if (!user.is_dev) return bad('Not allowed.', 403);
  const b = await readJson(req);
  const e = String(b.email || '').trim().toLowerCase();
  if (e && !emailOk(e)) return bad('That email address does not look right.');
  const t = await env.DB.prepare('SELECT id, login_id, role, email FROM users WHERE login_id = ?').bind(String(b.login_id || '').toLowerCase()).first();
  if (!t) return bad('No such user.', 404);
  if (b.second) {
    if (t.role !== 'founder') return bad('Only a founder can have a second Google email.');
    const r = await saveSecondEmail(env, t, b.email || '');
    if (r.status === 200) await log(env, user.login_id, 'email2_set_by_dev', 'user', t.id);
    return r;
  }
  await env.DB.prepare('UPDATE users SET email = ?, google_sub = NULL WHERE id = ?').bind(e || null, t.id).run();
  await log(env, user.login_id, 'email_set_by_dev', 'user', t.id);
  return json({ ok: true });
}
async function adminMailTest(env, user) {
  if (!user.is_dev) return bad('Not allowed.', 403);
  const me = await env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(user.id).first();
  if (!me || !emailOk(me.email)) return bad('Set your own email first (My account).');
  try { await sendMail(env, { to: me.email, subject: 'Unscrollable test email', text: 'If you can read this, the app can send email. Nothing else to do.' }); }
  catch (e) { return bad('Send failed. ' + String(e.message || e).slice(0, 160), 502); }
  return json({ ok: true });
}

// Interim reset path until an email sender is chosen: Tabish creates a one-time link.
async function adminResetLink(env, user, req) {
  if (!user.is_dev) return bad('Not allowed.', 403);
  const b = await readJson(req);
  const t = await env.DB.prepare('SELECT id, login_id FROM users WHERE login_id = ?').bind(String(b.login_id || '').toLowerCase()).first();
  if (!t) return bad('No such user.', 404);
  const tok = randomHex(24);
  await env.DB.prepare('INSERT INTO reset_tokens(token_hash,user_id,expires_at) VALUES (?,?,?)')
    .bind(await sha256hex(tok), t.id, new Date(Date.now() + 3600e3).toISOString()).run();
  // The current password keeps working until the link is used. Making a link must never lock anyone out.
  await log(env, user.login_id, 'reset_link_created', 'user', t.id);
  return json({ path: `/app/reset.html#${tok}`, expires_minutes: 60 });
}

// 1.9.26: setup never turns two-factor off. The new secret waits in totp_pending_enc until its first code is typed.
// When two-factor is already on, changing the authenticator needs the current password.
async function twofaSetup(env, user, req) {
  const b = await readJson(req);
  const cred = await env.DB.prepare('SELECT * FROM credentials WHERE user_id = ?').bind(user.id).first();
  if (!cred) return bad('Not allowed.', 403);
  if (cred.totp_enabled) { const cp = await currentPwProblem(env, user, cred, b.current); if (cp) return cp; }
  const secret = newTotpSecret();
  await env.DB.prepare('UPDATE credentials SET totp_pending_enc = ? WHERE user_id = ?')
    .bind(await encryptSecret(secret, env.TOTP_KEY), user.id).run();
  const label = encodeURIComponent('Unscrollable:' + user.login_id);
  return json({ secret, uri: `otpauth://totp/${label}?secret=${secret}&issuer=Unscrollable&digits=6&period=30` });
}
async function twofaEnable(env, user, req) {
  const b = await readJson(req);
  const c = await env.DB.prepare('SELECT totp_pending_enc, totp_enabled FROM credentials WHERE user_id=?').bind(user.id).first();
  if (!c || !c.totp_pending_enc) return bad('Start setup first.');
  const step = await totpStep(await decryptSecret(c.totp_pending_enc, env.TOTP_KEY), b.code);
  if (step === null) return bad('That code is wrong.', 400);
  // only the request that moves the waiting secret in goes on, so two at once make one set of recovery codes
  const moved = await env.DB.prepare('UPDATE credentials SET totp_secret_enc = totp_pending_enc, totp_pending_enc = NULL, totp_enabled = 1, totp_last_step = ? WHERE user_id = ? AND totp_pending_enc = ?')
    .bind(step, user.id, c.totp_pending_enc).run();
  if (!(moved.meta && moved.meta.changes > 0)) return bad('Start setup first.');
  const codes = await makeRecoveryCodes(env, user.id);
  await log(env, user.login_id, c.totp_enabled ? '2fa_changed' : '2fa_enabled', 'user', user.id);
  if (c.totp_enabled) await notify(env, 'alerts', `${user.name} changed their authenticator app.`);
  return json({ ok: true, codes });
}
// New recovery codes replace every old one. Needs the current password, so a stolen session cannot read or reset them.
async function recoveryNew(env, user, req) {
  const b = await readJson(req);
  const cred = await env.DB.prepare('SELECT * FROM credentials WHERE user_id = ?').bind(user.id).first();
  if (!cred || !cred.totp_enabled) return bad('Turn on two-factor first.');
  const cp = await currentPwProblem(env, user, cred, b.current); if (cp) return cp;
  const codes = await makeRecoveryCodes(env, user.id);
  await log(env, user.login_id, 'recovery_codes_made', 'user', user.id);
  return json({ ok: true, codes });
}
async function forgetDevices(env, user) {
  await env.DB.prepare('DELETE FROM trusted_devices WHERE user_id = ?').bind(user.id).run();
  await log(env, user.login_id, 'devices_forgotten', 'user', user.id);
  return json({ ok: true }, 200, { 'set-cookie': clearTrustCookie });
}

// ---------- data routes ----------
function pick(b, keys) { const o = {}; for (const k of keys) if (k in b) o[k] = b[k]; return o; }
const str = (v, n = 500) => (v == null ? null : String(v).slice(0, n));
const dateOk = (v) => v == null || v === '' || isRealDate(v);

async function allData(env, user) {
  const cutoff = new Date(Date.now() - 30 * 864e5).toISOString();   // Stage 4: tasks finished over 30 days ago are not sent with every open
  const [tasks, leads, radar, users, hidden] = await Promise.all([
    env.DB.prepare("SELECT * FROM tasks WHERE NOT (status = 'done' AND done_at IS NOT NULL AND done_at < ?) ORDER BY done_at IS NOT NULL, due IS NULL, due").bind(cutoff).all(),
    env.DB.prepare('SELECT * FROM leads ORDER BY updated_at DESC').all(),
    env.DB.prepare('SELECT * FROM radar_items ORDER BY updated_at DESC').all(),
    env.DB.prepare('SELECT name FROM users WHERE active = 1 ORDER BY name').all(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM tasks WHERE status = 'done' AND done_at IS NOT NULL AND done_at < ?").bind(cutoff).first()
  ]);
  const flags = await env.DB.prepare('SELECT key, on_back FROM flags').all();
  const events = await env.DB.prepare(
    'SELECT lead_id, at, kind, detail, by FROM lead_events ORDER BY id DESC LIMIT 300').all();
  const since = todayStr(new Date(Date.now() - 14 * 864e5));
  const [watch, wcom, set] = await Promise.all([
    env.DB.prepare('SELECT id,name,profile_url,kind,owner,active,notes,last_commented_at,comment_count,lead_id,avatar_v,avatar_try FROM watchlist ORDER BY name').all(),
    env.DB.prepare('SELECT watch_id, day, by FROM watch_comments WHERE day >= ?').bind(since).all(),
    env.DB.prepare('SELECT key, value FROM app_settings').all()
  ]);
  return json({
    today: todayStr(), tz: TZ, me: ownerOf(user), is_dev: !!user.is_dev, tasks_hidden: (hidden && hidden.n) || 0,
    watch: watch.results, watch_comments: wcom.results,
    settings: Object.fromEntries(set.results.map(r => [r.key, r.value])),
    tasks: tasks.results.map(t => ({ ...t, checks: JSON.parse(t.checks), comments: JSON.parse(t.comments) })),
    leads: leads.results, events: events.results, radar: radar.results,
    people: Array.from(new Set(users.results.map(u => ownerOf(u)))),
    flags: Object.fromEntries(flags.results.map(f => [f.key, !!f.on_back]))
  });
}

async function taskCreate(env, user, req) {
  const b = await readJson(req);
  const title = str(b.title, 200); if (!title || !title.trim()) return bad('Title needed.');
  const owner = OWNERS.concat('Everyone').includes(b.owner) ? b.owner : ownerOf(user);
  const prio = T_PRIO.includes(b.priority) ? b.priority : 'normal';
  if (!dateOk(b.due)) return bad('Bad date.');
  const tid = id('t_');
  let cid = null;
  if (b.client_id) { const c = await env.DB.prepare('SELECT id FROM clients WHERE id = ?').bind(String(b.client_id)).first(); if (!c) return bad('Unknown client.'); cid = c.id; }
  await env.DB.prepare('INSERT INTO tasks(id,title,owner,priority,area,due,notes,client_id) VALUES (?,?,?,?,?,?,?,?)')
    .bind(tid, title.trim(), owner, prio, str(b.area, 40), b.due || null, str(b.notes, 2000), cid).run();
  await log(env, user.login_id, 'task_created', 'task', tid, title);
  return json({ id: tid });
}
async function taskUpdate(env, user, tid, req) {
  const b = await readJson(req);
  const cur = await env.DB.prepare('SELECT * FROM tasks WHERE id = ?').bind(tid).first();
  if (!cur) return bad('Not found.', 404);
  const f = pick(b, ['title', 'status', 'owner', 'priority', 'area', 'due', 'notes', 'checks', 'comments']);
  const set = [], vals = [];
  const add = (k, v) => { set.push(k + ' = ?'); vals.push(v); };
  if ('title' in f) { if (!str(f.title, 200)?.trim()) return bad('Title needed.'); add('title', f.title.trim().slice(0, 200)); }
  if ('status' in f) {
    if (!T_STATUS.includes(f.status)) return bad('Bad status.');
    add('status', f.status); add('done_at', f.status === 'done' ? nowIso() : null);
  }
  if ('owner' in f) { if (!OWNERS.concat('Everyone').includes(f.owner)) return bad('Bad owner.'); add('owner', f.owner); }
  if ('priority' in f) { if (!T_PRIO.includes(f.priority)) return bad('Bad priority.'); add('priority', f.priority); }
  if ('area' in f) add('area', str(f.area, 40));
  if ('due' in f) { if (!dateOk(f.due)) return bad('Bad date.'); add('due', f.due || null); }
  if ('notes' in f) add('notes', str(f.notes, 2000));
  if ('checks' in f) { if (!Array.isArray(f.checks) || f.checks.length > 50) return bad('Bad checklist.'); add('checks', JSON.stringify(f.checks.map(c => ({ t: str(c.t, 200), d: !!c.d })))); }
  if ('comments' in f) { if (!Array.isArray(f.comments) || f.comments.length > 100) return bad('Bad comments.'); add('comments', JSON.stringify(f.comments.map(c => ({ by: str(c.by, 30), t: str(c.t, 1000), at: str(c.at, 30) })))); }
  if (!set.length) return bad('Nothing to change.');
  add('updated_at', nowIso());
  await env.DB.prepare(`UPDATE tasks SET ${set.join(', ')} WHERE id = ?`).bind(...vals, tid).run();
  await log(env, user.login_id, 'task_updated', 'task', tid, Object.keys(f).join(','));
  return json({ ok: true });
}
async function taskDelete(env, user, tid) {
  if (!user.is_dev) return bad('Only Tabish can delete.', 403);   // constitution: final deletes are Tabish's
  await env.DB.prepare('DELETE FROM tasks WHERE id = ?').bind(tid).run();
  await log(env, user.login_id, 'task_deleted', 'task', tid);
  return json({ ok: true });
}

async function leadCreate(env, user, req) {
  const b = await readJson(req);
  const name = str(b.name, 120); if (!name || !name.trim()) return bad('Name needed.');
  const owner = OWNERS.includes(b.owner) ? b.owner : ownerOf(user);
  const url = str(b.profile_url, 300) || null;
  if (url && !/^https:\/\/([a-z]+\.)?linkedin\.com\//i.test(url)) return bad('Use a LinkedIn profile link.');
  const xurl = str(b.x_url, 200) || null;
  if (xurl && !/^https:\/\/(www\.)?(x|twitter)\.com\//i.test(xurl)) return bad('Use an X link, like https://x.com/name.');
  const lid = id('l_');
  const start = b.stage === 'sent' ? 'sent' : 'comment';   // cold lead starts at Connection sent, 1st degree at First comment
  const t = todayStr();
  try {
    await env.DB.prepare(
      'INSERT INTO leads(id,name,profile_url,company,owner,stage,tag,funnel_start,why_fit,source,next_action,next_due,sent_at,list,industry,x_url) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(lid, name.trim(), url, str(b.company, 120), owner, start, 'warm', start === 'sent' ? null : t, str(b.why_fit, 500), str(b.source, 60),
        start === 'sent' ? 'Engage on their posts each day, then check on day 6' : 'First real comment on a recent post', start === 'sent' ? null : t,
        start === 'sent' ? t : null, LISTS.includes(b.list) ? b.list : 'icp', str(b.industry, 80), xurl).run();
  } catch (e) {
    if (String(e).includes('UNIQUE')) return bad('This profile is already in the list.', 409);
    throw e;
  }
  await env.DB.prepare('INSERT INTO lead_events(lead_id,kind,detail,by) VALUES (?,?,?,?)').bind(lid, 'created', start === 'sent' ? 'Added at Connection sent' : 'Added to the funnel', user.name).run();
  await log(env, user.login_id, 'lead_created', 'lead', lid, name);
  return json({ id: lid });
}
async function leadUpdate(env, user, lid, req) {
  const b = await readJson(req);
  const cur = await env.DB.prepare('SELECT * FROM leads WHERE id = ?').bind(lid).first();
  if (!cur) return bad('Not found.', 404);
  const set = [], vals = [], ev = [];
  const add = (k, v) => { set.push(k + ' = ?'); vals.push(v); };
  if ('stage' in b && b.stage !== cur.stage) {
    if (!STAGES.includes(b.stage)) return bad('Bad stage.');
    if (b.stage === 'away' && !AWAY.includes(b.away_reason)) return bad('Pick a reason for Away.');
    add('stage', b.stage); add('away_reason', b.stage === 'away' ? b.away_reason : null);
    const t = todayStr();
    if (b.stage === 'sent') {
      add('sent_at', t); add('engage_done', '[]'); add('funnel_start', null); add('next_due', null);
      add('next_action', 'Engage on their posts each day, then check on day 6');
    } else if (b.stage === 'accepted') {
      add('accepted_at', t); add('funnel_start', t); add('next_due', t); add('next_action', 'Send the first comment or DM');
    } else if (b.stage !== 'away' && (!cur.funnel_start || cur.stage === 'away')) {
      add('funnel_start', t);
    }
    ev.push(['stage', `${cur.stage} to ${b.stage}` + (b.stage === 'away' ? ` (${b.away_reason})` : '')]);
    add('last_action_at', nowIso());
  }
  if ('tag' in b && b.tag !== cur.tag) {
    if (!TAGS.includes(b.tag)) return bad('Bad tag.');
    add('tag', b.tag); ev.push(['tag', `${cur.tag} to ${b.tag}`]);
  }
  if ('owner' in b && b.owner !== cur.owner) {
    if (!OWNERS.includes(b.owner)) return bad('Bad owner.');
    add('owner', b.owner); ev.push(['owner', `${cur.owner} to ${b.owner}`]);
  }
  if ('list' in b && b.list !== cur.list) {
    if (!LISTS.includes(b.list)) return bad('Bad list.');
    add('list', b.list); ev.push(['list', `${cur.list} to ${b.list}`]);
  }
  for (const [k, n] of [['industry', 80], ['name', 120], ['company', 120], ['why_fit', 500], ['notes', 2000], ['next_action', 200], ['source', 60]])
    if (k in b && !set.some(x => x.startsWith(k + ' '))) add(k, str(b[k], n));
  if ('next_due' in b && !set.some(x => x.startsWith('next_due '))) { if (!dateOk(b.next_due)) return bad('Bad date.'); add('next_due', b.next_due || null); }
  if ('profile_url' in b) {
    const u = str(b.profile_url, 300) || null;
    if (u && !/^https:\/\/([a-z]+\.)?linkedin\.com\//i.test(u)) return bad('Use a LinkedIn profile link.');
    add('profile_url', u);
  }
  if ('x_url' in b) {
    const x = str(b.x_url, 200) || null;
    if (x && !/^https:\/\/(www\.)?(x|twitter)\.com\//i.test(x)) return bad('Use an X link, like https://x.com/name.');
    add('x_url', x);
  }
  if (!set.length) return bad('Nothing to change.');
  add('updated_at', nowIso());
  try {
    await env.DB.prepare(`UPDATE leads SET ${set.join(', ')} WHERE id = ?`).bind(...vals, lid).run();
  } catch (e) { if (String(e).includes('UNIQUE')) return bad('That profile is already in the list.', 409); throw e; }
  for (const [k, d] of ev)
    await env.DB.prepare('INSERT INTO lead_events(lead_id,kind,detail,by) VALUES (?,?,?,?)').bind(lid, k, d, user.name).run();
  await log(env, user.login_id, 'lead_updated', 'lead', lid, Object.keys(b).join(','));
  return json({ ok: true });
}
async function leadEvent(env, user, lid, req) {
  const b = await readJson(req);
  const kind = b.kind === 'action' ? 'action' : 'note';
  const d = str(b.detail, 500); if (!d || !d.trim()) return bad('Write something.');
  const r = await env.DB.prepare('SELECT id FROM leads WHERE id = ?').bind(lid).first();
  if (!r) return bad('Not found.', 404);
  await env.DB.prepare('INSERT INTO lead_events(lead_id,kind,detail,by) VALUES (?,?,?,?)').bind(lid, kind, d.trim(), user.name).run();
  if (kind === 'action') await env.DB.prepare('UPDATE leads SET last_action_at=?, updated_at=? WHERE id=?').bind(nowIso(), nowIso(), lid).run();
  return json({ ok: true });
}

async function radarCreate(env, user, req) {
  const b = await readJson(req);
  const text = str(b.text, 300); if (!text || !text.trim()) return bad('Text needed.');
  const rid = id('r_');
  await env.DB.prepare('INSERT INTO radar_items(id,text,area,state,owner) VALUES (?,?,?,?,?)')
    .bind(rid, text.trim(), str(b.area, 40), R_STATE.includes(b.state) ? b.state : 'now', OWNERS.includes(b.owner) ? b.owner : null).run();
  return json({ id: rid });
}
async function radarUpdate(env, user, rid, req) {
  const b = await readJson(req);
  const set = [], vals = [];
  if ('done' in b) { set.push('done = ?'); vals.push(b.done ? 1 : 0); }
  if ('state' in b) { if (!R_STATE.includes(b.state)) return bad('Bad state.'); set.push('state = ?'); vals.push(b.state); }
  if ('text' in b) { set.push('text = ?'); vals.push(str(b.text, 300)); }
  if ('owner' in b) { set.push('owner = ?'); vals.push(OWNERS.includes(b.owner) ? b.owner : null); }
  if (!set.length) return bad('Nothing to change.');
  set.push('updated_at = ?'); vals.push(nowIso());
  await env.DB.prepare(`UPDATE radar_items SET ${set.join(', ')} WHERE id = ?`).bind(...vals, rid).run();
  return json({ ok: true });
}

async function devInfo(env, user) {
  if (!user.is_dev) return bad('Not allowed.', 403);
  const [act, flags, integ, counts, sess] = await Promise.all([
    env.DB.prepare('SELECT at, actor, action, entity, detail FROM activity_log ORDER BY id DESC LIMIT 100').all(),
    env.DB.prepare('SELECT * FROM flags').all(),
    env.DB.prepare('SELECT * FROM integrations').all(),
    env.DB.prepare('SELECT (SELECT COUNT(*) FROM leads) leads, (SELECT COUNT(*) FROM tasks) tasks, (SELECT COUNT(*) FROM radar_items) radar, (SELECT COUNT(*) FROM users) users').first(),
    env.DB.prepare('SELECT u.name, s.created_at, s.expires_at, s.ua FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.expires_at > ? ORDER BY s.created_at DESC').bind(nowIso()).all()
  ]);
  const ct = await env.DB.prepare('SELECT created_at, expires_at, can_write, last_used_at FROM claude_tokens WHERE revoked = 0 AND expires_at > ? ORDER BY created_at DESC').bind(nowIso()).all();
  return json({ activity: act.results, flags: flags.results, integrations: integ.results, counts, sessions: sess.results, claude_tokens: ct.results, version: '1.2.3-dev' });
}
// ---------- Build dashboard (Tabish only): STATUS.json from the repo plus internal notes ----------
const NOTE_TAGS = ['Idea', 'Decision', 'Remember', 'Bug', 'Question'];

// ---------- clients (1.7.0) ----------
async function clientEvent(env, cid, kind, detail, by) {
  await env.DB.prepare('INSERT INTO client_events(client_id,at,kind,detail,by) VALUES (?,?,?,?,?)').bind(cid, nowIso(), kind, str(detail, 300), by).run();
}
async function clientNotify(env, text) { try { await notify(env, 'clients', text); } catch { /* alerts never block saving */ } }
async function clientsAll(env) {
  const [c, e, t] = await Promise.all([
    env.DB.prepare('SELECT * FROM clients ORDER BY (stage = \'ended\'), updated_at DESC').all(),
    env.DB.prepare('SELECT client_id, at, kind, detail, by FROM client_events ORDER BY id DESC LIMIT 300').all(),
    env.DB.prepare('SELECT id, title, owner, status, due, client_id FROM tasks WHERE client_id IS NOT NULL ORDER BY done_at IS NOT NULL, due IS NULL, due').all()
  ]);
  const dr = (await env.DB.prepare('SELECT client_id, revoked, created_at, opened, last_opened_at FROM client_doors WHERE item_id IS NULL ORDER BY created_at DESC LIMIT 2000').all()).results;
  const door = new Map();
  for (const d of dr) if (!door.has(d.client_id) || (!d.revoked && door.get(d.client_id).revoked)) door.set(d.client_id, d);
  const doorOf = (cid) => { const d = door.get(cid); return d ? { active: !d.revoked, created_at: d.created_at, opened: d.opened, last_opened_at: d.last_opened_at } : null; };
  const su = (await env.DB.prepare("SELECT u.client_id, u.login_id, u.active, u.last_seen, u.email, c.must_reset FROM users u JOIN credentials c ON c.user_id = u.id WHERE u.role = 'client' AND u.client_id IS NOT NULL").all()).results;
  const signinOf = (cid) => { const s = su.find((x) => x.client_id === cid); return s ? { login_id: s.login_id, active: !!s.active, waiting: !!s.must_reset, last_seen: s.last_seen || null, email: s.email || null } : null; };
  return json({ clients: c.results.map((x) => ({ ...x, linkedin_url: liProfileUrl(x.linkedin_slug), door: doorOf(x.id), signin: signinOf(x.id) })), events: e.results.map(x => x.kind === 'touch' ? { ...x, day: todayStr(new Date(x.at)) } : x), tasks: t.results });
}
async function clientCreate(env, user, req) {
  const b = await readJson(req);
  let name = str(b.name, 120), company = str(b.company, 120), owner = OWNERS.includes(b.owner) ? b.owner : ownerOf(user), lead = null;
  if (b.lead_id) {
    lead = await env.DB.prepare('SELECT * FROM leads WHERE id = ?').bind(String(b.lead_id)).first();
    if (!lead) return bad('That lead was not found.', 404);
    if (await env.DB.prepare('SELECT id FROM clients WHERE lead_id = ?').bind(lead.id).first()) return bad('This lead is already a client.', 409);
    name = lead.name; company = lead.company; owner = OWNERS.includes(lead.owner) ? lead.owner : owner;
  }
  if (!name || !name.trim()) return bad('Name needed.');
  const cid = id('c_'), t = nowIso();
  await env.DB.prepare('INSERT INTO clients(id,lead_id,name,company,owner,stage,package,terms_status,next_step,next_checkin,notes,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(cid, lead ? lead.id : null, name.trim(), company, owner, 'onboarding', str(b.package, 120), 'open', str(b.next_step, 200), dateOk(b.next_checkin) ? (b.next_checkin || null) : null, str(b.notes, 2000), user.name, t, t).run();
  await clientEvent(env, cid, 'created', lead ? 'Made a client from a lead' : 'Added as a client', user.name);
  if (lead) await env.DB.prepare('INSERT INTO lead_events(lead_id,kind,detail,by) VALUES (?,?,?,?)').bind(lead.id, 'note', 'Became a client', user.name).run();
  await log(env, user.login_id, 'client_created', 'client', cid, name);
  await clientNotify(env, '**New client:** ' + name.trim() + ' (owner ' + owner + ')');
  return json({ id: cid });
}
async function clientUpdate(env, user, cid, req) {
  const b = await readJson(req);
  const cur = await env.DB.prepare('SELECT * FROM clients WHERE id = ?').bind(cid).first();
  if (!cur) return bad('Not found.', 404);
  const set = [], vals = [], ev = [];
  const add = (k, v) => { set.push(k + ' = ?'); vals.push(v); };
  if ('stage' in b && b.stage !== cur.stage) {
    if (!C_STAGES.includes(b.stage)) return bad('Bad stage.');
    add('stage', b.stage); ev.push(['stage', C_LABEL[cur.stage] + ' to ' + C_LABEL[b.stage]]);
  }
  if ('ball' in b && b.ball !== cur.ball) { if (b.ball !== 'us' && b.ball !== 'them') return bad('Bad value.'); add('ball', b.ball); }
  if ('checklist' in b) {
    const l = Array.isArray(b.checklist) ? b.checklist.map(x => (x ? 1 : 0)) : null;
    if (!l || l.length !== 5) return bad('Bad checklist.');
    if (JSON.stringify(l) !== cur.checklist) add('checklist', JSON.stringify(l));
  }
  if (b.stage === 'pilot' && cur.stage !== 'pilot' && !cur.pilot_start && !('pilot_start' in b)) add('pilot_start', todayStr());
  if ('terms_status' in b && b.terms_status !== cur.terms_status) {
    if (!C_TERMS.includes(b.terms_status)) return bad('Bad terms status.');
    add('terms_status', b.terms_status); ev.push(['terms', 'Terms ' + cur.terms_status + ' to ' + b.terms_status]);
  }
  if ('owner' in b && b.owner !== cur.owner) {
    if (!OWNERS.includes(b.owner)) return bad('Bad owner.');
    add('owner', b.owner); ev.push(['owner', cur.owner + ' to ' + b.owner]);
  }
  for (const [k, n] of [['name', 120], ['company', 120], ['package', 120], ['terms', 2000], ['next_step', 200], ['notes', 2000]])
    if (k in b && !set.some(x => x.startsWith(k + ' '))) {
      const v = str(b[k], n);
      if (k === 'name' && !(v && v.trim())) return bad('Name needed.');
      if (v !== cur[k] && !(v === '' && cur[k] == null)) add(k, k === 'name' ? v.trim() : v);
    }
  for (const k of ['pilot_start', 'pilot_end', 'next_checkin'])
    if (k in b) { if (!dateOk(b[k])) return bad('Bad date.'); const v = b[k] || null; if (v !== cur[k]) add(k, v); }
  // 1.9.27: the client's LinkedIn profile link, kept as its short name. Empty clears it. One client per profile.
  if ('linkedin_url' in b) {
    let v = null;
    if (b.linkedin_url !== null && b.linkedin_url !== '') {
      v = profileSlug(b.linkedin_url);
      if (!v || !/linkedin\.com\/in\//i.test(b.linkedin_url)) return bad('Paste the client\'s LinkedIn profile link, like https://www.linkedin.com/in/their-name/.');
      const other = await env.DB.prepare('SELECT id FROM clients WHERE linkedin_slug = ? AND id <> ?').bind(v, cid).first();
      if (other) return bad('Another client already has this LinkedIn profile.', 409);
    }
    if (v !== (cur.linkedin_slug || null)) add('linkedin_slug', v);
  }
  // 1.9.32: the client's LinkedIn headline for the post preview
  if ('li_headline' in b) {
    const h = headlineOk(b.li_headline);
    if (!h.ok) return bad(h.error);
    if (h.value !== (cur.li_headline || null)) add('li_headline', h.value);
  }
  if (!set.length) return bad('Nothing to change.');
  add('updated_at', nowIso());
  await env.DB.prepare(`UPDATE clients SET ${set.join(', ')} WHERE id = ?`).bind(...vals, cid).run();
  for (const [k, d] of ev) await clientEvent(env, cid, k, d, user.name);
  await log(env, user.login_id, 'client_updated', 'client', cid, Object.keys(b).join(','));
  const nm = (set.some(x => x.startsWith('name ')) ? String(b.name).trim() : cur.name);
  for (const [k, d] of ev) if (k === 'stage' || k === 'terms' || k === 'owner') await clientNotify(env, '**' + nm + ':** ' + d + ' (by ' + user.name + ')');
  return json({ ok: true });
}

async function clientTouch(env, user, cid, req) {
  const b = await readJson(req);
  const c = await env.DB.prepare('SELECT id FROM clients WHERE id = ?').bind(cid).first();
  if (!c) return bad('Not found.', 404);
  await env.DB.prepare("UPDATE clients SET ball = 'them', updated_at = ? WHERE id = ?").bind(nowIso(), cid).run();
  await clientEvent(env, cid, 'touch', str(b.note, 300) || 'Touched base', user.name);
  return json({ ok: true });
}

// ---------- calendar (1.8.0) ----------
const EV_KINDS = ['event', 'call', 'meeting', 'deadline', 'reminder'];
const timeOk = (v) => v == null || v === '' || isTimeOfDay(v);
const dayDiff = dayDiffUtil;
async function calendarAll(env, url) {
  const today = todayStr();
  let from = url.searchParams.get('from'), to = url.searchParams.get('to');
  if (!isRealDate(from)) from = addDay(today, -35);
  if (!isRealDate(to)) to = addDay(today, 120);
  const span = dayDiff(to, from);
  if (span < 0 || span > 400) return bad('Bad date range.');
  const [ev, ld, tk, cl, cn, pp] = await Promise.all([
    env.DB.prepare('SELECT id, title, kind, date, start_time, end_time, owner, lead_id, client_id, location, notes, visible_to_client FROM events WHERE date BETWEEN ? AND ? ORDER BY date, start_time IS NULL, start_time, title').bind(from, to).all(),
    env.DB.prepare("SELECT id, name, company, owner, next_action, next_due FROM leads WHERE next_due BETWEEN ? AND ? AND stage <> 'away'").bind(from, to).all(),
    env.DB.prepare("SELECT id, title, owner, due FROM tasks WHERE due BETWEEN ? AND ? AND status <> 'done'").bind(from, to).all(),
    env.DB.prepare("SELECT id, name, owner, next_step, next_checkin, pilot_end FROM clients WHERE stage <> 'ended' AND ((next_checkin BETWEEN ? AND ?) OR (pilot_end BETWEEN ? AND ?))").bind(from, to, from, to).all(),
    env.DB.prepare("SELECT id, name FROM clients WHERE stage <> 'ended' ORDER BY name").all(),
    env.DB.prepare("SELECT p.id, p.title, p.owner, p.for_founder, p.client_id, c.name AS client_name, p.status, p.post_time, p.stage, COALESCE(p.scheduled_date, substr(p.published_at, 1, 10)) AS day FROM posts p LEFT JOIN clients c ON c.id = p.client_id WHERE COALESCE(p.scheduled_date, substr(p.published_at, 1, 10)) BETWEEN ? AND ? ORDER BY p.post_time IS NULL, p.post_time").bind(from, to).all()
  ]);
  const items = [];
  // 1.9.7: every post, live ones too, under the person it belongs to (a client's post shows under the founder who runs it).
  for (const x of pp.results) items.push({ kind: 'post', ref: x.id, date: x.day, time: x.post_time || null, status: x.status, title: x.title, who: x.client_id ? (x.client_name || 'Client') : x.for_founder, client: !!x.client_id, stage: x.stage || null, sub: statusLabel(x.status) + (x.post_time ? ' ' + x.post_time : ''), owner: x.for_founder || x.owner });
  for (const l of ld.results) items.push({ kind: 'lead', ref: l.id, date: l.next_due, title: l.name, sub: l.next_action || '', owner: l.owner });
  for (const t of tk.results) items.push({ kind: 'task', ref: t.id, date: t.due, title: t.title, sub: '', owner: t.owner });
  for (const c of cl.results) {
    if (c.next_checkin && c.next_checkin >= from && c.next_checkin <= to) items.push({ kind: 'client', ref: c.id, date: c.next_checkin, title: c.name, sub: c.next_step || 'Check-in', owner: c.owner });
    if (c.pilot_end && c.pilot_end >= from && c.pilot_end <= to) items.push({ kind: 'pilot', ref: c.id, date: c.pilot_end, title: c.name, sub: 'Pilot ends', owner: c.owner });
  }
  return json({ from, to, today, events: ev.results, items, clients: cn.results, pillars: (await pillarRows(env)).results });
}
async function eventClean(env, b, base) {
  const e = { ...base };
  for (const [k, n] of [['title', 160], ['location', 160], ['notes', 1000]]) if (k in b) e[k] = str(b[k], n) || '';
  if ('kind' in b) e.kind = b.kind;
  if ('date' in b) e.date = b.date;
  for (const k of ['start_time', 'end_time']) if (k in b) e[k] = b[k] || null;
  if ('owner' in b) e.owner = b.owner || null;
  for (const k of ['lead_id', 'client_id']) if (k in b) e[k] = b[k] || null;
  if ('visible_to_client' in b) { const v = b.visible_to_client; if (v !== true && v !== false && v !== 1 && v !== 0) return { err: 'Bad visible_to_client.' }; e.visible_to_client = v ? 1 : 0; }
  if (!e.title || !String(e.title).trim()) return { err: 'Title needed.' };
  if (!EV_KINDS.includes(e.kind)) return { err: 'Bad kind.' };
  if (!isRealDate(e.date)) return { err: 'Date needed.' };
  if (!timeOk(e.start_time) || !timeOk(e.end_time)) return { err: 'Bad time.' };
  if (e.end_time && !e.start_time) return { err: 'Add a start time first.' };
  if (e.start_time && e.end_time && e.end_time <= e.start_time) return { err: 'End must be after start.' };
  if (e.owner && !OWNERS.includes(e.owner) && e.owner !== 'Everyone') return { err: 'Bad owner.' };
  if (e.lead_id && !(await env.DB.prepare('SELECT id FROM leads WHERE id = ?').bind(String(e.lead_id)).first())) return { err: 'That lead was not found.' };
  if (e.client_id && !(await env.DB.prepare('SELECT id FROM clients WHERE id = ?').bind(String(e.client_id)).first())) return { err: 'That client was not found.' };
  if (!e.client_id) e.visible_to_client = 0;
  e.title = String(e.title).trim();
  return { e };
}
async function calendarCreate(env, user, req) {
  const b = await readJson(req);
  const r = await eventClean(env, b, { title: '', kind: 'event', date: '', start_time: null, end_time: null, owner: ownerOf(user), lead_id: null, client_id: null, location: '', notes: '', visible_to_client: 0 });
  if (r.err) return bad(r.err);
  const e = r.e, eid = id('e_'), t = nowIso();
  await env.DB.prepare('INSERT INTO events(id,title,kind,date,start_time,end_time,owner,lead_id,client_id,location,notes,visible_to_client,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(eid, e.title, e.kind, e.date, e.start_time, e.end_time, e.owner, e.lead_id, e.client_id, e.location, e.notes, e.visible_to_client, user.name, t, t).run();
  await log(env, user.login_id, 'event_created', 'event', eid, e.title);
  return json({ id: eid });
}
async function calendarUpdate(env, user, eid, req) {
  const b = await readJson(req);
  const cur = await env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(eid).first();
  if (!cur) return bad('Not found.', 404);
  const r = await eventClean(env, b, cur);
  if (r.err) return bad(r.err);
  const e = r.e;
  await env.DB.prepare('UPDATE events SET title=?, kind=?, date=?, start_time=?, end_time=?, owner=?, lead_id=?, client_id=?, location=?, notes=?, visible_to_client=?, updated_at=? WHERE id = ?')
    .bind(e.title, e.kind, e.date, e.start_time, e.end_time, e.owner, e.lead_id, e.client_id, e.location, e.notes, e.visible_to_client ? 1 : 0, nowIso(), eid).run();
  await log(env, user.login_id, 'event_updated', 'event', eid, e.title);
  return json({ ok: true });
}
async function calendarDelete(env, user, eid) {
  const cur = await env.DB.prepare('SELECT title FROM events WHERE id = ?').bind(eid).first();
  if (!cur) return bad('Not found.', 404);
  await env.DB.prepare('DELETE FROM events WHERE id = ?').bind(eid).run();
  await log(env, user.login_id, 'event_deleted', 'event', eid, cur.title);
  return json({ ok: true });
}

// ---------- analytics (1.8.1) ----------
// Read only. The numbers come from the live tables through src/analytics.js (unit tested). Founders only; Claude tokens are not allowed.
async function analyticsAll(env, url) {
  const rawClient = url.searchParams.get('client');
  if (rawClient != null) return analyticsClient(env, rawClient);   // 1.9.45: one client's post numbers
  const raw = url.searchParams.get('owner');
  const owner = raw == null || raw === '' || raw === 'All' ? 'All' : FOUNDERS.includes(raw) ? raw : null;
  if (!owner) return bad('Bad owner.');
  const today = todayStr(), from = mondayOf(today), to = addDay(from, 56);
  const [ld, le, tk, cl, ev, po, ib, au, tp] = await Promise.all([
    env.DB.prepare('SELECT id, owner, stage, away_reason, sent_at, accepted_at, next_due, created_at FROM leads').all(),
    env.DB.prepare("SELECT lead_id, at, kind, detail FROM lead_events WHERE kind = 'stage' ORDER BY id LIMIT 20000").all(),
    env.DB.prepare('SELECT id, owner, status, due, done_at FROM tasks').all(),
    env.DB.prepare('SELECT id, owner, stage, next_checkin, pilot_end FROM clients').all(),
    env.DB.prepare('SELECT id, owner, date FROM events WHERE date >= ? AND date < ?').bind(from, to).all(),
    env.DB.prepare('SELECT id, owner, status, scheduled_date, published_at, client_id FROM posts').all(),
    env.DB.prepare('SELECT id, kind, read, created_by, created_at FROM inbox_items').all(),
    env.DB.prepare('SELECT id, lead_id, logged, created_by, created_at FROM audits').all(),
    env.DB.prepare('SELECT id, owner, status FROM templates').all()
  ]);
  const out = computeAnalytics({ today, owner, leads: ld.results, leadEvents: le.results, tasks: tk.results, clients: cl.results, events: ev.results, posts: po.results, inbox: ib.results, audits: au.results, templates: tp.results });
  // 1.9.0: post results (the old Stats screen, now real) and the team's Watchlist comments (moved off the Leads screen)
  const [pr, cn, wc, wc7, tg] = await Promise.all([
    env.DB.prepare("SELECT p.id, p.ref_no, p.title, p.body, p.owner, p.for_founder, p.client_id, p.published_at, p.url, p.post_type, p.verdict, p.takeaway, s.impressions, s.reactions, s.comments, s.reposts, s.saves, s.profile_views, s.dms, s.updated_at AS stats_at FROM posts p LEFT JOIN post_stats s ON s.post_id = p.id WHERE p.status = 'published' ORDER BY p.published_at DESC LIMIT 500").all(),
    env.DB.prepare('SELECT id, name, avatar_v FROM clients').all(),
    env.DB.prepare('SELECT day, by, COUNT(*) AS n FROM watch_comments WHERE day >= ? GROUP BY day, by LIMIT 2000').bind(addDay(today, -180)).all(),   // 1.9.46: counted in the database, one row per day and person, so the answer is small and fast
    env.DB.prepare('SELECT day, by FROM watch_comments WHERE day >= ? LIMIT 2000').bind(addDay(today, -7)).all(),   // the team strip reads the last 7 days
    env.DB.prepare("SELECT value FROM app_settings WHERE key = 'watch_target'").first()
  ]);
  const cname = new Map(cn.results.map((c) => [c.id, c.name]));
  const whoOf = (x) => x.client_id ? (cname.get(x.client_id) || 'Client') : (x.for_founder || x.owner);
  const mineP = pr.results.filter((x) => owner === 'All' || (x.client_id ? x.owner === owner : (x.for_founder || x.owner) === owner));
  const posts = mineP.map((x) => ({ id: x.id, ref: refLabel(x.ref_no), title: x.title, label: postLabel(x.body), who: whoOf(x), client: !!x.client_id, published_at: x.published_at, url: x.url, numbers: x.stats_at ? numbersOf(x) : null, type: newType(x.post_type), verdict: x.verdict || null, takeaway: x.takeaway || null, stats_at: x.stats_at || null }));
  out.results = { totals: statTotals(posts.filter((x) => x.numbers).map((x) => x.numbers)), posts,
    by_type: typeResults(mineP.map((x) => ({ post_type: x.post_type, verdict: x.verdict, ...(x.stats_at ? { impressions: x.impressions, reactions: x.reactions, comments: x.comments, reposts: x.reposts, saves: x.saves } : {}) }))) };   // 1.9.8: what worked
  // 1.9.45: every number again by time (7, 30 and 90 days, and the same time just before), counted from the day it happened
  out.periods = computePeriods({ today, owner, leads: ld.results, leadEvents: le.results, tasks: tk.results,
    posts: pr.results.map((x) => ({ okey: x.client_id ? x.owner : (x.for_founder || x.owner), published_at: x.published_at, has_numbers: !!x.stats_at, impressions: x.impressions, reactions: x.reactions, comments: x.comments, reposts: x.reposts })), comments: wc.results });
  out.team = teamToday({ comments: wc7.results, owners: FOUNDERS, today, target: +(tg && tg.value) || 25 });
  out.client_list = cn.results.slice(0, 100).map((c) => ({ id: c.id, name: c.name, ...(c.avatar_v ? { photo: '/app/api/avatar/client/' + c.id + '?v=' + c.avatar_v } : {}) }));   // 1.9.45: the client tabs; 1.9.49: with the saved LinkedIn photo
  out.founder_photos = {};   // 1.9.49: the same for each founder
  for (const u of (await env.DB.prepare("SELECT id, name, avatar_v FROM users WHERE role = 'founder' AND active = 1").all()).results) { const k = ownerOf(u); if (FOUNDERS.includes(k) && u.avatar_v) out.founder_photos[k] = '/app/api/avatar/user/' + u.id + '?v=' + u.avatar_v; }
  return json(out);
}
/** 1.9.45: the Content numbers for one client (the client tab). Only that client's published posts, nothing about leads, tasks or the founders. */
async function analyticsClient(env, raw) {
  if (!/^[\w]{1,64}$/.test(raw)) return bad('Bad client.');
  const cl = await env.DB.prepare('SELECT id, name FROM clients WHERE id = ?').bind(raw).first();
  if (!cl) return bad('Not found.', 404);
  const today = todayStr();
  const [po, pr] = await Promise.all([
    env.DB.prepare('SELECT id, owner, status, scheduled_date, published_at, client_id FROM posts WHERE client_id = ?').bind(cl.id).all(),
    env.DB.prepare("SELECT p.id, p.ref_no, p.title, p.body, p.owner, p.client_id, p.published_at, p.url, p.post_type, p.verdict, p.takeaway, s.impressions, s.reactions, s.comments, s.reposts, s.saves, s.profile_views, s.dms, s.updated_at AS stats_at FROM posts p LEFT JOIN post_stats s ON s.post_id = p.id WHERE p.status = 'published' AND p.client_id = ? ORDER BY p.published_at DESC LIMIT 500").bind(cl.id).all()
  ]);
  const out = computeAnalytics({ today, owner: 'All', leads: [], leadEvents: [], tasks: [], clients: [], events: [], posts: po.results, inbox: [], audits: [], templates: [] });
  const posts = pr.results.map((x) => ({ id: x.id, ref: refLabel(x.ref_no), title: x.title, label: postLabel(x.body), who: cl.name, client: true, published_at: x.published_at, url: x.url, numbers: x.stats_at ? numbersOf(x) : null, type: newType(x.post_type), verdict: x.verdict || null, takeaway: x.takeaway || null, stats_at: x.stats_at || null }));
  out.results = { totals: statTotals(posts.filter((x) => x.numbers).map((x) => x.numbers)), posts,
    by_type: typeResults(pr.results.map((x) => ({ post_type: x.post_type, verdict: x.verdict, ...(x.stats_at ? { impressions: x.impressions, reactions: x.reactions, comments: x.comments, reposts: x.reposts, saves: x.saves } : {}) }))) };
  out.periods = computePeriods({ today, owner: 'All', leads: [], leadEvents: [], tasks: [], comments: [],
    posts: pr.results.map((x) => ({ okey: x.owner, published_at: x.published_at, has_numbers: !!x.stats_at, impressions: x.impressions, reactions: x.reactions, comments: x.comments, reposts: x.reposts })) });
  delete out.periods.by;
  out.client = { id: cl.id, name: cl.name };
  out.audience = await audienceOf(env, cl.id);   // 1.9.47
  return json(out);
}

// ---------- 1.9.47: Audience. Who sees a client's content, from LinkedIn's big analytics export (whole account, not one post) ----------
const jsonList = (s) => { try { const v = JSON.parse(s); return Array.isArray(v) ? v : []; } catch { return []; } };
async function audienceOf(env, cid) {
  const r = await env.DB.prepare('SELECT from_day, to_day, viewers, followers, updated_at, updated_by FROM client_audience WHERE client_id = ?').bind(cid).first();
  return r ? { from: r.from_day, to: r.to_day, viewers: jsonList(r.viewers), followers: jsonList(r.followers), updated_at: r.updated_at, updated_by: r.updated_by } : null;
}
async function audienceSave(env, user, cid, req) {
  const b = await readJson(req);
  const c = await env.DB.prepare('SELECT id FROM clients WHERE id = ?').bind(cid).first();
  if (!c) return bad('Not found.', 404);
  const f = b.file;
  const NOT = 'This is not LinkedIn\u2019s big analytics file. On the Content analytics page press Export, pick a long period, and use that file.';
  if (typeof f !== 'string' || !f.length) return bad('Choose the LinkedIn analytics file first.');
  if (f.length > Math.ceil(AUDIENCE_FILE_MAX / 3) * 4 + 8) return bad('This file is too big for the LinkedIn analytics export.', 413);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(f)) return bad(NOT);
  let bytes;
  try { const s = atob(f); bytes = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i); } catch { return bad(NOT); }
  const r = await readAudienceFile(bytes); if (r.err) return bad(r.err);
  const x = r.v, t = nowIso();
  await env.DB.prepare('INSERT INTO client_audience(client_id, from_day, to_day, viewers, followers, updated_at, updated_by) VALUES (?,?,?,?,?,?,?) ON CONFLICT(client_id) DO UPDATE SET from_day = excluded.from_day, to_day = excluded.to_day, viewers = excluded.viewers, followers = excluded.followers, updated_at = excluded.updated_at, updated_by = excluded.updated_by')
    .bind(cid, x.from, x.to, JSON.stringify(x.viewers), JSON.stringify(x.followers), t, ownerOf(user)).run();
  await log(env, user.login_id, 'client_audience_saved', 'client', cid, x.viewers.length + ' viewers, ' + x.followers.length + ' followers');
  return json({ ok: true, viewers: x.viewers.length, followers: x.followers.length });
}
async function audienceDelete(env, user, cid) {
  const c = await env.DB.prepare('SELECT id FROM clients WHERE id = ?').bind(cid).first();
  if (!c) return bad('Not found.', 404);
  await env.DB.prepare('DELETE FROM client_audience WHERE client_id = ?').bind(cid).run();
  await log(env, user.login_id, 'client_audience_removed', 'client', cid);
  return json({ ok: true });
}
async function postStatsSave(env, user, pid, req) {
  const b = await readJson(req);
  const post = await env.DB.prepare('SELECT id, status FROM posts WHERE id = ?').bind(pid).first();
  if (!post) return bad('Not found.', 404);
  if (post.status !== 'published') return bad('Numbers go on a post once it is live.', 409);
  const r = cleanStats(b);
  if (r.err) return bad(r.err);
  const v = r.v, t = nowIso();
  await env.DB.prepare("INSERT INTO post_stats(post_id,impressions,reactions,comments,reposts,saves,profile_views,dms,source,updated_by,updated_at) VALUES (?,?,?,?,?,?,?,?,'typed',?,?) ON CONFLICT(post_id) DO UPDATE SET impressions=excluded.impressions, reactions=excluded.reactions, comments=excluded.comments, reposts=excluded.reposts, saves=excluded.saves, profile_views=excluded.profile_views, dms=excluded.dms, source='typed', updated_by=excluded.updated_by, updated_at=excluded.updated_at")
    .bind(pid, v.impressions, v.reactions, v.comments, v.reposts, v.saves, v.profile_views, v.dms, ownerOf(user), t).run();
  await readingStmt(env, pid, 'typed', ownerOf(user), t, v).run();   // 1.9.27
  await log(env, user.login_id, 'post_stats_saved', 'post', pid);
  return json({ ok: true, numbers: v, updated_at: t });
}

// ---------- 1.9.7: log a past post, numbers from LinkedIn's export file, the 24 hour reminder ----------
const DEFAULT_TZ = 'Asia/Karachi';
/** The uploaded export: base64 text in JSON, checked before it is decoded. */
async function fileFrom(b) {
  const f = b.file;
  if (typeof f !== 'string' || !f.length) return { err: 'Choose the LinkedIn export file first.' };
  if (f.length > Math.ceil(FILE_MAX / 3) * 4 + 8) return { err: 'This file is too big for a post analytics export.' };
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(f)) return { err: 'This is not a LinkedIn post analytics file.' };
  let bytes;
  try { const s = atob(f); bytes = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i); } catch { return { err: 'This is not a LinkedIn post analytics file.' }; }
  return parseLiFile(bytes);
}
const LI_MATCH = "instr(COALESCE(url,'') || ' ' || COALESCE(li_urn,''), ?) > 0";
/** The post this LinkedIn link names, if we have it already. */
async function postByLinkedIn(env, u, notId, opt = {}) {
  const ids = postIdsOf(u); if (!ids.length) return null;
  const rows = (await env.DB.prepare('SELECT id, url, li_urn FROM posts WHERE ' + ids.map(() => LI_MATCH).join(' OR ') + ' LIMIT 20').bind(...ids).all()).results;
  const exact = rows.find((r) => r.id !== notId && sameLinkedInPost([r.url, r.li_urn], u));
  if (exact || opt.exactOnly) return exact || null;
  return postTwin(env, u, notId, opt.owner);
}
/** 1.9.12.1: LinkedIn gives one post two ids (the share id from Publish now, the activity id in the feed), seconds apart.
    A live post whose id was made within two minutes of this one is the same post. With an owner, only that person's or client's posts count. */
async function postTwin(env, u, notId, owner) {
  const ts = idTimes([u]); if (!ts.length) return null;
  const from = new Date(Math.min(...ts) - 10 * 60000).toISOString(), to = new Date(Math.max(...ts) + 10 * 60000).toISOString();
  const rows = (await env.DB.prepare("SELECT id, url, li_urn, client_id, for_founder FROM posts WHERE status = 'published' AND published_at BETWEEN ? AND ? LIMIT 50").bind(from, to).all()).results;
  const fits = rows.filter((r) => r.id !== notId && isTwin([r.url, r.li_urn], [u])
    && (!owner || (owner.client_id ? r.client_id === owner.client_id : r.for_founder === owner.for_founder && !r.client_id)));
  if (!fits.length) return null;
  const gap = (r) => Math.min(...idTimes([r.url, r.li_urn]).map((x) => Math.min(...ts.map((y) => Math.abs(x - y)))));
  fits.sort((a, b) => gap(a) - gap(b));
  return fits[0];
}
function statsFileStmt(env, pid, x, who, t) {
  const n = x.numbers, cols = EXPORT_KEYS;
  return env.DB.prepare('INSERT INTO post_stats(post_id,' + cols.join(',') + ",viewers,source,file_url,updated_by,updated_at) VALUES (?," + cols.map(() => '?').join(',') + ",?,'file',?,?,?) ON CONFLICT(post_id) DO UPDATE SET "
    + cols.map((c) => c + '=excluded.' + c).join(', ') + ", viewers=excluded.viewers, source='file', file_url=excluded.file_url, updated_by=excluded.updated_by, updated_at=excluded.updated_at")
    .bind(pid, ...cols.map((c) => n[c]), JSON.stringify(x.viewers || []), x.url, who, t);
}
/** Whose post: exactly one of a founder or a client. */
async function whoseFields(env, b) {
  const fo = fldFounder(b), cid = await refField(env, b, 'client_id', 'clients', 'client');
  const err = firstErr(fo, cid); if (err) return { err, status: /not found/.test(err) ? 404 : 400 };
  if (cid.v && fo.v) return { err: 'A post belongs to a client or to a founder, not both.' };
  if (!cid.v && !fo.v) return { err: 'Choose whose post it is first: a client or one of us.' };
  return { client_id: cid.v || null, for_founder: fo.v || null };
}
/** Make a post that is already live. One statement, so two presses can never log it twice. */
async function insertLogged(env, user, w, { url, date, time, tz, title, body, publishedAt, nudge = false, postType = 'text' }) {
  const pid = id('po_'), t = nowIso(), ids = postIdsOf(url);
  const r = await env.DB.batch([
    env.DB.prepare('INSERT INTO posts(id,client_id,for_founder,title,body,status,owner,scheduled_date,post_time,tz,post_type,version,ref_no,url,published_at,numbers_nudged_at,created_by,created_at,updated_at,logged) '
      + "SELECT ?,?,?,?,?,'published',?,?,?,?,?,1,(SELECT COALESCE(MAX(ref_no),0)+1 FROM posts),?,?,?,?,?,?,1 WHERE NOT EXISTS (SELECT 1 FROM posts WHERE " + ids.map(() => LI_MATCH).join(' OR ') + ')')
      .bind(pid, w.client_id, w.for_founder, title, body, ownerOf(user), date, time, tz, postType, url, publishedAt, nudge ? null : 'logged', ownerOf(user), t, t, ...ids),
    env.DB.prepare("INSERT INTO post_versions(post_id,n,body,at,by,source) SELECT ?, 1, ?, ?, ?, 'us' WHERE EXISTS (SELECT 1 FROM posts WHERE id = ?)").bind(pid, body, t, ownerOf(user), pid)
  ]);
  return r[0].meta && r[0].meta.changes > 0 ? pid : null;
}
const ALREADY = 'This LinkedIn post is already in the app.';
async function postLog(env, user, req) {
  const b = await readJson(req);
  const w = await whoseFields(env, b); if (w.err) return bad(w.err, w.status || 400);
  const title = fld(b, 'title', 160), body = fld(b, 'body', 3000, false), tz = fldTz(b);
  const err = firstErr(title, body, tz); if (err) return bad(err);
  const url = typeof b.url === 'string' ? b.url.trim() : '';
  if (!isLinkedInUrl(url) || !postIdsOf(url).length) return bad('Paste the link of the live LinkedIn post (from its ... menu, Copy link to post).');
  if (!isRealDate(b.date)) return bad('Pick the day it went live.');
  const time = b.time === undefined || b.time === null || b.time === '' ? null : b.time;
  if (time !== null && !isTimeOfDay(time)) return bad('Bad time.');
  const zone = tz.has && tz.v ? tz.v : DEFAULT_TZ, at = zonedToUtc(b.date, time, zone);
  if (!at) return bad('Bad date or time.');
  if (Date.parse(at) > Date.now() + 3600000) return bad('That time is still to come. Use Schedule a post for that.');
  const old = await postByLinkedIn(env, url, null, { owner: w }); if (old) return json({ error: ALREADY, post_id: old.id }, 409);
  const name = title.has && title.v ? title.v : 'LinkedIn post ' + b.date;
  const pid = await insertLogged(env, user, w, { url, date: b.date, time, tz: zone, title: name, body: body.has ? body.v : '', publishedAt: at });
  if (!pid) { const o = await postByLinkedIn(env, url); return json({ error: ALREADY, post_id: o && o.id }, 409); }
  await log(env, user.login_id, 'post_logged', 'post', pid, name);
  return json({ id: pid });
}
async function postLogFile(env, user, req) {
  const b = await readJson(req);
  const w = await whoseFields(env, b); if (w.err) return bad(w.err, w.status || 400);
  const title = fld(b, 'title', 160); if (title.err) return bad(title.err);
  const r = await fileFrom(b); if (r.err) return bad(r.err);
  const x = r.v, old = await postByLinkedIn(env, x.url, null, { owner: w });
  if (old) return json({ error: ALREADY + ' Open it and add the file there.', post_id: old.id }, 409);
  const at = (x.date && zonedToUtc(x.date, x.time, DEFAULT_TZ)) || nowIso();
  const day = x.date || at.slice(0, 10);
  const name = title.has && title.v ? title.v : 'LinkedIn post ' + day;
  const pid = await insertLogged(env, user, w, { url: x.url, date: day, time: x.time, tz: DEFAULT_TZ, title: name, body: '', publishedAt: at });
  if (!pid) { const o = await postByLinkedIn(env, x.url); return json({ error: ALREADY, post_id: o && o.id }, 409); }
  { const t = nowIso(); await env.DB.batch([statsFileStmt(env, pid, x, ownerOf(user), t), readingStmt(env, pid, 'file', ownerOf(user), t, x.numbers)]); }
  await log(env, user.login_id, 'post_logged', 'post', pid, 'from file');
  return json({ id: pid, numbers: x.numbers });
}
const OTHER_POST = 'This file is for a different post. Check you exported the right one.';
async function postStatsFile(env, user, pid, req) {
  const b = await readJson(req);
  const post = await env.DB.prepare('SELECT id, status, url, li_urn FROM posts WHERE id = ?').bind(pid).first();
  if (!post) return bad('Not found.', 404);
  if (post.status !== 'published') return bad('Numbers go on a post once it is live.', 409);
  const r = await fileFrom(b); if (r.err) return bad(r.err);
  const x = r.v, ours = [post.url, post.li_urn];
  if (ours.some((u) => postIdsOf(u).length)) { if (!sameLinkedInPost(ours, x.url) && !isTwin(ours, [x.url])) return bad(OTHER_POST, 409); }
  else if (await postByLinkedIn(env, x.url, pid)) return bad(OTHER_POST, 409);
  { const t = nowIso(); await env.DB.batch([statsFileStmt(env, pid, x, ownerOf(user), t), readingStmt(env, pid, 'file', ownerOf(user), t, x.numbers)]); }
  await log(env, user.login_id, 'post_stats_file', 'post', pid);
  return json({ ok: true, numbers: x.numbers });
}
/** 1.9.27: many export files at once. Each file finds its live post by the post link inside it. */
async function postsStatsFile(env, user, req) {
  const b = await readJson(req);
  const r = await fileFrom(b); if (r.err) return bad(r.err);
  const x = r.v, post = await postByLinkedIn(env, x.url);
  if (!post) return json({ error: 'This post is not in UNS yet. Save it with the button first, or add it in the Calendar.', url: x.url }, 404);
  const cur = await env.DB.prepare('SELECT status FROM posts WHERE id = ?').bind(post.id).first();
  if (!cur || cur.status !== 'published') return bad('Numbers go on a post once it is live.', 409);
  const t = nowIso();
  await env.DB.batch([statsFileStmt(env, post.id, x, ownerOf(user), t), readingStmt(env, post.id, 'file', ownerOf(user), t, x.numbers)]);
  await log(env, user.login_id, 'post_stats_file', 'post', post.id, 'many files');
  return json({ post_id: post.id, numbers: x.numbers });
}
function numbersOut(s) {
  if (!s) return null;
  const o = {};
  for (const k of new Set([...STAT_KEYS, ...EXPORT_KEYS])) o[k] = Number.isFinite(s[k]) ? s[k] : null;
  let v = []; try { v = JSON.parse(s.viewers || '[]'); } catch { v = []; }
  return { ...o, viewers: Array.isArray(v) ? v : [], source: s.source || 'typed', updated_at: s.updated_at, updated_by: s.updated_by };
}
/** Every 5 minutes: a post live for 24 hours with no numbers gets one Inbox reminder. Claimed first, so it is sent once. */
async function numbersTick(env, now = Date.now()) {
  const before = new Date(now - 24 * 3600000).toISOString(), t = new Date(now).toISOString();
  const rows = (await env.DB.prepare("SELECT p.id, p.ref_no, p.title, p.client_id FROM posts p WHERE p.status = 'published' AND p.numbers_nudged_at IS NULL AND p.published_at IS NOT NULL AND p.published_at < ? AND NOT EXISTS (SELECT 1 FROM post_stats s WHERE s.post_id = p.id) LIMIT 100").bind(before).all()).results;
  for (const p of rows) {
    const c = await env.DB.prepare('UPDATE posts SET numbers_nudged_at = ? WHERE id = ? AND numbers_nudged_at IS NULL').bind(t, p.id).run();
    if (!c.meta || c.meta.changes < 1) continue;
    await env.DB.prepare("INSERT INTO inbox_items(id,kind,text,post_id,client_id,read,created_by,created_at) VALUES (?,'note',?,?,?,0,NULL,?)")
      .bind(id('ib_'), str(refLabel(p.ref_no) + ' "' + p.title + '" has been live for a day. Add its numbers: type them or upload the LinkedIn export file.', 1000), p.id, p.client_id || null, t).run();
  }
}

// ---------- 1.9.10: Save to UNS, the Chrome button on LinkedIn posts ----------
// A founder makes a button key in My account. The button sends only that key: no cookie, so the app's other routes never open to it.
async function saveKeysList(env, user) {
  const r = await env.DB.prepare('SELECT id, label, created_at, last_used_at FROM save_keys WHERE user_id = ? AND revoked = 0 ORDER BY created_at DESC LIMIT 20').bind(user.id).all();
  return json({ keys: r.results });
}
async function saveKeyCreate(env, user, req) {
  const b = await readJson(req);
  const label = str(b.label, 60) || 'Chrome';
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM save_keys WHERE user_id = ? AND revoked = 0').bind(user.id).first();
  if (n && n.n >= 10) return bad('You have 10 button keys. Switch one off first.', 409);
  const key = 'uk_' + randomHex(32), kid = id('uk_'), t = nowIso();
  await env.DB.prepare('INSERT INTO save_keys(id,user_id,key_hash,label,created_at,revoked) VALUES (?,?,?,?,?,0)').bind(kid, user.id, await sha256hex(key), label, t).run();
  await log(env, user.login_id, 'save_key_created', 'user', user.id, label);
  return json({ id: kid, key, label });
}
async function saveKeyRevoke(env, user, kid) {
  const r = await env.DB.prepare('UPDATE save_keys SET revoked = 1 WHERE id = ? AND user_id = ? AND revoked = 0').bind(kid, user.id).run();
  if (!r.meta || r.meta.changes < 1) return bad('Not found.', 404);
  await log(env, user.login_id, 'save_key_revoked', 'user', user.id, kid);
  return json({ ok: true });
}
async function saveKeyUser(env, req) {
  const a = req.headers.get('authorization') || '', k = a.startsWith('Bearer ') ? a.slice(7).trim() : '';
  if (!isSaveKey(k)) return null;
  const h = await sha256hex(k);
  const u = await env.DB.prepare("SELECT u.id, u.login_id, u.name, u.role, u.active FROM save_keys s JOIN users u ON u.id = s.user_id WHERE s.key_hash = ? AND s.revoked = 0").bind(h).first();
  if (!u || !u.active || u.role !== 'founder') return null;
  await env.DB.prepare('UPDATE save_keys SET last_used_at = ? WHERE key_hash = ?').bind(nowIso(), h).run();
  return u;
}
async function whoseSources(env) {
  const [us, cl, li] = await Promise.all([
    env.DB.prepare("SELECT id, name FROM users WHERE role = 'founder' AND active = 1").all(),
    env.DB.prepare("SELECT id, name, linkedin_slug FROM clients WHERE stage <> 'ended' ORDER BY name").all(),
    env.DB.prepare('SELECT owner_kind, owner_id, name FROM linkedin_connections').all()
  ]);
  const short = new Map(us.results.map((u) => [u.id, ownerOf(u)]));
  return {
    founders: us.results.map((u) => ({ short: ownerOf(u), full: u.name })).filter((f) => OWNERS.includes(f.short)),
    clients: cl.results,
    linked: li.results.map((l) => ({ owner_kind: l.owner_kind, owner_id: l.owner_id, name: l.name, short: l.owner_kind === 'user' ? short.get(l.owner_id) : null }))
  };
}
async function saveRoutes(env, req, api, method) {
  const user = await saveKeyUser(env, req);
  if (!user) return bad('Add your UNS button key in the button settings. Make one in the app, My account.', 401);
  let m;
  if (api === '/save/whose' && method === 'GET') {
    const s = await whoseSources(env);
    return json({ me: ownerOf(user), founders: OWNERS, clients: s.clients.map((c) => ({ id: c.id, name: c.name })) });
  }
  if (api === '/save/linkedin' && method === 'POST') return saveLinkedIn(env, user, req);
  if (api === '/save/numbers' && method === 'POST') return saveNumbers(env, user, req);   // 1.9.27
  if (api === '/save/numbers-bulk' && method === 'POST') return saveNumbersBulk(env, user, req);   // 1.9.37
  if (api === '/save/inspiration' && method === 'POST') return saveInspiration(env, user, req);
  if ((m = api.match(/^\/save\/inspiration\/([\w]+)\/image$/)) && method === 'POST') return inspImage(env, user, m[1], req);
  if ((m = api.match(/^\/save\/linkedin\/([\w]+)\/image$/)) && method === 'POST') {
    const post = await env.DB.prepare('SELECT status FROM posts WHERE id = ?').bind(m[1]).first();
    if (!post) return bad('Not found.', 404);
    if (post.status !== 'published') return bad('The button only adds images to live posts.', 409);
    return fileUpload(env, user, m[1], req);
  }
  return bad('Not found.', 404);
}
async function saveLinkedIn(env, user, req) {
  const b = await readJson(req);
  const c = cleanSave(b); if (c.err) return bad(c.err);
  const x = c.v;
  let w0 = null;   // whose it is, when the button says or the name tells us
  if (('for_founder' in b && b.for_founder) || ('client_id' in b && b.client_id)) { w0 = await whoseFields(env, b); if (w0.err) return bad(w0.err, w0.status || 400); }
  else { const g = guessWhose(x.author, await whoseSources(env), typeof b.author_url === 'string' ? b.author_url : null); if (g) w0 = { client_id: g.client_id || null, for_founder: g.for_founder || null }; }
  const hint = formatFromHint(b.format);   // 1.9.37: video, document or article, as the button saw it on the page
  const old = await postByLinkedIn(env, x.url, null, { owner: w0 });
  if (old) {
    const cur = await env.DB.prepare('SELECT id, body, version, client_id, for_founder, post_type FROM posts WHERE id = ?').bind(old.id).first();
    if (hint) { const up = upgradeType(cur.post_type, hint); if (up !== (cur.post_type || 'text')) await env.DB.prepare('UPDATE posts SET post_type = ? WHERE id = ? AND post_type IS ?').bind(up, cur.id, cur.post_type).run(); }
    // 1.9.27: an empty text, or the short start the analytics page gave, is replaced by the full text (1.9.28.1: line breaks and flags may differ)
    const have = (cur.body || '').trim();
    if (isFullerText(have, x.text)) await env.DB.batch([
      env.DB.prepare("UPDATE posts SET body = ?, updated_at = ? WHERE id = ? AND COALESCE(body, '') = ?").bind(x.text, nowIso(), cur.id, cur.body || ''),
      env.DB.prepare('UPDATE post_versions SET body = ? WHERE post_id = ? AND n = ?').bind(x.text, cur.id, cur.version)
    ]);
    const files = await env.DB.prepare('SELECT COUNT(*) AS n FROM post_files WHERE post_id = ?').bind(cur.id).first();
    return json({ id: cur.id, created: false, whose: cur.client_id ? { client_id: cur.client_id } : { for_founder: cur.for_founder }, has_files: !!(files && files.n) });
  }
  const w = w0;
  if (!w) return json({ error: 'Whose post is this? Pick a person or a client.', needs_whose: true }, 400);
  const made = await makeSaved(env, user, w, x, hint || 'text');
  return json({ id: made.id, created: made.created, whose: w, has_files: false });
}
/** A live post from the button: its day and time come from the post id. */
async function makeSaved(env, user, w, x, postType = 'text') {
  const at = x.at || nowIso(), zone = DEFAULT_TZ;
  const local = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(at));
  const pt = Object.fromEntries(local.map((p) => [p.type, p.value]));
  const day = pt.year + '-' + pt.month + '-' + pt.day, time = pt.hour + ':' + pt.minute;
  const recent = Date.now() - Date.parse(at) < 24 * 3600000;
  const firstLine = (x.text.split('\n').find((l) => l.trim()) || '').trim();
  const title = (firstLine ? firstLine.slice(0, 80) : 'LinkedIn post ' + day);
  const pid = await insertLogged(env, user, w, { url: x.url, date: day, time, tz: zone, title, body: x.text, publishedAt: at, nudge: recent, postType });
  if (!pid) { const o = await postByLinkedIn(env, x.url); return { id: o && o.id, created: false }; }
  await log(env, user.login_id, 'post_saved_from_linkedin', 'post', pid);
  return { id: pid, created: true };
}
/** 1.9.27: numbers from LinkedIn's Post analytics page, sent by the button as the page text. The post is found by its
    link (or made, when it is not in UNS yet); only the numbers the page shows are changed. Each saving is a reading. */
async function saveNumbers(env, user, req) {
  const b = await readJson(req);
  if (!b || typeof b !== 'object' || Array.isArray(b)) return bad('Nothing was sent.');
  if (typeof b.text !== 'string') return bad('Open the Post analytics page and press the button again.');
  if (b.text.length > PAGE_MAX) return bad('That page is too long to be a Post analytics page.');
  const pg = readLiPage(b.text); if (pg.err) return bad(pg.err);
  const c = cleanSave({ url: b.url, text: pg.snippet, author: pg.author }); if (c.err) return bad(c.err);
  const x = c.v;
  let post = await postByLinkedIn(env, x.url), created = false;
  if (!post) {
    let w = null;
    if (('for_founder' in b && b.for_founder) || ('client_id' in b && b.client_id)) { w = await whoseFields(env, b); if (w.err) return bad(w.err, w.status || 400); }
    else { const g = guessWhose(x.author, await whoseSources(env)); if (g) w = { client_id: g.client_id || null, for_founder: g.for_founder || null }; }
    if (!w) return json({ error: 'Whose post is this? Pick a person or a client.', needs_whose: true }, 400);
    const made = await makeSaved(env, user, w, x);
    if (!made.id) return bad('Could not save this post. Try again.', 409);
    post = { id: made.id }; created = made.created;
  }
  const cur = await env.DB.prepare('SELECT id, status, client_id, for_founder FROM posts WHERE id = ?').bind(post.id).first();
  if (!cur || cur.status !== 'published') return bad('Numbers go on a post once it is live.', 409);
  const keys = Object.keys(pg.numbers).filter((k) => pg.numbers[k] !== null), t = nowIso(), by = ownerOf(user);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO post_stats(post_id,' + keys.join(',') + ",source,updated_by,updated_at) VALUES (?," + keys.map(() => '?').join(',') + ",'page',?,?) ON CONFLICT(post_id) DO UPDATE SET "
      + keys.map((k) => k + '=excluded.' + k).join(', ') + ", source='page', updated_by=excluded.updated_by, updated_at=excluded.updated_at").bind(cur.id, ...keys.map((k) => pg.numbers[k]), by, t),
    readingStmt(env, cur.id, 'page', by, t, Object.fromEntries(keys.map((k) => [k, pg.numbers[k]])))
  ]);
  await log(env, user.login_id, 'post_stats_page', 'post', cur.id);
  return json({ post_id: cur.id, created, whose: cur.client_id ? { client_id: cur.client_id } : { for_founder: cur.for_founder }, numbers: pg.numbers });
}
/** 1.9.37: the whole table of LinkedIn's Post performance page, one row per post, from the button. Each row finds its post by
    its link. A post that is not in UNS is counted and never made (the table holds no full text); one not live is left alone.
    Only the numbers the row has are changed, and each saving is a reading, the same as the single page. */
async function saveNumbersBulk(env, user, req) {
  const b = await readJson(req);
  const t = readLiTable(b.head, b.rows); if (t.err) return bad(t.err);
  const found = new Map(); let notFound = 0;
  for (const r of t.rows) {
    const p = await postByLinkedIn(env, r.url);
    if (!p) { notFound++; continue; }
    found.set(p.id, r.numbers);   // the same post twice in one table: the last row wins
  }
  const ids = [...found.keys()], live = new Set();
  if (ids.length) for (const x of (await env.DB.prepare('SELECT id, status FROM posts WHERE id IN (' + ids.map(() => '?').join(',') + ')').bind(...ids).all()).results) if (x.status === 'published') live.add(x.id);
  const at = nowIso(), by = ownerOf(user), stmts = []; let updated = 0, notLive = 0;
  for (const [pid, n] of found) {
    if (!live.has(pid)) { notLive++; continue; }
    const keys = Object.keys(n).filter((k) => n[k] !== null);
    stmts.push(env.DB.prepare('INSERT INTO post_stats(post_id,' + keys.join(',') + ",source,updated_by,updated_at) VALUES (?," + keys.map(() => '?').join(',') + ",'page',?,?) ON CONFLICT(post_id) DO UPDATE SET "
      + keys.map((k) => k + '=excluded.' + k).join(', ') + ", source='page', updated_by=excluded.updated_by, updated_at=excluded.updated_at").bind(pid, ...keys.map((k) => n[k]), by, at));
    stmts.push(readingStmt(env, pid, 'page', by, at, Object.fromEntries(keys.map((k) => [k, n[k]]))));
    updated++;
  }
  if (stmts.length) await env.DB.batch(stmts);
  if (updated) await log(env, user.login_id, 'post_stats_page_bulk', 'post', String(updated));
  return json({ ok: true, updated, not_found: notFound, not_live: notLive, bad: t.bad, empty: t.empty });
}
/** 1.9.27: one saving of numbers, kept so growth shows. The same numbers as the last reading are not kept twice. */
function readingStmt(env, pid, source, by, at, numbers) {
  const n = JSON.stringify(numbers);
  return env.DB.prepare("INSERT INTO post_stat_readings(post_id, at, by, source, numbers) SELECT ?, ?, ?, ?, ? WHERE COALESCE((SELECT numbers FROM post_stat_readings WHERE post_id = ? ORDER BY id DESC LIMIT 1), '') <> ?")
    .bind(pid, at, by, source, n, pid, n);
}
const liProfileUrl = (slug) => (slug ? 'https://www.linkedin.com/in/' + encodeURIComponent(slug) + '/' : null);
async function readingsOf(env, pid) {
  const r = await env.DB.prepare('SELECT at, by, source, numbers FROM post_stat_readings WHERE post_id = ? ORDER BY id DESC LIMIT 30').bind(pid).all();
  return r.results.map((x) => { let n = {}; try { n = JSON.parse(x.numbers); } catch { n = {}; } return { at: x.at, by: x.by, source: x.source, numbers: n }; });
}

// ---------- 1.9.12: Inspiration, posts we like from anyone ----------
const INSP_MATCH = 'instr(url, ?) > 0';
async function inspByLinkedIn(env, u) {
  const ids = postIdsOf(u); if (!ids.length) return null;
  const rows = (await env.DB.prepare('SELECT id, url, deleted FROM inspiration WHERE ' + ids.map(() => INSP_MATCH).join(' OR ') + ' LIMIT 10').bind(...ids).all()).results;
  return rows.find((r) => sameLinkedInPost([r.url], u)) || null;
}
/** From the button: save a post we like. Saving it again finds it (and brings it back if it was removed). */
async function saveInspiration(env, user, req) {
  const b = await readJson(req);
  const c = cleanSave(b); if (c.err) return bad(c.err);
  const x = c.v, ids = postIdsOf(x.url), profile = profileLink(b.author_url);
  const old = await inspByLinkedIn(env, x.url);
  if (old) {
    if (profile) await env.DB.prepare('UPDATE inspiration SET author_url = ? WHERE id = ? AND author_url IS NULL').bind(profile, old.id).run();
    if (old.deleted) await env.DB.prepare('UPDATE inspiration SET deleted = 0, saved_by = ?, saved_at = ? WHERE id = ?').bind(ownerOf(user), nowIso(), old.id).run();
    const f = await env.DB.prepare('SELECT COUNT(*) AS n FROM inspiration_files WHERE insp_id = ?').bind(old.id).first();
    return json({ id: old.id, created: false, has_files: !!(f && f.n) });
  }
  const iid = id('in_'), t = nowIso();
  const r = await env.DB.prepare('INSERT INTO inspiration(id,url,author,text,posted_at,saved_by,saved_at,author_url,deleted) SELECT ?,?,?,?,?,?,?,?,0 WHERE NOT EXISTS (SELECT 1 FROM inspiration WHERE ' + ids.map(() => INSP_MATCH).join(' OR ') + ')')
    .bind(iid, x.url, x.author || null, x.text || '', x.at, ownerOf(user), t, profile, ...ids).run();
  if (!r.meta || r.meta.changes < 1) { const o = await inspByLinkedIn(env, x.url); return json({ id: o && o.id, created: false, has_files: false }); }
  await log(env, user.login_id, 'inspiration_saved', 'inspiration', iid);
  return json({ id: iid, created: true, has_files: false });
}
async function inspImage(env, user, iid, req) {
  if (+(req.headers.get('content-length') || 0) > MAX_FILE_BYTES) return bad('Files can be up to 15 MB.', 413);
  const it = await env.DB.prepare('SELECT id FROM inspiration WHERE id = ?').bind(iid).first();
  if (!it) return bad('Not found.', 404);
  const buf = new Uint8Array(await req.arrayBuffer());
  if (buf.length > MAX_FILE_BYTES) return bad('Files can be up to 15 MB.', 413);
  const mime = sniffType(buf);
  if (!mime || kindOf(mime) !== 'image') return bad('Only images can be added to an idea.', 415);
  const real = imageSize(buf), fid = id('if_'), key = 'inspiration/' + iid + '/' + fid, t = nowIso();
  await env.FILES.put(key, buf, { httpMetadata: { contentType: mime } });
  const ins = await env.DB.prepare('INSERT INTO inspiration_files(id,insp_id,mime,size,r2_key,w,h,position,created_at) SELECT ?,?,?,?,?,?,?,(SELECT COALESCE(MAX(position),-1)+1 FROM inspiration_files WHERE insp_id = ?),? WHERE (SELECT COUNT(*) FROM inspiration_files WHERE insp_id = ?) < ?')
    .bind(fid, iid, mime, buf.length, key, real ? real.w : null, real ? real.h : null, iid, t, iid, MAX_IMAGES).run();
  if (!ins.meta || ins.meta.changes < 1) { await env.FILES.delete(key); return bad('An idea keeps up to 20 images.', 409); }
  return json({ id: fid });
}
async function inspList(env) {
  const [it, fl, us, fp] = await Promise.all([
    env.DB.prepare('SELECT id, url, author, author_url, text, posted_at, tag, note, fav, saved_by, saved_at FROM inspiration WHERE deleted = 0 ORDER BY saved_at DESC LIMIT 1000').all(),
    env.DB.prepare('SELECT f.id, f.insp_id, f.w, f.h FROM inspiration_files f JOIN inspiration i ON i.id = f.insp_id WHERE i.deleted = 0 ORDER BY f.position').all(),
    env.DB.prepare('SELECT inspiration_id, COUNT(*) AS n FROM posts WHERE inspiration_id IS NOT NULL GROUP BY inspiration_id').all(),
    env.DB.prepare('SELECT name_key FROM inspiration_people').all()
  ]);
  const files = new Map(), used = new Map(us.results.map((u) => [u.inspiration_id, u.n]));
  for (const f of fl.results) { if (!files.has(f.insp_id)) files.set(f.insp_id, []); files.get(f.insp_id).push({ id: f.id, w: f.w, h: f.h }); }
  return json({ items: it.results.map((x) => ({ ...x, fav: !!x.fav, files: files.get(x.id) || [], used: used.get(x.id) || 0 })), fav_people: fp.results.map((r) => r.name_key) });
}
/** 1.9.51: star a person we like. Only someone with a saved post can be starred; a double press keeps one row. */
async function inspPerson(env, user, req) {
  const c = cleanPerson(await readJson(req)); if (c.err) return bad(c.err);
  if (!c.v.fav) { await env.DB.prepare('DELETE FROM inspiration_people WHERE name_key = ?').bind(c.v.key).run(); return json({ ok: true }); }
  const names = (await env.DB.prepare('SELECT DISTINCT author FROM inspiration WHERE deleted = 0 AND author IS NOT NULL').all()).results;
  if (!names.some((r) => personKey(r.author) === c.v.key)) return bad('Not found.', 404);
  await env.DB.prepare('INSERT OR IGNORE INTO inspiration_people(name_key,name,added_by,added_at) VALUES (?,?,?,?)').bind(c.v.key, c.v.name, ownerOf(user), nowIso()).run();
  return json({ ok: true });
}
async function inspFile(env, iid, fid) {
  const row = await env.DB.prepare('SELECT f.* FROM inspiration_files f JOIN inspiration i ON i.id = f.insp_id WHERE f.id = ? AND f.insp_id = ? AND i.deleted = 0').bind(fid, iid).first();
  if (!row) return bad('Not found.', 404);
  const obj = await env.FILES.get(row.r2_key);
  if (!obj) return bad('Not found.', 404);
  return fileResponse(obj, { mime: row.mime, size: row.size, name: 'inspiration-image', kind: 'image' });
}
async function inspEdit(env, user, iid, req) {
  const b = await readJson(req);
  const c = cleanInspEdit(b); if (c.err) return bad(c.err);
  const set = [], vals = [];
  for (const k of Object.keys(c.v)) { set.push(k + ' = ?'); vals.push(c.v[k]); }
  const r = await env.DB.prepare('UPDATE inspiration SET ' + set.join(', ') + ' WHERE id = ? AND deleted = 0').bind(...vals, iid).run();
  if (!r.meta || r.meta.changes < 1) return bad('Not found.', 404);
  return json({ ok: true });
}
async function inspDelete(env, user, iid) {
  const r = await env.DB.prepare('UPDATE inspiration SET deleted = 1 WHERE id = ? AND deleted = 0').bind(iid).run();
  if (!r.meta || r.meta.changes < 1) return bad('Not found.', 404);
  await log(env, user.login_id, 'inspiration_removed', 'inspiration', iid);
  return json({ ok: true });
}
/** Use this: a new empty draft for one of us or a client, linked back to the idea. */
async function inspUse(env, user, iid, req) {
  const b = await readJson(req);
  const it = await env.DB.prepare('SELECT id, author FROM inspiration WHERE id = ? AND deleted = 0').bind(iid).first();
  if (!it) return bad('Not found.', 404);
  const w = await whoseFields(env, b); if (w.err) return bad(w.err, w.status || 400);
  const pid = id('po_'), t = nowIso(), title = str('Idea from ' + (it.author || 'LinkedIn'), 160);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO posts(id,client_id,for_founder,title,body,status,owner,post_type,version,ref_no,inspiration_id,created_by,created_at,updated_at) VALUES (?,?,?,?,'','draft',?,'text',1,(SELECT COALESCE(MAX(ref_no),0)+1 FROM posts),?,?,?,?)")
      .bind(pid, w.client_id, w.for_founder, title, ownerOf(user), iid, ownerOf(user), t, t),
    env.DB.prepare("INSERT INTO post_versions(post_id,n,body,at,by,source) VALUES (?,1,'',?,?,'us')").bind(pid, t, ownerOf(user))
  ]);
  await log(env, user.login_id, 'inspiration_used', 'post', pid, iid);
  return json({ id: pid });
}

// ---------- 1.9.13: a client's own sign-in and space ----------
// A founder gives a client a sign-in (role client, tied to one client). She sets her own password with a 7 day setup link,
// signs in, and lands in her space: the same space as the private link, every query tied to her client_id.
const SETUP_DAYS = 7;
async function newSetupLink(env, uid) {
  const tok = randomHex(24);
  await env.DB.batch([
    env.DB.prepare('UPDATE reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL').bind(nowIso(), uid),
    env.DB.prepare('INSERT INTO reset_tokens(token_hash,user_id,expires_at) VALUES (?,?,?)').bind(await sha256hex(tok), uid, new Date(Date.now() + SETUP_DAYS * 864e5).toISOString())
  ]);
  return '/app/reset.html#' + tok;
}
async function clientSigninCreate(env, user, cid, req) {
  const b = await readJson(req);
  const c = await env.DB.prepare('SELECT id, name FROM clients WHERE id = ?').bind(cid).first();
  if (!c) return bad('Not found.', 404);
  const loginId = typeof b.login_id === 'string' ? b.login_id.trim().toLowerCase() : '';
  if (!/^[a-z0-9._-]{3,30}$/.test(loginId)) return bad('Sign-in ID: 3 to 30 letters, numbers, dot, dash or underscore.');
  const email = typeof b.email === 'string' && b.email.trim() ? b.email.trim().slice(0, 160) : null;
  if (email && !emailOk(email)) return bad('That email does not look right.');
  if (await env.DB.prepare("SELECT id FROM users WHERE role = 'client' AND client_id = ?").bind(cid).first()) return bad('This client already has a sign-in. Make a new setup link instead.', 409);
  const uid = id('u_'), salt = newSalt();
  try {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO users(id,login_id,name,role,is_dev,client_id,email) VALUES (?,?,?,'client',0,?,?)").bind(uid, loginId, str(c.name, 60), cid, email),
      env.DB.prepare('INSERT INTO credentials(user_id,password_hash,salt,iterations,must_reset) VALUES (?,?,?,?,1)').bind(uid, await hashPassword(randomHex(32), salt), salt, ITERATIONS)
    ]);
  } catch (e) {
    if (String(e).includes('UNIQUE')) return bad('That sign-in ID is taken.', 409);
    throw e;
  }
  const path = await newSetupLink(env, uid);
  await log(env, user.login_id, 'client_signin_created', 'client', cid, loginId);
  return json({ login_id: loginId, path, expires_days: SETUP_DAYS });
}
async function clientSigninOff(env, user, cid) {
  const u = await env.DB.prepare("SELECT id FROM users WHERE role = 'client' AND client_id = ?").bind(cid).first();
  if (!u) return bad('Not found.', 404);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET active = 0 WHERE id = ?').bind(u.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id),
    env.DB.prepare('UPDATE reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL').bind(nowIso(), u.id)
  ]);
  await log(env, user.login_id, 'client_signin_off', 'client', cid);
  return json({ ok: true });
}
/** A new setup link: she sets a new password with it (the old one stops), and a switched-off sign-in comes back on. */
async function clientSigninLink(env, user, cid) {
  const u = await env.DB.prepare("SELECT id, login_id FROM users WHERE role = 'client' AND client_id = ?").bind(cid).first();
  if (!u) return bad('Not found.', 404);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET active = 1 WHERE id = ?').bind(u.id),
    env.DB.prepare('UPDATE credentials SET must_reset = 1 WHERE user_id = ?').bind(u.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id)
  ]);
  const path = await newSetupLink(env, u.id);
  await log(env, user.login_id, 'client_signin_link', 'client', cid);
  return json({ login_id: u.login_id, path, expires_days: SETUP_DAYS });
}
/** She suggests a post on a day of her calendar: her Draft 1, in her own words. */
async function doorSuggest(env, ctx, req) {
  const x = await doorLoad(env, req); if (x.res) return x.res;
  const b = await readJson(req);
  const c = cleanSuggestion(b, todayStr()); if (c.err) return bad(c.err);
  const since = new Date(Date.now() - 864e5).toISOString();
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM posts WHERE client_id = ? AND suggested = 1 AND created_at > ?').bind(x.client.id, since).first();
  if (n && n.n >= SUGGEST_PER_DAY) return bad('That is a lot of ideas for one day. Send the rest tomorrow, or message us.', 429);
  const pid = id('po_'), t = nowIso(), title = suggestTitle(c.v.text, c.v.date);
  const owner = OWNERS.includes(x.client.owner) ? x.client.owner : OWNERS[0], by = 'client: ' + str(x.client.name, 60);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO posts(id,client_id,for_founder,title,body,status,owner,scheduled_date,post_time,tz,post_type,version,ref_no,created_by,created_at,updated_at,suggested) VALUES (?,?,NULL,?,?,'draft',?,?,?,NULL,'text',1,(SELECT COALESCE(MAX(ref_no),0)+1 FROM posts),?,?,?,1)")
      .bind(pid, x.client.id, title, c.v.text, owner, c.v.date, c.v.time, by, t, t),
    env.DB.prepare("INSERT INTO post_versions(post_id,n,body,at,by,source) VALUES (?,1,?,?,?,'client')").bind(pid, c.v.text, t, by)
  ]);
  const row = await env.DB.prepare('SELECT ref_no FROM posts WHERE id = ?').bind(pid).first();
  const msg = refLabel(row && row.ref_no) + ' "' + title + '": ' + x.client.name + ' suggested a post for ' + c.v.date + '.';
  await env.DB.prepare("INSERT INTO inbox_items(id,kind,text,post_id,client_id,read,created_by,created_at) VALUES (?,'note',?,?,?,0,NULL,?)").bind(id('ib_'), str(msg, 1000), pid, x.client.id, t).run();
  if (ctx) ctx.waitUntil(notify(env, 'alerts', msg));
  await log(env, by, 'post_suggested', 'post', pid, c.v.date);
  return json({ id: pid });
}
/** A photo for her own idea, until we start editing it. */
async function doorSuggestFile(env, req, pid) {
  const x = await doorLoad(env, req); if (x.res) return x.res;
  const post = typeof pid === 'string' && pid.length < 40 ? await env.DB.prepare('SELECT id, suggested, status, version FROM posts WHERE id = ? AND client_id = ?').bind(pid, x.client.id).first() : null;
  if (!post) return bad('Not found.', 404);
  if (!post.suggested) return bad('You can add photos to your own ideas.', 403);
  if (post.status !== 'draft' || post.version !== 1) return bad('We have started on this one. Send the photo to us instead.', 409);
  return fileUpload(env, { login_id: 'client: ' + x.client.name, name: x.client.name }, pid, req);
}
/** Email an approval link to the client's sign-in email. Only a live link of this very post can be sent. */
async function postLinkEmail(env, user, pid, req) {
  const b = await readJson(req);
  const post = await env.DB.prepare('SELECT id, title, client_id FROM posts WHERE id = ?').bind(pid).first();
  if (!post) return bad('Not found.', 404);
  if (!post.client_id) return bad('Our own posts need no approval.', 409);
  const m = /\/app\/r\/(pl_[0-9a-f]{64})$/.exec(typeof b.url === 'string' ? b.url : '');
  if (!m) return bad('That is not an approval link.');
  const lk = await env.DB.prepare('SELECT id FROM post_links WHERE token_hash = ? AND post_id = ? AND revoked = 0 AND expires_at > ?').bind(await sha256hex(m[1]), pid, nowIso()).first();
  if (!lk) return bad('That link is not live any more. Make a new one.', 409);
  const u = await env.DB.prepare("SELECT email FROM users WHERE role = 'client' AND client_id = ? AND active = 1").bind(post.client_id).first();
  if (!u || !u.email) return bad('No email on file for this client. Add it when you give them a sign-in, or send the link by WhatsApp.', 409);
  const c = await env.DB.prepare('SELECT name FROM clients WHERE id = ?').bind(post.client_id).first();
  const safeUrl = new URL(req.url).origin + '/app/r/' + m[1];   // always our own address, whatever was sent
  try { await sendMail(env, { to: u.email, subject: 'A post is ready for your yes', text: approvalMessage({ client: c && c.name, url: safeUrl, title: post.title }) }); }
  catch { return bad('The email could not be sent right now. Send the link by WhatsApp instead.', 503); }
  await log(env, user.login_id, 'post_link_emailed', 'post', pid);
  return json({ ok: true });
}
/** Every 5 minutes: an approved scheduled client post whose time has come goes out on her LinkedIn, through Publish now.
    1.9.16: our own scheduled posts (Tabish, Ali, Mehak) go out the same way on the founder's own LinkedIn, with no approval. */
const AUTO_USER = { id: 'auto', login_id: 'auto-publish', name: 'Auto publish', role: 'founder' };
async function publishTick(env, ctx, now = Date.now()) {
  const rows = (await env.DB.prepare("SELECT p.*, COALESCE(c.name, p.for_founder) AS client_name FROM posts p LEFT JOIN clients c ON c.id = p.client_id WHERE p.status = 'scheduled' AND p.auto_tries < 3 AND ((p.client_id IS NOT NULL AND p.approved_version = p.version) OR (p.client_id IS NULL AND p.for_founder IS NOT NULL)) LIMIT 50").all()).results;
  for (const p of rows) {
    const d = dueToPublish(p, now);
    const ref = refLabel(p.ref_no) + ' "' + p.title + '"';
    const note = (text) => env.DB.prepare("INSERT INTO inbox_items(id,kind,text,post_id,client_id,read,created_by,created_at) VALUES (?,'note',?,?,?,0,NULL,?)").bind(id('ib_'), str(text, 1000), p.id, p.client_id, new Date(now).toISOString()).run();
    if (!d.due) {
      if (d.why === 'too_late' || d.why === 'scheduled_after_time') {   // more than a day late, or scheduled after its own time: never post it by surprise, ask a person once
        const c = await env.DB.prepare('UPDATE posts SET auto_tries = 3 WHERE id = ? AND auto_tries < 3').bind(p.id).run();
        if (c.meta && c.meta.changes) await note(d.why === 'too_late' ? ref + ' missed its time by more than a day, so it did not go out by itself. Publish it by hand or change its time.' : ref + ' was scheduled after its own time had passed, so it did not go out by itself. Publish it by hand or change its time.');
      }
      continue;
    }
    const claim = await env.DB.prepare('UPDATE posts SET auto_tries = auto_tries + 1 WHERE id = ? AND auto_tries = ?').bind(p.id, p.auto_tries || 0).run();
    if (!claim.meta || claim.meta.changes < 1) continue;   // another run took it
    const res = await postPublish(env, AUTO_USER, ctx, p.id, new Request('https://internal/publish', { method: 'POST', body: '{}' }));
    let j = {}; try { j = await res.json(); } catch { /* no body */ }
    if (res.status === 200) await note(ref + ' went out on ' + p.client_name + '\'s LinkedIn by itself at its time.');
    else if (res.status !== 409 || !/already going out|already live/i.test(j.error || '')) {
      await note(ref + ' could not go out by itself (try ' + ((p.auto_tries || 0) + 1) + ' of 3): ' + (j.error || 'LinkedIn said no') + ' It stays scheduled.');
      if (ctx) ctx.waitUntil(notify(env, 'alerts', ref + ' could not go out by itself: ' + (j.error || 'LinkedIn said no')));
    }
  }
}

// ---------- delivery: posts, templates, inbox, audits (1.8.2) ----------
// Strict text: absent -> not set, null -> empty, a string -> cut to length, anything else is refused (a list or object must never be stored).
function fld(b, k, n, trim = true) {
  if (!(k in b)) return { has: false };
  const v = b[k];
  if (v === null) return { has: true, v: '' };
  if (typeof v !== 'string') return { err: 'Bad ' + k + '.' };
  return { has: true, v: (trim ? v.trim() : v).slice(0, n) };
}
function fldOwner(b, extra = []) {
  if (!('owner' in b) || b.owner === null || b.owner === '') return { has: false };
  if (typeof b.owner !== 'string' || !(OWNERS.includes(b.owner) || extra.includes(b.owner))) return { err: 'Bad owner.' };
  return { has: true, v: b.owner };
}
function fldDate(b, k) {
  if (!(k in b)) return { has: false };
  if (b[k] === null || b[k] === '') return { has: true, v: null };
  if (!isRealDate(b[k])) return { err: 'Bad date.' };
  return { has: true, v: b[k] };
}
async function exists(env, table, v) {   // table names here are fixed strings in this file, never user input
  return typeof v === 'string' && v.length < 40 && !!(await env.DB.prepare('SELECT id FROM ' + table + ' WHERE id = ?').bind(v).first());
}
async function refField(env, b, k, table, label) {
  if (!(k in b) || b[k] === null || b[k] === '') return { has: k in b, v: null };
  if (!(await exists(env, table, b[k]))) return { err: 'That ' + label + ' was not found.' };
  return { has: true, v: b[k] };
}
const firstErr = (...rs) => { for (const r of rs) if (r && r.err) return r.err; return null; };

async function deliveryAll(env) {
  const [po, tp, ib, au, cl] = await Promise.all([
    env.DB.prepare('SELECT * FROM posts ORDER BY updated_at DESC LIMIT 1000').all(),
    env.DB.prepare('SELECT * FROM templates ORDER BY kind, title LIMIT 500').all(),
    env.DB.prepare('SELECT * FROM inbox_items ORDER BY created_at DESC, id LIMIT 300').all(),
    env.DB.prepare('SELECT * FROM audits ORDER BY created_at DESC LIMIT 300').all(),
    env.DB.prepare('SELECT id, name, stage, avatar_v, li_headline FROM clients ORDER BY name').all()
  ]);
  // 1.9.32: photo and headline of each post owner, for the LinkedIn preview
  const fu = (await env.DB.prepare("SELECT id, name, avatar_v, li_headline FROM users WHERE role = 'founder' AND active = 1").all()).results;
  const people = { founders: {}, clients: {} };
  for (const u of fu) { const k = ownerOf(u); if (OWNERS.includes(k)) people.founders[k] = { photo: u.avatar_v ? '/app/api/avatar/user/' + u.id + '?v=' + u.avatar_v : null, v: u.avatar_v || null, headline: u.li_headline || null }; }
  for (const c of cl.results) people.clients[c.id] = { photo: c.avatar_v ? '/app/api/avatar/client/' + c.id + '?v=' + c.avatar_v : null, v: c.avatar_v || null, headline: c.li_headline || null };
  const pf = (await env.DB.prepare('SELECT f.post_id, f.id, f.kind, f.mime, f.size, f.name, f.w, f.h, f.position FROM post_files f JOIN posts p ON p.id = f.post_id AND p.version = f.version ORDER BY f.position, f.created_at').all()).results;
  const byPost = {}; for (const f of pf) { const { post_id, ...rest } = f; (byPost[post_id] = byPost[post_id] || []).push(rest); }
  // 1.9.31: the client's newest change note on each post marked Changes asked (read from the Inbox, every row, not only the last 300)
  const fb = feedbackOf((await env.DB.prepare("SELECT i.id, i.kind, i.text, i.post_id, i.created_at FROM inbox_items i JOIN posts p ON p.id = i.post_id WHERE i.kind = 'feedback' AND p.status = 'feedback' ORDER BY i.created_at DESC LIMIT 2000").all()).results);
  return json({ people, today: todayStr(), posts: po.results.map((p) => ({ ...postOut(p), files: byPost[p.id] || [], feedback: openNote(p, fb[p.id]) })), templates: tp.results, inbox: ib.results.map((x) => ({ ...x, fb: parseFeedback(x) })), audits: au.results.map(a => ({ ...a, fixes: safeList(a.fixes) })), clients: cl.results, pillars: (await pillarRows(env)).results });
}
function safeList(s) { try { const v = JSON.parse(s); return Array.isArray(v) ? v : []; } catch { return []; } }

// ----- 1.9.30 Content pillars (founders only: the routes sit past the founders check)
const pillarRows = (env, key) => env.DB.prepare('SELECT id, owner_key, name, covers, color FROM content_pillars' + (key ? ' WHERE owner_key = ?' : '') + ' ORDER BY created_at, rowid LIMIT 500').bind(...(key ? [key] : [])).all();
const NOT_THEIRS = 'That pillar belongs to someone else, or it was deleted.';
async function pillarFits(env, pillarId, key) {
  return !!(await env.DB.prepare('SELECT 1 AS x FROM content_pillars WHERE id = ? AND owner_key = ?').bind(pillarId, key).first());
}
async function pillarsView(env, user, url) {
  const me = ownerOf(user);
  const who = parseWho(url.searchParams.get('who') || 'f:' + (OWNERS.includes(me) ? me : OWNERS[0]), OWNERS);
  if (!who) return bad('Bad person.');
  const date = url.searchParams.get('date') || todayStr();
  if (!isRealDate(date)) return bad('Bad date.');
  const [cl, counts] = await Promise.all([
    env.DB.prepare('SELECT id, name, stage FROM clients ORDER BY name').all(),
    env.DB.prepare('SELECT owner_key, COUNT(*) AS n FROM content_pillars GROUP BY owner_key').all()
  ]);
  if (who.clientId && !cl.results.some((c) => c.id === who.clientId)) return bad('Not found.', 404);
  const n = new Map(counts.results.map((x) => [x.owner_key, x.n]));
  const owners = OWNERS.map((o) => ({ who: 'f:' + o, name: o, client: false }))
    .concat(cl.results.filter((c) => c.stage !== 'ended' || n.has('c:' + c.id) || c.id === who.clientId).map((c) => ({ who: 'c:' + c.id, name: c.name, client: true })))
    .map((o) => ({ ...o, count: n.get(o.who) || 0 }));
  const pillars = (await pillarRows(env, who.key)).results;
  const posts = (await env.DB.prepare('SELECT p.id, p.ref_no, p.title, p.status, p.pillar_id, COALESCE(p.scheduled_date, substr(p.published_at, 1, 10)) AS day, s.impressions, s.reactions, s.comments, s.reposts FROM posts p LEFT JOIN post_stats s ON s.post_id = p.id WHERE '
    + (who.clientId ? 'p.client_id = ?' : 'p.client_id IS NULL AND p.for_founder = ?') + ' ORDER BY day IS NULL, day DESC, p.created_at DESC LIMIT 1000').bind(who.clientId || who.founder).all()).results;
  const ids = pillars.map((p) => p.id), wk = weekRange(date), mo = monthRange(date);
  const loose = posts.filter((p) => !ids.includes(p.pillar_id));
  return json({
    today: todayStr(), date, who: who.key, owners, pillars, colors: PILLAR_COLORS, max: MAX_PILLARS, min: MIN_PILLARS, min_for_best: MIN_FOR_BEST,
    week: mixOf(posts, ids, wk.from, wk.to), month: mixOf(posts, ids, mo.from, mo.to),
    untagged: loose.slice(0, 20).map((p) => ({ id: p.id, ref: refLabel(p.ref_no), title: p.title, status: p.status, date: p.day })), untagged_total: loose.length,
    performance: performanceOf(posts, ids)
  });
}
const SAME_NAME = 'They already have a pillar with that name.';
async function pillarCreate(env, user, req) {
  const b = await readJson(req);
  const who = parseWho(b.who, OWNERS);
  if (!who) return bad('Choose whose pillar it is.');
  const c = cleanPillar(b); if (c.err) return bad(c.err);
  if (who.clientId && !(await exists(env, 'clients', who.clientId))) return bad('Client not found.', 404);
  const pid = id('pl_'), t = nowIso();
  let r;
  try {
    // one statement: the count and the insert cannot be split by another request
    r = await env.DB.prepare('INSERT INTO content_pillars(id,owner_key,name,covers,color,created_by,created_at,updated_at) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM content_pillars WHERE owner_key = ?) < ?')
      .bind(pid, who.key, c.v.name, c.v.covers, c.v.color, ownerOf(user), t, t, who.key, MAX_PILLARS).run();
  } catch (e) { if (/UNIQUE/i.test(String(e && e.message))) return bad(SAME_NAME); throw e; }
  if (!r.meta.changes) return bad('Five pillars at most. Delete one first.');
  await log(env, user.login_id, 'pillar_created', 'pillar', pid, c.v.name);
  return json({ id: pid });
}
async function pillarUpdate(env, user, pid, req) {
  const b = await readJson(req);
  const c = cleanPillar(b, { partial: true }); if (c.err) return bad(c.err);
  const keys = Object.keys(c.v);   // only name, covers and color can come out of cleanPillar
  let r;
  try {
    r = await env.DB.prepare('UPDATE content_pillars SET ' + keys.map((k) => k + ' = ?').join(', ') + ', updated_at = ? WHERE id = ?').bind(...keys.map((k) => c.v[k]), nowIso(), pid).run();
  } catch (e) { if (/UNIQUE/i.test(String(e && e.message))) return bad(SAME_NAME); throw e; }
  if (!r.meta.changes) return bad('Not found.', 404);
  await log(env, user.login_id, 'pillar_updated', 'pillar', pid, keys.join(','));
  return json({ ok: true });
}
async function pillarDelete(env, user, pid) {
  const cur = await env.DB.prepare('SELECT name FROM content_pillars WHERE id = ?').bind(pid).first();
  if (!cur) return bad('Not found.', 404);
  const r = await env.DB.batch([
    env.DB.prepare('UPDATE posts SET pillar_id = NULL WHERE pillar_id = ?').bind(pid),
    env.DB.prepare('DELETE FROM content_pillars WHERE id = ?').bind(pid)
  ]);
  if (!r[1].meta.changes) return bad('Not found.', 404);
  await log(env, user.login_id, 'pillar_deleted', 'pillar', pid, cur.name);
  return json({ ok: true });
}

// ----- posts
const postOut = (p) => ({ ...p, ref: refLabel(p.ref_no), post_type: newType(p.post_type), logged: p.logged === 1 || p.logged === true });
function fldFounder(b) {
  if (!('for_founder' in b)) return { has: false };
  if (b.for_founder === null || b.for_founder === '') return { has: true, v: null };
  if (typeof b.for_founder !== 'string' || !OWNERS.includes(b.for_founder)) return { err: 'Bad founder.' };
  return { has: true, v: b.for_founder };
}
function fldTime(b) {
  if (!('post_time' in b)) return { has: false };
  if (b.post_time === null || b.post_time === '') return { has: true, v: null };
  if (!isTimeOfDay(b.post_time)) return { err: 'Bad time.' };
  return { has: true, v: b.post_time };
}
function fldTz(b) {
  if (!('tz' in b)) return { has: false };
  if (b.tz === null || b.tz === '') return { has: true, v: null };
  if (!isValidTimeZone(b.tz)) return { err: 'Bad time zone.' };
  return { has: true, v: b.tz };
}
function fldType(b) {
  if (!('post_type' in b) || b.post_type === null) return { has: false };
  if (typeof b.post_type !== 'string' || !POST_TYPES.includes(b.post_type)) return { err: 'Bad post type.' };
  return { has: true, v: b.post_type };
}
async function postCreate(env, user, req) {
  const b = await readJson(req);
  const title = fld(b, 'title', 160), body = fld(b, 'body', 3000, false), ow = fldOwner(b), sd = fldDate(b, 'scheduled_date'), fc = fld(b, 'first_comment', 1250, false);
  const tm = fldTime(b), tz = fldTz(b), ty = fldType(b), fo = fldFounder(b), st = fldStage(b), pl = fldPillar(b);
  const cid = await refField(env, b, 'client_id', 'clients', 'client');
  const err = firstErr(title, body, ow, sd, fc, tm, tz, ty, fo, cid, st, pl); if (err) return bad(err);
  if (!title.has || !title.v) return bad('Title needed.');
  if (cid.v && fo.v) return bad('A post belongs to a client or to a founder, not both.');
  if (!cid.v && !fo.v) return bad('Choose whose post it is first: a client or one of us.');
  const key = ownerKeyOf({ client_id: cid.v, for_founder: fo.v });
  if (pl.v && !(await pillarFits(env, pl.v, key))) return bad(NOT_THEIRS);
  let source = cid.v ? 'client' : 'us';
  if ('source' in b && b.source !== null) { if (b.source !== 'client' && b.source !== 'us') return bad('Bad source.'); source = b.source; }
  const pid = id('po_'), t = nowIso(), owner = ow.has ? ow.v : ownerOf(user), text = body.has ? body.v : '';
  await env.DB.batch([
    env.DB.prepare('INSERT INTO posts(id,client_id,for_founder,title,body,status,owner,scheduled_date,post_time,tz,first_comment,post_type,stage,pillar_id,version,ref_no,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,(SELECT id FROM content_pillars WHERE id = ? AND owner_key = ?),?,(SELECT COALESCE(MAX(ref_no),0)+1 FROM posts),?,?,?)')
      .bind(pid, cid.v, fo.has ? fo.v : null, title.v, text, 'draft', owner, sd.has ? sd.v : null, tm.has ? tm.v : null, tz.has ? tz.v : null, fc.has ? fc.v : null, ty.has ? ty.v : 'text', st.has ? st.v : null, pl.v || null, key, 1, ownerOf(user), t, t),
    env.DB.prepare('INSERT INTO post_versions(post_id,n,body,at,by,source) VALUES (?,?,?,?,?,?)').bind(pid, 1, text, t, ownerOf(user), source),
    ...(fc.has && fc.v ? firstCommentStmts(env, pid, fc.v, t) : [])
  ]);
  await log(env, user.login_id, 'post_created', 'post', pid, title.v);
  const row = await env.DB.prepare('SELECT ref_no FROM posts WHERE id = ?').bind(pid).first();
  return json({ id: pid, ref: refLabel(row && row.ref_no) });
}
async function postGet(env, pid) {
  const post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(pid).first();
  if (!post) return bad('Not found.', 404);
  const v = await env.DB.prepare('SELECT n, body, at, by, source FROM post_versions WHERE post_id = ? ORDER BY n DESC LIMIT 50').bind(pid).all();
  const [lk, cm] = await Promise.all([
    env.DB.prepare('SELECT id, version, created_at, expires_at, revoked, opened, last_opened_at FROM post_links WHERE post_id = ? ORDER BY created_at DESC LIMIT 20').bind(pid).all(),
    env.DB.prepare('SELECT id, parent_id, version, quote, text, by_name, side, resolved, created_at FROM post_comments WHERE post_id = ? ORDER BY created_at, rowid LIMIT 200').bind(pid).all()
  ]);
  const links = lk.results.map((l) => ({ ...l, state: linkState({ link: l, post, nowMs: Date.now() }) }));
  const counts = Object.fromEntries((await env.DB.prepare('SELECT version, COUNT(*) AS n FROM post_files WHERE post_id = ? GROUP BY version').bind(pid).all()).results.map((x) => [x.version, x.n]));
  const stRow = post.status === 'published' ? await env.DB.prepare('SELECT * FROM post_stats WHERE post_id = ?').bind(pid).first() : null;
  const fb = feedbackOf((await env.DB.prepare("SELECT id, kind, text, post_id, created_at FROM inbox_items WHERE post_id = ? AND kind = 'feedback' ORDER BY created_at DESC LIMIT 100").bind(pid).all()).results)[pid] || [];
  return json({ feedback: fb, post: postOut(post), numbers: numbersOut(stRow), readings: post.status === 'published' ? await readingsOf(env, pid) : [], comment_plan: planOut(await planRows(env, pid), post), versions: v.results.map((x) => ({ ...x, files: counts[x.n] || 0 })), files: await filesOf(env, pid, post.version), links, comments: cm.results.map((c) => ({ ...c, resolved: !!c.resolved })) });
}
async function postCompare(env, pid, url) {
  const a = url.searchParams.get('from'), c = url.searchParams.get('to');
  if (!/^\d{1,6}$/.test(a || '') || !/^\d{1,6}$/.test(c || '')) return bad('Pick two drafts to compare.');
  const post = await env.DB.prepare('SELECT id FROM posts WHERE id = ?').bind(pid).first();
  if (!post) return bad('Not found.', 404);
  const [x, y] = await Promise.all([a, c].map((n) => env.DB.prepare('SELECT body FROM post_versions WHERE post_id = ? AND n = ?').bind(pid, +n).first()));
  if (!x || !y) return bad('That draft was not found.', 404);
  return json({ from: +a, to: +c, ops: wordDiff(x.body, y.body) });
}
// 1.9.8: a live post can still be finished: its type, title, text and who wrote it. The text changes in place, no new draft.
async function postLiveUpdate(env, user, cur, b) {
  const problem = liveEditProblem(b); if (problem) return bad(problem, 409);
  const title = fld(b, 'title', 160), body = fld(b, 'body', 3000, false), ty = fldType(b), ow = fldOwner(b), st = fldStage(b), pl = fldPillar(b);
  const err = firstErr(title, body, ty, ow, st, pl); if (err) return bad(err);
  if (pl.v && !(await pillarFits(env, pl.v, ownerKeyOf(cur)))) return bad(NOT_THEIRS);
  if (title.has && !title.v) return bad('Title needed.');
  const set = [], vals = [], t = nowIso();
  if (title.has) { set.push('title = ?'); vals.push(title.v); }
  if (body.has) { set.push('body = ?'); vals.push(body.v); }
  if (ty.has) { set.push('post_type = ?'); vals.push(ty.v); }
  if (ow.has) { set.push('owner = ?'); vals.push(ow.v); }
  if (st.has) { set.push('stage = ?'); vals.push(st.v); }
  // written from the pillar table in the same statement, so a pillar deleted a moment ago cannot be left on a post
  if (pl.has) { set.push('pillar_id = (SELECT id FROM content_pillars WHERE id = ? AND owner_key = ?)'); vals.push(pl.v, ownerKeyOf(cur)); }
  if (!set.length) return bad('Nothing to change.');
  set.push('updated_at = ?'); vals.push(t);
  const stmts = [env.DB.prepare('UPDATE posts SET ' + set.join(', ') + " WHERE id = ? AND status = 'published'").bind(...vals, cur.id)];
  if (body.has) stmts.push(env.DB.prepare('UPDATE post_versions SET body = ? WHERE post_id = ? AND n = ?').bind(body.v, cur.id, cur.version));
  await env.DB.batch(stmts);
  await log(env, user.login_id, 'post_live_edit', 'post', cur.id, Object.keys(b).join(','));
  return json({ ok: true });
}
async function postTakeaway(env, user, pid, req) {
  const b = await readJson(req);
  const post = await env.DB.prepare('SELECT id, status FROM posts WHERE id = ?').bind(pid).first();
  if (!post) return bad('Not found.', 404);
  if (post.status !== 'published') return bad('Add the takeaway once the post is live.', 409);
  const r = cleanTakeaway(b); if (r.err) return bad(r.err);
  const t = nowIso(), set = r.v.verdict || r.v.note;
  await env.DB.prepare('UPDATE posts SET verdict = ?, takeaway = ?, takeaway_by = ?, takeaway_at = ? WHERE id = ?').bind(r.v.verdict, r.v.note, set ? ownerOf(user) : null, set ? t : null, pid).run();
  await log(env, user.login_id, 'post_takeaway', 'post', pid, r.v.verdict || 'cleared');
  return json({ ok: true, verdict: r.v.verdict, takeaway: r.v.note });
}
const OWN_NO_APPROVAL = 'Our own posts need no approval. Schedule or publish it straight away.';
async function postUpdate(env, user, ctx, pid, req) {
  const b = await readJson(req);
  const cur = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(pid).first();
  if (!cur) return bad('Not found.', 404);
  if (cur.status === 'published') return postLiveUpdate(env, user, cur, b);
  // 1.9.4: while Publish now is sending this post, nothing may change it (text, status, a hand-pasted link).
  if (cur.li_started_at && Date.parse(cur.li_started_at) > Date.now() - CLAIM_MINUTES * 60000) return bad('This post is going out to LinkedIn right now. Wait a minute.', 409);
  const title = fld(b, 'title', 160), body = fld(b, 'body', 3000, false), ow = fldOwner(b), sd = fldDate(b, 'scheduled_date'), url = fld(b, 'url', 300), fc = fld(b, 'first_comment', 1250, false);
  const tm = fldTime(b), tz = fldTz(b), ty = fldType(b), fo = fldFounder(b), st = fldStage(b), pl = fldPillar(b);
  const cid = await refField(env, b, 'client_id', 'clients', 'client');
  const err = firstErr(title, body, ow, sd, cid, url, fc, tm, tz, ty, fo, st, pl); if (err) return bad(err);
  const fcChanged = fc.has && (fc.v || null) !== (cur.first_comment || null);   // 1.9.5
  if (fcChanged && !PLAN_OPEN.includes(cur.status)) return bad(FROZEN_PLAN, 409);
  if (title.has && !title.v) return bad('Title needed.');
  if (url.has && url.v && !isLinkedInUrl(url.v)) return bad('Use the https link of the live LinkedIn post.');
  let newClient = cur.client_id, newFounder = cur.for_founder;
  if (cid.has && fo.has) { newClient = cid.v; newFounder = fo.v; }
  else if (cid.has) { newClient = cid.v; if (cid.v) newFounder = null; }
  else if (fo.has) { newFounder = fo.v; if (fo.v) newClient = null; }
  if ((cid.has || fo.has) && newClient && newFounder) return bad('A post belongs to a client or to a founder, not both.');
  if (!newClient && !newFounder) return bad('A post must belong to a client or to one of us.');
  const newKey = ownerKeyOf({ client_id: newClient, for_founder: newFounder });
  if (pl.v && !(await pillarFits(env, pl.v, newKey))) return bad(NOT_THEIRS);
  // 1.9.6: our own posts need nobody's yes. Judged by who the post belongs to after this change.
  const own = !newClient && !cur.client_id;   // a client post first becomes ours as a draft, then moves on
  if (newClient && !cur.client_id && ['review', 'approved', 'scheduled'].includes(cur.status)) return bad('Move it back to Draft before it goes to a client.', 409);
  let status = cur.status, moved = false;
  if ('status' in b) {
    if (typeof b.status !== 'string' || !POST_STATUS.includes(b.status)) return bad('Bad status.');
    if (b.status !== cur.status) {
      if (!canMove(cur.status, b.status, { own })) return bad('A post cannot go from ' + statusLabel(cur.status) + ' to ' + statusLabel(b.status) + '.', 409);
      if (b.status === 'approved') return bad('Use "Client approved" to approve a post. It records how the client said yes.', 409);
      status = b.status; moved = true;
    }
  }
  const bodyChanged = body.has && body.v !== cur.body;
  if (moved && bodyChanged) return bad('Change the text and the status in separate steps.');
  // 1.9.32: auto-save keeps writing into the open draft (same writer, not sent, not approved) instead of a new draft per pause
  const inPlace = bodyChanged && b.autosave === true && keepDraft(cur, await env.DB.prepare('SELECT by, source, at FROM post_versions WHERE post_id = ? AND n = ?').bind(pid, cur.version).first(), ownerOf(user), Date.now());
  if (bodyChanged) status = editEffect(cur.status, true, { own }).status;
  if (!own && moved && (status === 'scheduled' || status === 'published') && (!cur.client_id || cur.approved_version !== cur.version)) return bad('The client has not approved this draft yet.', 409);
  const date = sd.has ? sd.v : cur.scheduled_date, link = url.has ? (url.v || null) : cur.url;
  if (status === 'scheduled' && !date) return bad(moved ? 'Set a date first.' : 'A scheduled post needs a date.');
  let publishedAt = null;
  if (moved && status === 'published') { if (!isLinkedInUrl(link)) return bad('Paste the live LinkedIn post link first.'); publishedAt = nowIso(); }
  const set = [], vals = [], t = nowIso();
  const add = (c, v) => { set.push(c + ' = ?'); vals.push(v); };
  if (title.has) add('title', title.v);
  if (body.has) add('body', body.v);
  if (ow.has) add('owner', ow.v);
  if (sd.has) add('scheduled_date', sd.v);
  if (url.has) add('url', url.v || null);
  if (fc.has) add('first_comment', fc.v || null);
  if (tm.has) add('post_time', tm.v);
  if (tz.has) add('tz', tz.v);
  if (ty.has) add('post_type', ty.v);
  if (st.has) add('stage', st.v);
  if (pl.has) { set.push('pillar_id = (SELECT id FROM content_pillars WHERE id = ? AND owner_key = ?)'); vals.push(pl.v, newKey); }
  else if (newKey !== ownerKeyOf(cur)) add('pillar_id', null);   // a pillar belongs to one person: it does not travel
  if (newClient !== cur.client_id) add('client_id', newClient);
  if (newFounder !== cur.for_founder) add('for_founder', newFounder);
  if (status !== cur.status) add('status', status);
  if (publishedAt) add('published_at', publishedAt);
  if (moved && status === 'review') { add('sent_version', cur.version); add('sent_at', t); }
  if (status === 'draft' || status === 'review' || status === 'feedback') { add('approved_version', null); add('approved_by', null); add('approved_at', null); add('approved_note', null); }
  if (!set.length) return bad('Nothing to change.');
  add('updated_at', t);
  const stmts = [];
  if (bodyChanged && !inPlace) set.push('version = version + 1');
  if (fcChanged) stmts.push(...firstCommentStmts(env, pid, fc.v || null, t));
  stmts.push(env.DB.prepare('UPDATE posts SET ' + set.join(', ') + ' WHERE id = ?').bind(...vals, pid));
  if (inPlace) stmts.push(env.DB.prepare('UPDATE post_versions SET body = ?, at = ? WHERE post_id = ? AND n = ?').bind(body.v, t, pid, cur.version));
  else if (bodyChanged) stmts.push(env.DB.prepare('INSERT INTO post_versions(post_id,n,body,at,by,source) SELECT id, version, ?, ?, ?, ? FROM posts WHERE id = ?').bind(body.v, t, ownerOf(user), 'us', pid));
  if (bodyChanged && !inPlace) stmts.push(env.DB.prepare("INSERT INTO post_files(id,post_id,version,kind,mime,size,name,r2_key,w,h,position,created_by,created_at) SELECT 'pf_' || lower(hex(randomblob(6))), post_id, version + 1, kind, mime, size, name, r2_key, w, h, position, created_by, created_at FROM post_files WHERE post_id = ? AND version = ?").bind(pid, cur.version));
  const name = title.has ? title.v : cur.title, ref = refLabel(cur.ref_no);
  if (moved && status === 'feedback')
    stmts.push(env.DB.prepare('INSERT INTO inbox_items(id,kind,text,post_id,read,created_by,created_at) VALUES (?,?,?,?,0,?,?)').bind(id('ib_'), 'feedback', str(ref + ' "' + name + '": changes asked, draft ' + cur.version + ' (logged by ' + ownerOf(user) + ')', 1000), pid, ownerOf(user), t));
  if (cur.status === 'review' && status !== 'review') stmts.push(env.DB.prepare('UPDATE post_links SET revoked = 1 WHERE post_id = ? AND revoked = 0').bind(pid));   // leaving review switches the link off
  await env.DB.batch(stmts);
  if (moved && status === 'review' && ctx) ctx.waitUntil(notify(env, 'alerts', ref + ' "' + name + '" draft ' + cur.version + ' sent for approval.'));
  await log(env, user.login_id, 'post_updated', 'post', pid, moved ? 'status ' + status : Object.keys(b).join(','));
  return json({ ok: true, version: bodyChanged && !inPlace ? cur.version + 1 : cur.version, in_place: inPlace });
}
// A founder logs that the client said yes to the current draft. The note says how (call, message). The approval link (1.8.4) will write the same record.
async function postApprove(env, user, pid, req) {
  const b = await readJson(req);
  const cur = await env.DB.prepare('SELECT id, title, status, version, ref_no, client_id FROM posts WHERE id = ?').bind(pid).first();
  if (!cur) return bad('Not found.', 404);
  if (!cur.client_id) return bad(OWN_NO_APPROVAL, 409);
  const note = fld(b, 'note', 300);
  if (note.err) return bad(note.err);
  if (!note.has || note.v.length < 3) return bad('Say how the client approved, for example "said yes on the call".');
  if (cur.status !== 'review') return bad(cur.status === 'approved' || cur.status === 'scheduled' ? 'This draft is already approved.' : 'Send the draft for approval first.', 409);
  const t = nowIso(), who = ownerOf(user);
  const claim = await env.DB.prepare("UPDATE posts SET status = 'approved', approved_version = version, approved_by = ?, approved_at = ?, approved_note = ?, updated_at = ? WHERE id = ? AND status = 'review' AND version = ?").bind(who, t, note.v, t, pid, cur.version).run();
  if (!claim.meta || claim.meta.changes < 1) return bad('This draft changed or was already approved. Reload and try again.', 409);
  await env.DB.prepare('INSERT INTO inbox_items(id,kind,text,post_id,read,created_by,created_at) VALUES (?,?,?,?,0,?,?)').bind(id('ib_'), 'approved', str(refLabel(cur.ref_no) + ' "' + cur.title + '": draft ' + cur.version + ' approved (' + note.v + ') by ' + who, 1000), pid, who, t).run();
  await log(env, user.login_id, 'post_approved', 'post', pid, 'draft ' + cur.version);
  return json({ ok: true });
}
async function postDelete(env, user, pid, url) {
  const cur = await env.DB.prepare('SELECT title, status, li_started_at FROM posts WHERE id = ?').bind(pid).first();
  if (!cur) return bad('Not found.', 404);
  const live = cur.status === 'published';   // 1.9.12.1: a live post can be removed from UNS too, never from LinkedIn
  if (!live && cur.status !== 'draft') return bad('Only a draft or a live post can be deleted. Move it back to draft first.', 409);
  if (live && (!url || url.searchParams.get('confirm') !== 'live')) return bad('Confirm first: this removes the post from UNS. It stays on LinkedIn.', 409);
  if (cur.li_started_at && Date.parse(cur.li_started_at) > Date.now() - CLAIM_MINUTES * 60000) return bad('This post is going out to LinkedIn right now. Wait a minute.', 409);
  const r = await env.DB.prepare('DELETE FROM posts WHERE id = ? AND status = ?').bind(pid, cur.status).run();
  if (!r.meta || r.meta.changes < 1) return bad('Not found.', 404);
  const keys = (await env.DB.prepare('SELECT DISTINCT r2_key FROM post_files WHERE post_id = ?').bind(pid).all()).results.map((x) => x.r2_key);
  await env.DB.batch([env.DB.prepare('DELETE FROM post_versions WHERE post_id = ?').bind(pid), env.DB.prepare('DELETE FROM post_files WHERE post_id = ?').bind(pid), env.DB.prepare('UPDATE inbox_items SET post_id = NULL WHERE post_id = ?').bind(pid),
    env.DB.prepare('DELETE FROM post_stats WHERE post_id = ?').bind(pid), env.DB.prepare('DELETE FROM post_comment_plan WHERE post_id = ?').bind(pid), env.DB.prepare('DELETE FROM post_links WHERE post_id = ?').bind(pid), env.DB.prepare('DELETE FROM post_comments WHERE post_id = ?').bind(pid)]);
  if (keys.length) await env.FILES.delete(keys);
  await log(env, user.login_id, 'post_deleted', 'post', pid, cur.title);
  return json({ ok: true });
}

// ----- templates
async function templateCreate(env, user, req) {
  const b = await readJson(req);
  const title = fld(b, 'title', 120), body = fld(b, 'body', 3000, false), ow = fldOwner(b, ['Both']);
  const err = firstErr(title, body, ow); if (err) return bad(err);
  if (typeof b.kind !== 'string' || !TEMPLATE_KINDS.includes(b.kind)) return bad('Bad kind.');
  if (!title.has || !title.v) return bad('Title needed.');
  if (!body.has || !body.v.trim()) return bad('Write the wording first.');
  const tid = id('tp_'), t = nowIso();
  await env.DB.prepare('INSERT INTO templates(id,kind,title,owner,body,status,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)').bind(tid, b.kind, title.v, ow.has ? ow.v : ownerOf(user), body.v, 'draft', ownerOf(user), t, t).run();
  await log(env, user.login_id, 'template_created', 'template', tid, title.v);
  return json({ id: tid });
}
async function templateUpdate(env, user, tid, req) {
  const b = await readJson(req);
  const cur = await env.DB.prepare('SELECT * FROM templates WHERE id = ?').bind(tid).first();
  if (!cur) return bad('Not found.', 404);
  const title = fld(b, 'title', 120), body = fld(b, 'body', 3000, false), ow = fldOwner(b, ['Both']);
  const err = firstErr(title, body, ow); if (err) return bad(err);
  if ('kind' in b && (typeof b.kind !== 'string' || !TEMPLATE_KINDS.includes(b.kind))) return bad('Bad kind.');
  if (title.has && !title.v) return bad('Title needed.');
  if (body.has && !body.v.trim()) return bad('Write the wording first.');
  if ('status' in b && b.status !== 'draft' && b.status !== 'approved') return bad('Bad status.');
  if (b.status === 'approved' && ownerOf(user) !== 'Tabish') return bad('Only Tabish approves wording.', 403);
  const set = [], vals = [], add = (c, v) => { set.push(c + ' = ?'); vals.push(v); };
  if ('kind' in b) add('kind', b.kind);
  if (title.has) add('title', title.v);
  if (ow.has) add('owner', ow.v);
  if (body.has) add('body', body.v);
  const bodyChanged = body.has && body.v !== cur.body;
  if (b.status === 'approved') { if (cur.status !== 'approved' || bodyChanged) { add('status', 'approved'); add('approved_by', ownerOf(user)); } }
  else if (b.status === 'draft' || (bodyChanged && cur.status === 'approved')) { add('status', 'draft'); add('approved_by', null); }
  if (!set.length) return bad('Nothing to change.');
  add('updated_at', nowIso());
  await env.DB.prepare('UPDATE templates SET ' + set.join(', ') + ' WHERE id = ?').bind(...vals, tid).run();
  await log(env, user.login_id, 'template_updated', 'template', tid, Object.keys(b).join(','));
  return json({ ok: true });
}
async function templateDelete(env, user, tid) {
  const r = await env.DB.prepare('DELETE FROM templates WHERE id = ?').bind(tid).run();
  if (!r.meta || r.meta.changes < 1) return bad('Not found.', 404);
  await log(env, user.login_id, 'template_deleted', 'template', tid);
  return json({ ok: true });
}

// ----- 1.9.48 mentions (src/mentions.js). A saved name with a LinkedIn id becomes a real tag when a post is published.
const MENTION_MAX = 300;
/** Everyone who can be tagged for real: saved names, plus the people and clients who connected their LinkedIn here (their id is the connection's member id). */
async function mentionBook(env) {
  const [saved, conn] = await Promise.all([
    env.DB.prepare('SELECT id, name, kind, urn, url, created_by FROM mentions ORDER BY name COLLATE NOCASE LIMIT ?').bind(MENTION_MAX).all(),
    env.DB.prepare('SELECT owner_kind, name, member_id FROM linkedin_connections LIMIT 200').all()
  ]);
  const book = saved.results.map((r) => ({ id: r.id, name: r.name, kind: r.kind, urn: r.urn || null, url: r.url || null, by: r.created_by, source: 'saved' }));
  const have = new Set(book.map((b) => b.name.toLowerCase()));
  for (const c of conn.results) {
    const nm = cleanMentionName(c.name || '').v;
    if (!nm || have.has(nm.toLowerCase()) || !/^[\w-]{1,64}$/.test(c.member_id || '')) continue;
    have.add(nm.toLowerCase());
    book.push({ id: null, name: nm, kind: 'person', urn: 'urn:li:person:' + c.member_id, url: null, by: null, source: 'connected' });
  }
  return book;
}
async function mentionList(env) {
  // the ids stay on the server; the screens only need to know whether a name tags for real
  const book = await mentionBook(env);
  return json({ mentions: book.map((b) => ({ id: b.id, name: b.name, kind: b.kind, tag: !!b.urn, url: b.url, source: b.source })), max_name: MENTION_NAME_MAX });
}
async function mentionCreate(env, user, req) {
  const b = await readJson(req);
  const nm = cleanMentionName(b.name); if (nm.err) return bad(nm.err);
  const tg = readTarget(b.target); if (tg.err) return bad(tg.err);
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM mentions').first();
  if (n && n.n >= MENTION_MAX) return bad('The list is full (' + MENTION_MAX + '). Remove a name first.', 409);
  const mid = id('mn_');
  try {
    await env.DB.prepare('INSERT INTO mentions(id,name,kind,urn,url,created_by,created_at) VALUES (?,?,?,?,?,?,?)').bind(mid, nm.v, tg.kind, tg.urn, tg.url, ownerOf(user), nowIso()).run();
  } catch { return bad('That name is already on the list.', 409); }
  await log(env, user.login_id, 'mention_saved', 'mention', mid, nm.v + (tg.urn ? '' : ' (no id)'));
  return json({ id: mid, name: nm.v, kind: tg.kind, tag: !!tg.urn, url: tg.url });
}
async function mentionDelete(env, user, mid) {
  const r = await env.DB.prepare('DELETE FROM mentions WHERE id = ?').bind(mid).run();
  if (!r.meta || r.meta.changes < 1) return bad('Not found.', 404);
  await log(env, user.login_id, 'mention_removed', 'mention', mid);
  return json({ ok: true });
}

// ----- inbox
async function inboxCreate(env, user, req) {
  const b = await readJson(req);
  const text = fld(b, 'text', 1000);
  const lead = await refField(env, b, 'lead_id', 'leads', 'lead'), cl = await refField(env, b, 'client_id', 'clients', 'client'), po = await refField(env, b, 'post_id', 'posts', 'post');
  const err = firstErr(text, lead, cl, po); if (err) return bad(err);
  if (typeof b.kind !== 'string' || !INBOX_KINDS.includes(b.kind)) return bad('Bad kind.');
  if (!text.has || !text.v) return bad('Write what came in.');
  const iid = id('ib_');
  await env.DB.prepare('INSERT INTO inbox_items(id,kind,text,post_id,lead_id,client_id,read,created_by,created_at) VALUES (?,?,?,?,?,?,0,?,?)').bind(iid, b.kind, text.v, po.v, lead.v, cl.v, ownerOf(user), nowIso()).run();
  await log(env, user.login_id, 'inbox_added', 'inbox', iid, b.kind);
  return json({ id: iid });
}
async function inboxUpdate(env, iid, req) {
  const b = await readJson(req);
  if (typeof b.read !== 'boolean') return bad('Nothing to change.');
  const r = await env.DB.prepare('UPDATE inbox_items SET read = ? WHERE id = ?').bind(b.read ? 1 : 0, iid).run();
  if (!r.meta || r.meta.changes < 1) return bad('Not found.', 404);
  return json({ ok: true });
}
async function inboxReadAll(env) { await env.DB.prepare('UPDATE inbox_items SET read = 1 WHERE read = 0').run(); return json({ ok: true }); }
async function inboxDelete(env, user, iid) {
  const r = await env.DB.prepare('DELETE FROM inbox_items WHERE id = ?').bind(iid).run();
  if (!r.meta || r.meta.changes < 1) return bad('Not found.', 404);
  await log(env, user.login_id, 'inbox_deleted', 'inbox', iid);
  return json({ ok: true });
}

// ----- audits
async function auditCreate(env, user, req) {
  const b = await readJson(req);
  const angle = fld(b, 'angle', 1000);
  if (angle.err) return bad(angle.err);
  if (typeof b.lead_id !== 'string' || !b.lead_id) return bad('Choose a lead.');
  const lead = await env.DB.prepare('SELECT id, name, company FROM leads WHERE id = ?').bind(b.lead_id.slice(0, 40)).first();
  if (!lead) return bad('That lead was not found.');
  const fixes = cleanFixes(b.fixes), a = angle.has ? angle.v : '';
  const aid = id('au_'), out = buildAudit({ name: lead.name, company: lead.company, fixes, angle: a });
  await env.DB.prepare('INSERT INTO audits(id,lead_id,fixes,angle,out,logged,created_by,created_at) VALUES (?,?,?,?,?,0,?,?)').bind(aid, lead.id, JSON.stringify(fixes), a, out, ownerOf(user), nowIso()).run();
  await log(env, user.login_id, 'audit_created', 'audit', aid, lead.name);
  return json({ id: aid, out });
}
async function auditLog(env, user, aid) {
  const au = await env.DB.prepare('SELECT id, lead_id, logged FROM audits WHERE id = ?').bind(aid).first();
  if (!au) return bad('Not found.', 404);
  return logAuditOnLead(env, user, 'audits', au, aid);
}
// Moves the lead to Audit once per audit (the first request wins the claim). Used by the one-pager and by the audit PDF (1.9.35).
async function logAuditOnLead(env, user, table, au, aid) {
  if (au.logged) return bad('Already logged on the lead.', 409);
  if (!au.lead_id) return bad('Pick a lead for this audit first.', 409);
  const lead = await env.DB.prepare('SELECT id, stage, funnel_start FROM leads WHERE id = ?').bind(au.lead_id).first();
  if (!lead) return bad('That lead is gone.', 409);
  if (lead.stage === 'away' || lead.stage === 'booked') return bad('This lead is ' + (lead.stage === 'away' ? 'Away' : 'already booked') + ', so its stage was not changed.', 409);
  const claim = await env.DB.prepare('UPDATE ' + (table === 'audit_docs' ? 'audit_docs' : 'audits') + ' SET logged = 1 WHERE id = ? AND logged = 0').bind(aid).run();   // only one request wins the claim
  if (!claim.meta || claim.meta.changes < 1) return bad('Already logged on the lead.', 409);
  const t = nowIso(), day = todayStr();
  const stmts = [];
  if (lead.stage !== 'audit') {
    stmts.push(env.DB.prepare('UPDATE leads SET stage = ?, funnel_start = COALESCE(funnel_start, ?), last_action_at = ?, updated_at = ? WHERE id = ?').bind('audit', day, t, t, lead.id));
    stmts.push(env.DB.prepare('INSERT INTO lead_events(lead_id,kind,detail,by) VALUES (?,?,?,?)').bind(lead.id, 'stage', lead.stage + ' to audit', user.name));
  }
  stmts.push(env.DB.prepare('INSERT INTO lead_events(lead_id,kind,detail,by) VALUES (?,?,?,?)').bind(lead.id, 'action', 'Audit sent', user.name));
  await env.DB.batch(stmts);
  await log(env, user.login_id, 'audit_logged', 'audit', aid, lead.id);
  return json({ ok: true });
}
async function auditDelete(env, user, aid) {
  const r = await env.DB.prepare('DELETE FROM audits WHERE id = ?').bind(aid).run();
  if (!r.meta || r.meta.changes < 1) return bad('Not found.', 404);
  await log(env, user.login_id, 'audit_deleted', 'audit', aid);
  return json({ ok: true });
}

// ----- audit intake (1.9.36): a private link for a lead to answer a few questions; the answers wait in Audits
const INTAKE_FIELDS = 'id, token, lead_id, name, answers, opens, created_by, created_at, submitted_at';
const intakeUrl = (req, token) => new URL(req.url).origin + '/app/i/' + token;   // always our own address
function intakeOut(req, row) { let answers = null; if (row.answers) { try { answers = JSON.parse(row.answers); } catch { /* shows as none */ } } const url = intakeUrl(req, row.token); return { id: row.id, lead_id: row.lead_id, name: row.name, answers, view: answers ? intakeView(answers) : [], doc: answers ? intakeToDoc(answers) : null, url, message: intakeMessage({ name: row.name, url }), opens: row.opens, created_at: row.created_at, submitted_at: row.submitted_at }; }
async function intakesList(env, req) {
  const r = await env.DB.prepare('SELECT ' + INTAKE_FIELDS + ' FROM audit_intakes ORDER BY created_at DESC LIMIT 200').all();
  return json({ intakes: r.results.map((x) => intakeOut(req, x)) });
}
async function intakeCreate(env, user, req) {
  const b = await readJson(req);
  const name = b.name === undefined || b.name === null ? '' : typeof b.name === 'string' ? b.name.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) : null;
  if (name === null) return bad('That name is not valid.');
  let leadId = null;
  if (b.lead_id !== undefined && b.lead_id !== null && b.lead_id !== '') {
    if (typeof b.lead_id !== 'string') return bad('That lead was not found.');
    const lead = await env.DB.prepare('SELECT id FROM leads WHERE id = ?').bind(b.lead_id.slice(0, 40)).first();
    if (!lead) return bad('That lead was not found.');
    leadId = lead.id;
  }
  const iid = id('ii_'), token = 'ii_' + randomHex(24);
  await env.DB.prepare('INSERT INTO audit_intakes(id,token,lead_id,name,created_by,created_at) VALUES (?,?,?,?,?,?)').bind(iid, token, leadId, name, ownerOf(user), nowIso()).run();
  await log(env, user.login_id, 'audit_intake_created', 'audit_intake', iid, name);
  return json(intakeOut(req, await env.DB.prepare('SELECT ' + INTAKE_FIELDS + ' FROM audit_intakes WHERE id = ?').bind(iid).first()));
}
async function intakeGet(env, req, iid) {
  const row = await env.DB.prepare('SELECT ' + INTAKE_FIELDS + ' FROM audit_intakes WHERE id = ?').bind(iid).first();
  return row ? json(intakeOut(req, row)) : bad('Not found.', 404);
}
async function intakeDelete(env, user, iid) {
  const r = await env.DB.prepare('DELETE FROM audit_intakes WHERE id = ?').bind(iid).run();
  if (!r.meta || r.meta.changes < 1) return bad('Not found.', 404);
  await log(env, user.login_id, 'audit_intake_deleted', 'audit_intake', iid);
  return json({ ok: true });
}
// The lead's side. The long link is the only credential. Wrong or removed links are not found; the answers are never sent back.
async function intakePublic(env, req, token) {
  if (!isIntakeToken(token)) return noIndex(bad('Not found.', 404));
  const row = await env.DB.prepare('SELECT id, name, submitted_at FROM audit_intakes WHERE token = ?').bind(token).first();
  if (!row) return noIndex(bad('Not found.', 404));
  if (req.method === 'GET') {
    await env.DB.prepare('UPDATE audit_intakes SET opens = opens + 1 WHERE id = ?').bind(row.id).run();
    return noIndex(json({ name: row.name, done: !!row.submitted_at, auditor: AUDITOR_URL, questions: INTAKE_QUESTIONS.map((q) => ({ key: q.key, label: q.label, type: q.type, required: !!q.required, hint: q.hint || '', max: q.max || undefined, other: q.other || undefined, lo: q.lo, hi: q.hi, choices: q.choices ? q.choices.map((c) => ({ value: c[0], label: c[1] })) : undefined })) }));
  }
  if (req.method !== 'POST') return noIndex(bad('Not found.', 404));
  const b = await readJson(req);
  const c = cleanIntakeAnswers(b.answers); if (c.err) return noIndex(bad(c.err));
  const claim = await env.DB.prepare('UPDATE audit_intakes SET answers = ?, submitted_at = ?, name = ? WHERE id = ? AND submitted_at IS NULL').bind(JSON.stringify(c.v), nowIso(), c.v.name.slice(0, 80), row.id).run();   // only one request wins
  if (!claim.meta || claim.meta.changes < 1) return noIndex(bad('This form was already filled in. Thank you.', 409));
  await log(env, null, 'audit_intake_answered', 'audit_intake', row.id);
  return noIndex(json({ ok: true }));
}

// ----- feedback after an audit (1.9.39): a private link for the person we audited; the answers wait in Testimonials
const FB_FIELDS = 'id, token, lead_id, doc_id, name, answers, score, permission, quote, quote_final, use_state, rec_state, rec_text, rec_at, opens, created_by, created_at, submitted_at';
const fbUrl = (req, token) => new URL(req.url).origin + '/app/f/' + token;   // always our own address
const fbKey = (kind, owner) => kind + '_' + String(owner || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30);   // profile_link_tabish, rec_tpl_tabish
async function fbSetting(env, kind, owner) { const r = await env.DB.prepare('SELECT value FROM app_settings WHERE key = ?').bind(fbKey(kind, owner)).first(); return r ? r.value : ''; }
const fbSettings = async (env, owner) => ({ profile: await fbSetting(env, 'profile_link', owner), tpl: await fbSetting(env, 'rec_tpl', owner) });
function fbOut(req, row, st) {
  let answers = null; if (row.answers) { try { answers = JSON.parse(row.answers); } catch { /* shows as none */ } }
  const url = fbUrl(req, row.token), answered = !!row.submitted_at, pub = answered ? publicQuote(row) : null;
  return { id: row.id, lead_id: row.lead_id, doc_id: row.doc_id, name: row.name, answered, score: row.score, permission: row.permission, quote: row.quote || '', quote_final: row.quote_final || '', use_state: row.use_state, rec_state: row.rec_state, rec_text: row.rec_text || '', rec_at: row.rec_at,
    answers, view: answers ? feedbackView(answers) : [], shareable: pub, opens: row.opens, created_by: row.created_by, created_at: row.created_at, submitted_at: row.submitted_at, url,
    message: feedbackMessage({ name: row.name, url, profileUrl: st.profile }), rec_request: recRequestMessage({ name: row.name, link: url, template: st.tpl }), reminder: reminderMessage({ name: row.name, url, profileUrl: st.profile, answered, recState: row.rec_state }) };
}
async function fbList(env, user, req) {
  const [r, st] = await Promise.all([env.DB.prepare('SELECT ' + FB_FIELDS + ' FROM audit_feedback ORDER BY created_at DESC LIMIT 300').all(), fbSettings(env, ownerOf(user))]);
  return json({ feedback: r.results.map((x) => fbOut(req, x, st)), profile_link: st.profile, rec_template: st.tpl, rec_template_default: DEFAULT_REC_TEMPLATE });
}
async function fbCreate(env, user, req) {
  const b = await readJson(req);
  let name = b.name === undefined || b.name === null ? '' : typeof b.name === 'string' ? b.name.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) : null;
  if (name === null) return bad('That name is not valid.');
  let leadId = null, docId = null;
  if (b.lead_id !== undefined && b.lead_id !== null && b.lead_id !== '') {
    if (typeof b.lead_id !== 'string') return bad('That lead was not found.');
    const lead = await env.DB.prepare('SELECT id, name FROM leads WHERE id = ?').bind(b.lead_id.slice(0, 40)).first();
    if (!lead) return bad('That lead was not found.');
    leadId = lead.id; if (!name) name = String(lead.name || '').slice(0, 80);
  }
  if (b.doc_id !== undefined && b.doc_id !== null && b.doc_id !== '') {
    if (typeof b.doc_id !== 'string') return bad('That audit was not found.');
    const d = await env.DB.prepare('SELECT id, lead_id, name FROM audit_docs WHERE id = ?').bind(b.doc_id.slice(0, 40)).first();
    if (!d) return bad('That audit was not found.');
    docId = d.id; if (!leadId && d.lead_id) leadId = d.lead_id; if (!name) name = String(d.name || '').slice(0, 80);
  }
  if (!name) return bad('Add a name, or pick a lead or an audit.');
  const fid = id('fb_'), token = 'fb_' + randomHex(24);
  await env.DB.prepare('INSERT INTO audit_feedback(id,token,lead_id,doc_id,name,created_by,created_at) VALUES (?,?,?,?,?,?,?)').bind(fid, token, leadId, docId, name, ownerOf(user), nowIso()).run();
  if (leadId) await env.DB.prepare('INSERT INTO lead_events(lead_id,kind,detail,by) VALUES (?,?,?,?)').bind(leadId, 'action', 'Feedback link made', user.name).run();
  await log(env, user.login_id, 'audit_feedback_created', 'audit_feedback', fid, name);
  const row = await env.DB.prepare('SELECT ' + FB_FIELDS + ' FROM audit_feedback WHERE id = ?').bind(fid).first();
  return json(fbOut(req, row, await fbSettings(env, ownerOf(user))));
}
async function fbPatch(env, user, req, fid) {
  const row = await env.DB.prepare('SELECT ' + FB_FIELDS + ' FROM audit_feedback WHERE id = ?').bind(fid).first();
  if (!row) return bad('Not found.', 404);
  const b = await readJson(req), sets = [], vals = [];
  if (b.use_state !== undefined) {
    if (!['new', 'approved', 'hold'].includes(b.use_state)) return bad('That choice is not valid.');
    if (b.use_state === 'approved' && !(row.submitted_at && publicQuote(row))) return bad('Only a quote the person agreed to share can be approved.', 409);
    sets.push('use_state = ?'); vals.push(b.use_state);
  }
  if (b.quote_final !== undefined) {
    if (typeof b.quote_final !== 'string') return bad('That text is not valid.');
    sets.push('quote_final = ?'); vals.push(b.quote_final.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, 600));
  }
  if (b.rec_state !== undefined) {
    if (!['none', 'asked', 'received'].includes(b.rec_state)) return bad('That choice is not valid.');
    sets.push('rec_state = ?', 'rec_at = ?'); vals.push(b.rec_state, b.rec_state === 'none' ? null : nowIso());
  }
  if (b.rec_text !== undefined) {
    if (typeof b.rec_text !== 'string') return bad('That text is not valid.');
    sets.push('rec_text = ?'); vals.push(b.rec_text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, 3000));
  }
  if (!sets.length) return bad('Nothing to change.');
  await env.DB.prepare('UPDATE audit_feedback SET ' + sets.join(', ') + ' WHERE id = ?').bind(...vals, fid).run();
  if (row.lead_id && b.rec_state && b.rec_state !== row.rec_state && b.rec_state !== 'none') await env.DB.prepare('INSERT INTO lead_events(lead_id,kind,detail,by) VALUES (?,?,?,?)').bind(row.lead_id, 'action', b.rec_state === 'asked' ? 'Recommendation asked' : 'Recommendation received', user.name).run();
  await log(env, user.login_id, 'audit_feedback_edited', 'audit_feedback', fid);
  const fresh = await env.DB.prepare('SELECT ' + FB_FIELDS + ' FROM audit_feedback WHERE id = ?').bind(fid).first();
  return json(fbOut(req, fresh, await fbSettings(env, ownerOf(user))));
}
async function fbDelete(env, user, fid) {
  const r = await env.DB.prepare('DELETE FROM audit_feedback WHERE id = ?').bind(fid).run();
  if (!r.meta || r.meta.changes < 1) return bad('Not found.', 404);
  await log(env, user.login_id, 'audit_feedback_deleted', 'audit_feedback', fid);
  return json({ ok: true });
}
async function fbSaveSettings(env, user, req) {
  const b = await readJson(req), owner = ownerOf(user), save = async (kind, v) => {
    if (v === '') await env.DB.prepare('DELETE FROM app_settings WHERE key = ?').bind(fbKey(kind, owner)).run();
    else await env.DB.prepare('INSERT INTO app_settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(fbKey(kind, owner), v).run();
  };
  let p, t;
  if (b.profile_link !== undefined) { p = cleanProfileLink(b.profile_link); if (p === null) return bad('That is not a LinkedIn profile link. It starts with https://www.linkedin.com/in/ (not the editing page).'); }
  if (b.rec_template !== undefined) { t = cleanRecTemplate(b.rec_template); if (t === null) return bad('That message is not valid.'); }
  if (p === undefined && t === undefined) return bad('Nothing to change.');
  if (p !== undefined) await save('profile_link', p);
  if (t !== undefined) await save('rec_tpl', t);
  await log(env, user.login_id, 'feedback_settings_saved', 'app_settings', fbKey('profile_link', owner));
  const st = await fbSettings(env, owner);
  return json({ ok: true, profile_link: st.profile, rec_template: st.tpl, rec_template_default: DEFAULT_REC_TEMPLATE });
}
// The person's side. The long link is the only credential. Wrong or removed links are not found; the answers are never sent back.
async function fbPublic(env, req, token) {
  if (!isFeedbackToken(token)) return noIndex(bad('Not found.', 404));
  const row = await env.DB.prepare('SELECT id, name, created_by, submitted_at FROM audit_feedback WHERE token = ?').bind(token).first();
  if (!row) return noIndex(bad('Not found.', 404));
  if (req.method === 'GET') {
    await env.DB.prepare('UPDATE audit_feedback SET opens = opens + 1 WHERE id = ?').bind(row.id).run();
    return noIndex(json({ name: row.name, done: !!row.submitted_at, by: row.created_by || '', profile_url: await fbSetting(env, 'profile_link', row.created_by), questions: FEEDBACK_QUESTIONS.map((q) => ({ key: q.key, label: q.label, type: q.type, required: !!q.required, hint: q.hint || '', max: q.max || undefined, other: q.other || undefined, lo: q.lo, hi: q.hi, choices: q.choices ? q.choices.map((c) => ({ value: c[0], label: c[1] })) : undefined })) }));
  }
  if (req.method !== 'POST') return noIndex(bad('Not found.', 404));
  const b = await readJson(req);
  const c = cleanFeedbackAnswers(b.answers); if (c.err) return noIndex(bad(c.err));
  const claim = await env.DB.prepare('UPDATE audit_feedback SET answers = ?, score = ?, permission = ?, quote = ?, submitted_at = ? WHERE id = ? AND submitted_at IS NULL').bind(JSON.stringify(c.v), c.v.score, c.v.permission, c.v.quote || '', nowIso(), row.id).run();   // only one request wins
  if (!claim.meta || claim.meta.changes < 1) return noIndex(bad('This form was already filled in. Thank you.', 409));
  const lead = await env.DB.prepare('SELECT lead_id FROM audit_feedback WHERE id = ?').bind(row.id).first();
  if (lead && lead.lead_id) await env.DB.prepare('INSERT INTO lead_events(lead_id,kind,detail,by) VALUES (?,?,?,?)').bind(lead.lead_id, 'action', 'Feedback received (' + c.v.score + ' out of 5)', 'Feedback form').run();
  await log(env, null, 'audit_feedback_answered', 'audit_feedback', row.id);
  return noIndex(json({ ok: true, profile_url: await fbSetting(env, 'profile_link', row.created_by) }));
}

// ----- audit documents (1.9.35): the standard profile audit as a UNS PDF, shared by an unlisted link
const AUDIT_DOC_FIELDS = 'id, token, lead_id, name, doc, opens, last_opened_at, logged, created_by, created_at, updated_at';
const auditDocUrl = (req, token) => new URL(req.url).origin + '/app/a/' + token;   // always our own address
const auditDocOut = (req, row) => { let doc = null; try { doc = JSON.parse(row.doc); } catch { /* a broken row shows as empty */ } const url = auditDocUrl(req, row.token); return { id: row.id, lead_id: row.lead_id, name: row.name, doc, url, message: doc ? auditMessage({ doc, url }) : '', opens: row.opens, last_opened_at: row.last_opened_at, logged: row.logged, created_at: row.created_at, updated_at: row.updated_at }; };
const auditFileName = (name) => (String(name || 'audit').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'audit') + '-linkedin-audit.pdf';
function pdfResponse(bytes, name, disposition) {
  return withSec(new Response(bytes, { headers: { 'content-type': 'application/pdf', 'content-disposition': disposition + '; filename="' + auditFileName(name) + '"', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow', 'content-length': String(bytes.length) } }));
}
function renderAuditPdf(row) { let doc = null; try { doc = JSON.parse(row.doc); } catch { return null; } const c = cleanAuditDoc(doc); return c.v ? buildAuditPdf(c.v, { date: String(row.created_at || '').slice(0, 10), by: row.created_by || '' }) : null; }
async function auditDocsList(env, req) {
  const r = await env.DB.prepare('SELECT id, lead_id, name, opens, last_opened_at, logged, created_at, updated_at FROM audit_docs ORDER BY created_at DESC LIMIT 200').all();
  return json({ docs: r.results });
}
async function auditDocCreate(env, user, req) {
  const b = await readJson(req);
  const c = cleanAuditDoc(b.doc); if (c.err) return bad(c.err);
  let leadId = null;
  if (b.lead_id !== undefined && b.lead_id !== null && b.lead_id !== '') {
    if (typeof b.lead_id !== 'string') return bad('That lead was not found.');
    const lead = await env.DB.prepare('SELECT id FROM leads WHERE id = ?').bind(b.lead_id.slice(0, 40)).first();
    if (!lead) return bad('That lead was not found.');
    leadId = lead.id;
  }
  const aid = id('ad_'), token = 'ad_' + randomHex(24), t = nowIso();
  await env.DB.prepare('INSERT INTO audit_docs(id,token,lead_id,name,doc,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)').bind(aid, token, leadId, c.v.person.name, JSON.stringify(c.v), ownerOf(user), t, t).run();
  await log(env, user.login_id, 'audit_doc_created', 'audit_doc', aid, c.v.person.name);
  const row = await env.DB.prepare('SELECT ' + AUDIT_DOC_FIELDS + ' FROM audit_docs WHERE id = ?').bind(aid).first();
  return json(auditDocOut(req, row));
}
async function auditDocGet(env, req, aid) {
  const row = await env.DB.prepare('SELECT ' + AUDIT_DOC_FIELDS + ' FROM audit_docs WHERE id = ?').bind(aid).first();
  return row ? json(auditDocOut(req, row)) : bad('Not found.', 404);
}
async function auditDocUpdate(env, user, req, aid) {
  const b = await readJson(req);
  const c = cleanAuditDoc(b.doc); if (c.err) return bad(c.err);
  const r = await env.DB.prepare('UPDATE audit_docs SET doc = ?, name = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(c.v), c.v.person.name, nowIso(), aid).run();
  if (!r.meta || r.meta.changes < 1) return bad('Not found.', 404);
  await log(env, user.login_id, 'audit_doc_edited', 'audit_doc', aid, c.v.person.name);
  return auditDocGet(env, req, aid);
}
async function auditDocDelete(env, user, aid) {
  const row = await env.DB.prepare('SELECT name FROM audit_docs WHERE id = ?').bind(aid).first();
  const r = await env.DB.prepare('DELETE FROM audit_docs WHERE id = ?').bind(aid).run();
  if (!r.meta || r.meta.changes < 1) return bad('Not found.', 404);
  await log(env, user.login_id, 'audit_doc_deleted', 'audit_doc', aid, row && row.name);
  return json({ ok: true });
}
async function auditDocPdf(env, aid) {
  const row = await env.DB.prepare('SELECT ' + AUDIT_DOC_FIELDS + ' FROM audit_docs WHERE id = ?').bind(aid).first();
  if (!row) return bad('Not found.', 404);
  const bytes = renderAuditPdf(row); if (!bytes) return bad('This audit could not be built.', 409);
  return pdfResponse(bytes, row.name, 'attachment');
}
async function auditDocLog(env, user, aid) {
  const row = await env.DB.prepare('SELECT id, lead_id, logged FROM audit_docs WHERE id = ?').bind(aid).first();
  if (!row) return bad('Not found.', 404);
  return logAuditOnLead(env, user, 'audit_docs', row, aid);
}
// The public link: anyone with the long link sees the PDF. A wrong or removed link is just not found.
async function auditDocPublic(env, token) {
  const nf = () => noIndex(withSec(new Response('Not found', { status: 404 })));
  if (!isAuditToken(token)) return nf();
  const row = await env.DB.prepare('SELECT ' + AUDIT_DOC_FIELDS + ' FROM audit_docs WHERE token = ?').bind(token).first();
  if (!row) return nf();
  const bytes = renderAuditPdf(row); if (!bytes) return nf();
  await env.DB.prepare('UPDATE audit_docs SET opens = opens + 1, last_opened_at = ? WHERE id = ?').bind(nowIso(), row.id).run();
  return pdfResponse(bytes, row.name, 'inline');
}

// ---------- billing (1.9.36): client plans, invoices with a private PDF link, payments and expenses. Founders only. Money is whole cents. ----------
const INV_FIELDS = 'id, seq, number, token, client_id, status, issued, due, currency, items, note, total_cents, paid_cents, sent_at, opens, last_opened_at, created_by, created_at, updated_at';
const invUrl = (req, token) => new URL(req.url).origin + '/app/v/' + token;   // always our own address
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const nextMonthStart = (ym) => { const y = +ym.slice(0, 4), m = +ym.slice(5, 7); return m === 12 ? (y + 1) + '-01-01' : y + '-' + String(m + 1).padStart(2, '0') + '-01'; };
// The list line: no link, no token, no lines of text. late is the whole days past the due date, only for an invoice that is overdue.
function invRow(row, today) {
  const status = invoiceStatus(row, today), balance = Math.max(0, row.total_cents - row.paid_cents);
  return { id: row.id, number: row.number, client_id: row.client_id, client_name: row.client_name || null, status, issued: row.issued, due: row.due, currency: row.currency, total_cents: row.total_cents, paid_cents: row.paid_cents, balance_cents: balance, days_late: status === 'overdue' ? daysLate(row.due, today) : 0, sent_at: row.sent_at, opens: row.opens };
}
async function invFull(env, req, iid) {
  const row = typeof iid === 'string' ? await env.DB.prepare('SELECT ' + INV_FIELDS + ' FROM invoices WHERE id = ?').bind(iid.slice(0, 40)).first() : null;
  if (!row) return null;
  const [cl, pays] = await Promise.all([
    env.DB.prepare('SELECT name, company FROM clients WHERE id = ?').bind(row.client_id).first(),
    env.DB.prepare('SELECT id, date, amount_cents, method, note, created_by, created_at FROM invoice_payments WHERE invoice_id = ? ORDER BY date, created_at, rowid').bind(row.id).all()
  ]);
  let items = []; try { items = JSON.parse(row.items); } catch { /* shows as none */ }
  const today = todayStr(), url = invUrl(req, row.token);
  return { ...invRow({ ...row, client_name: cl && cl.name }, today), client: { name: cl ? cl.name : '', company: cl ? cl.company || '' : '' }, items, note: row.note, url, message: invoiceMessage({ client: cl ? cl.name : '', number: row.number, total_cents: row.total_cents, currency: row.currency, due: row.due, url }), payments: pays.results, created_at: row.created_at, updated_at: row.updated_at, last_opened_at: row.last_opened_at };
}
const invNotFound = () => bad('Invoice not found.', 404);
async function billingOverview(env, req) {
  const q = new URL(req.url).searchParams.get('month'), today = todayStr(), ym = q === null || q === '' ? today.slice(0, 7) : q;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) return bad('Pick a month like 2026-12.');
  const lo = ym + '-01', hi = nextMonthStart(ym);
  const [plans, invs, mInv, pays, exps, late, cls] = await Promise.all([
    env.DB.prepare('SELECT p.client_id, c.name AS client_name, p.amount_cents, p.currency, p.day, p.start_date, p.note FROM client_plans p JOIN clients c ON c.id = p.client_id ORDER BY c.name').all(),
    env.DB.prepare('SELECT i.id, i.number, i.client_id, c.name AS client_name, i.status, i.issued, i.due, i.currency, i.total_cents, i.paid_cents, i.sent_at, i.opens FROM invoices i LEFT JOIN clients c ON c.id = i.client_id ORDER BY i.seq DESC LIMIT 300').all(),
    env.DB.prepare('SELECT status, currency, total_cents, issued FROM invoices WHERE issued >= ? AND issued < ?').bind(lo, hi).all(),
    env.DB.prepare('SELECT date, amount_cents, currency FROM invoice_payments WHERE date >= ? AND date < ?').bind(lo, hi).all(),
    env.DB.prepare('SELECT id, date, amount_cents, currency, category, vendor, paid_by, note FROM expenses WHERE date >= ? AND date < ? ORDER BY date DESC, created_at DESC LIMIT 300').bind(lo, hi).all(),
    env.DB.prepare("SELECT i.id, i.number, i.client_id, c.name AS client_name, i.status, i.issued, i.due, i.currency, i.total_cents, i.paid_cents, i.sent_at, i.opens FROM invoices i LEFT JOIN clients c ON c.id = i.client_id WHERE i.status = 'sent' AND i.due < ? AND i.paid_cents < i.total_cents ORDER BY i.due LIMIT 100").bind(today).all(),
    env.DB.prepare("SELECT id, name, stage FROM clients ORDER BY (stage = 'ended'), name LIMIT 500").all()
  ]);
  const summary = monthSummary({ invoices: mInv.results, payments: pays.results, expenses: exps.results }, ym), split = {};
  for (const c of Object.keys(summary)) { const n = summary[c].net, s = splitShares(Math.abs(n), 3), sg = n < 0 ? -1 : 1; split[c] = { Tabish: sg * s[0], Mehak: sg * s[1], Ali: sg * s[2] }; }
  return json({
    today, month: ym, summary, split, clients: cls.results,
    plans: plans.results.map((p) => ({ client_id: p.client_id, client_name: p.client_name, amount_cents: p.amount_cents, currency: p.currency, day: p.day, start: p.start_date, note: p.note })),
    invoices: invs.results.map((x) => invRow(x, today)), overdue: late.results.map((x) => invRow(x, today)), expenses: exps.results,
    lists: { currencies: CURRENCIES, methods: PAY_METHODS, categories: EXPENSE_CATS, payers: EXPENSE_PAYERS }
  });
}
async function planSave(env, user, cid, req) {
  const b = await readJson(req);
  const client = await env.DB.prepare('SELECT id, name FROM clients WHERE id = ?').bind(cid).first();
  if (!client) return bad('That client was not found.', 404);
  const c = cleanBillPlan(b); if (c.err) return bad(c.err);
  const p = c.v;
  await env.DB.prepare('INSERT INTO client_plans(client_id, amount_cents, currency, day, start_date, note, updated_by, updated_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(client_id) DO UPDATE SET amount_cents = excluded.amount_cents, currency = excluded.currency, day = excluded.day, start_date = excluded.start_date, note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at')
    .bind(cid, p.amount_cents, p.currency, p.day, p.start, p.note, ownerOf(user), nowIso()).run();
  await log(env, user.login_id, 'plan_saved', 'client', cid, client.name + ': ' + fmtMoney(p.amount_cents, p.currency) + ' on day ' + p.day);
  return json({ client_id: cid, client_name: client.name, amount_cents: p.amount_cents, currency: p.currency, day: p.day, start: p.start, note: p.note });
}
async function planDelete(env, user, cid) {
  const r = await env.DB.prepare('DELETE FROM client_plans WHERE client_id = ?').bind(cid).run();
  if (!r.meta || r.meta.changes < 1) return bad('Not found.', 404);
  await log(env, user.login_id, 'plan_removed', 'client', cid, null);
  return json({ ok: true });
}
async function invoiceCreate(env, user, req) {
  const b = await readJson(req);
  if (typeof b.client_id !== 'string' || !b.client_id) return bad('Pick a client.');
  const client = await env.DB.prepare('SELECT id, name FROM clients WHERE id = ?').bind(b.client_id.slice(0, 40)).first();
  if (!client) return bad('That client was not found.', 404);
  const plan = await env.DB.prepare('SELECT amount_cents, currency FROM client_plans WHERE client_id = ?').bind(client.id).first();
  const issued = b.issued == null || b.issued === '' ? todayStr() : b.issued;
  const due = b.due == null || b.due === '' ? (isRealDate(issued) ? dueFromPlan(issued, 14) : null) : b.due;
  let items = b.items;
  if (items === undefined) {
    if (!plan) return bad('Add at least one line, or save a monthly plan for this client first.');
    items = [{ desc: 'Monthly retainer, ' + (isRealDate(issued) ? MONTH_NAMES[+issued.slice(5, 7) - 1] + ' ' + issued.slice(0, 4) : ''), qty: 1, amount: (plan.amount_cents / 100).toFixed(2) }];
  }
  const c = cleanInvoice({ issued, due, currency: b.currency == null || b.currency === '' ? (plan ? plan.currency : 'USD') : b.currency, items, note: b.note });
  if (c.err) return bad(c.err);
  const v = c.v, total = invoiceTotal(v.items), iid = id('inv_'), t = nowIso();
  for (let tries = 0; tries < 5; tries++) {
    try {
      await env.DB.prepare("INSERT INTO invoices(id, seq, number, token, client_id, status, issued, due, currency, items, note, total_cents, paid_cents, created_by, created_at, updated_at) SELECT ?, s.n, 'UNS-' || CASE WHEN s.n < 10000 THEN substr('0000' || s.n, -4) ELSE CAST(s.n AS TEXT) END, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, 0, ?, ?, ? FROM (SELECT COALESCE(MAX(seq), 0) + 1 AS n FROM invoices) s")
        .bind(iid, 'iv_' + randomHex(24), client.id, v.issued, v.due, v.currency, JSON.stringify(v.items), v.note, total, ownerOf(user), t, t).run();
      break;
    } catch (e) { if (!/UNIQUE/i.test(String(e && e.message)) || tries === 4) throw e; }
  }
  const out = await invFull(env, req, iid);
  await log(env, user.login_id, 'invoice_created', 'invoice', iid, out.number + ' for ' + client.name + ': ' + fmtMoney(total, v.currency));
  return json(out);
}
async function invoiceGet(env, req, iid) { const o = await invFull(env, req, iid); return o ? json(o) : invNotFound(); }
async function invoiceUpdate(env, user, req, iid) {
  const b = await readJson(req);
  const c = cleanInvoice(b); if (c.err) return bad(c.err);
  const v = c.v, r = await env.DB.prepare("UPDATE invoices SET issued = ?, due = ?, currency = ?, items = ?, note = ?, total_cents = ?, updated_at = ? WHERE id = ? AND status = 'draft'")
    .bind(v.issued, v.due, v.currency, JSON.stringify(v.items), v.note, invoiceTotal(v.items), nowIso(), iid).run();
  if (!r.meta || r.meta.changes < 1) return (await env.DB.prepare('SELECT 1 AS x FROM invoices WHERE id = ?').bind(iid).first()) ? bad('Only a draft can be edited. This one has been sent.', 409) : invNotFound();
  const out = await invFull(env, req, iid);
  await log(env, user.login_id, 'invoice_edited', 'invoice', iid, out.number);
  return json(out);
}
async function invoiceSend(env, user, req, iid) {
  const r = await env.DB.prepare("UPDATE invoices SET status = 'sent', sent_at = ?, updated_at = ? WHERE id = ? AND status = 'draft'").bind(nowIso(), nowIso(), iid).run();
  if (!r.meta || r.meta.changes < 1) return (await env.DB.prepare('SELECT 1 AS x FROM invoices WHERE id = ?').bind(iid).first()) ? bad('This invoice was already sent or voided.', 409) : invNotFound();
  const out = await invFull(env, req, iid);
  await log(env, user.login_id, 'invoice_sent', 'invoice', iid, out.number + ' ' + fmtMoney(out.total_cents, out.currency));
  return json(out);
}
async function invoiceVoid(env, user, req, iid) {
  const r = await env.DB.prepare("UPDATE invoices SET status = 'void', updated_at = ? WHERE id = ? AND status = 'sent' AND paid_cents = 0").bind(nowIso(), iid).run();
  if (!r.meta || r.meta.changes < 1) return (await env.DB.prepare('SELECT 1 AS x FROM invoices WHERE id = ?').bind(iid).first()) ? bad('Only a sent invoice with no payments can be voided. Delete a draft instead.', 409) : invNotFound();
  const out = await invFull(env, req, iid);
  await log(env, user.login_id, 'invoice_voided', 'invoice', iid, out.number);
  return json(out);
}
async function invoiceDelete(env, user, iid) {
  const row = await env.DB.prepare('SELECT number FROM invoices WHERE id = ?').bind(iid).first();
  const r = await env.DB.prepare("DELETE FROM invoices WHERE id = ? AND status = 'draft'").bind(iid).run();
  if (!r.meta || r.meta.changes < 1) return row ? bad('Only a draft can be deleted. Void a sent invoice instead.', 409) : invNotFound();
  await log(env, user.login_id, 'invoice_deleted', 'invoice', iid, row && row.number);
  return json({ ok: true });
}
async function paymentAdd(env, user, req, iid) {
  const b = await readJson(req);
  const row = typeof iid === 'string' ? await env.DB.prepare('SELECT id, number, status, total_cents, paid_cents, currency FROM invoices WHERE id = ?').bind(iid.slice(0, 40)).first() : null;
  if (!row) return invNotFound();
  if (row.status !== 'sent') return bad(row.status === 'draft' ? 'Send the invoice before recording a payment.' : 'This invoice is void.', 409);
  const c = cleanPayment(b, { today: todayStr() }); if (c.err) return bad(c.err);
  const left = row.total_cents - row.paid_cents;
  if (left <= 0) return bad('This invoice is already paid in full.', 409);
  if (c.v.amount_cents > left) return bad('That is more than is owed. The balance is ' + fmtMoney(left, row.currency) + '.');
  const pid = id('pay_'), t = nowIso();
  const res = await env.DB.batch([
    env.DB.prepare("INSERT INTO invoice_payments(id, invoice_id, date, amount_cents, currency, method, note, created_by, created_at) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM invoices WHERE id = ? AND status = 'sent' AND paid_cents + ? <= total_cents)")
      .bind(pid, row.id, c.v.date, c.v.amount_cents, row.currency, c.v.method, c.v.note, ownerOf(user), t, row.id, c.v.amount_cents),
    env.DB.prepare('UPDATE invoices SET paid_cents = (SELECT COALESCE(SUM(amount_cents), 0) FROM invoice_payments WHERE invoice_id = ?), updated_at = ? WHERE id = ?').bind(row.id, t, row.id)
  ]);
  if (!res[0].meta || res[0].meta.changes < 1) return bad('This invoice changed while you were saving. Open it again.', 409);
  await log(env, user.login_id, 'payment_added', 'invoice', row.id, row.number + ' ' + fmtMoney(c.v.amount_cents, row.currency) + ' by ' + c.v.method);
  return json(await invFull(env, req, row.id));
}
async function paymentDelete(env, user, req, iid, pid) {
  const row = await env.DB.prepare('SELECT id, number FROM invoices WHERE id = ?').bind(iid).first();
  if (!row) return invNotFound();
  const res = await env.DB.batch([
    env.DB.prepare('DELETE FROM invoice_payments WHERE id = ? AND invoice_id = ?').bind(pid, row.id),
    env.DB.prepare('UPDATE invoices SET paid_cents = (SELECT COALESCE(SUM(amount_cents), 0) FROM invoice_payments WHERE invoice_id = ?), updated_at = ? WHERE id = ?').bind(row.id, nowIso(), row.id)
  ]);
  if (!res[0].meta || res[0].meta.changes < 1) return bad('Payment not found.', 404);
  await log(env, user.login_id, 'payment_deleted', 'invoice', row.id, row.number);
  return json(await invFull(env, req, row.id));
}
async function renderInvoicePdf(env, row) {
  const [cl, pays] = await Promise.all([
    env.DB.prepare('SELECT name, company FROM clients WHERE id = ?').bind(row.client_id).first(),
    env.DB.prepare('SELECT date, amount_cents, method FROM invoice_payments WHERE invoice_id = ? ORDER BY date, created_at, rowid').bind(row.id).all()
  ]);
  let items = []; try { items = JSON.parse(row.items); } catch { return null; }
  return buildInvoicePdf({ number: row.number, status: invoiceStatus(row, todayStr()), issued: row.issued, due: row.due, currency: row.currency, items, total_cents: row.total_cents, paid_cents: row.paid_cents, note: row.note, client: { name: cl ? cl.name : '', company: cl ? cl.company : '' }, payments: pays.results }, { ein: env.COMPANY_EIN });
}
function invPdfResponse(bytes, number, disposition) {
  const name = String(number || 'invoice').replace(/[^A-Za-z0-9-]+/g, '') + '-invoice.pdf';
  return withSec(new Response(bytes, { headers: { 'content-type': 'application/pdf', 'content-disposition': disposition + '; filename="' + name + '"', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow', 'content-length': String(bytes.length) } }));
}
async function invoicePdf(env, iid) {
  const row = typeof iid === 'string' ? await env.DB.prepare('SELECT ' + INV_FIELDS + ' FROM invoices WHERE id = ?').bind(iid.slice(0, 40)).first() : null;
  if (!row) return invNotFound();
  const bytes = await renderInvoicePdf(env, row); if (!bytes) return bad('This invoice could not be built.', 409);
  return invPdfResponse(bytes, row.number, 'attachment');
}
// The public link: anyone with the long link sees the PDF of a sent invoice. A draft, a void invoice, a wrong or a removed link is just not found.
async function invoicePublic(env, token) {
  const nf = () => noIndex(withSec(new Response('Not found', { status: 404 })));
  if (!isInvoiceToken(token)) return nf();
  const row = await env.DB.prepare("SELECT " + INV_FIELDS + " FROM invoices WHERE token = ? AND status = 'sent'").bind(token).first();
  if (!row) return nf();
  const bytes = await renderInvoicePdf(env, row); if (!bytes) return nf();
  await env.DB.prepare('UPDATE invoices SET opens = opens + 1, last_opened_at = ? WHERE id = ?').bind(nowIso(), row.id).run();
  return invPdfResponse(bytes, row.number, 'inline');
}
async function expensesList(env, req) {
  const q = new URL(req.url).searchParams.get('month'), ym = q === null || q === '' ? null : q;
  if (ym !== null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) return bad('Pick a month like 2026-12.');
  const r = ym ? await env.DB.prepare('SELECT id, date, amount_cents, currency, category, vendor, paid_by, note FROM expenses WHERE date >= ? AND date < ? ORDER BY date DESC, created_at DESC LIMIT 300').bind(ym + '-01', nextMonthStart(ym)).all()
    : await env.DB.prepare('SELECT id, date, amount_cents, currency, category, vendor, paid_by, note FROM expenses ORDER BY date DESC, created_at DESC LIMIT 300').all();
  return json({ expenses: r.results });
}
async function expenseAdd(env, user, req) {
  const b = await readJson(req);
  const c = cleanExpense(b, { today: todayStr() }); if (c.err) return bad(c.err);
  const v = c.v, eid = id('exp_');
  await env.DB.prepare('INSERT INTO expenses(id, date, amount_cents, currency, category, vendor, paid_by, note, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(eid, v.date, v.amount_cents, v.currency, v.category, v.vendor, v.paid_by, v.note, ownerOf(user), nowIso()).run();
  await log(env, user.login_id, 'expense_added', 'expense', eid, v.vendor + ' ' + fmtMoney(v.amount_cents, v.currency));
  return json({ id: eid, ...v });
}
async function expenseDelete(env, user, eid) {
  const row = await env.DB.prepare('SELECT vendor, amount_cents, currency FROM expenses WHERE id = ?').bind(eid).first();
  const r = await env.DB.prepare('DELETE FROM expenses WHERE id = ?').bind(eid).run();
  if (!r.meta || r.meta.changes < 1) return bad('Not found.', 404);
  await log(env, user.login_id, 'expense_deleted', 'expense', eid, row && row.vendor + ' ' + fmtMoney(row.amount_cents, row.currency));
  return json({ ok: true });
}
// The client's own Invoices tab: only their sent invoices, no link, no internal notes.
async function doorInvoiceList(env, cid) {
  const r = await env.DB.prepare("SELECT id, number, status, issued, due, currency, total_cents, paid_cents FROM invoices WHERE client_id = ? AND status = 'sent' ORDER BY seq DESC LIMIT 200").bind(cid).all(), today = todayStr();
  return r.results.map((i) => { const s = invoiceStatus(i, today); return { id: i.id, number: i.number, status: s, issued: i.issued, due: i.due, currency: i.currency, total_cents: i.total_cents, paid_cents: i.paid_cents, balance_cents: Math.max(0, i.total_cents - i.paid_cents), days_late: s === 'overdue' ? daysLate(i.due, today) : 0 }; });
}
async function doorInvoices(env, req) {
  const x = await doorLoad(env, req); if (x.res) return x.res;
  return noIndex(json({ invoices: await doorInvoiceList(env, x.client.id) }));
}
async function doorInvoicePdf(env, req, iid) {
  const x = await doorLoad(env, req); if (x.res) return x.res;
  const row = typeof iid === 'string' && iid.length < 40 ? await env.DB.prepare("SELECT " + INV_FIELDS + " FROM invoices WHERE id = ? AND client_id = ? AND status = 'sent'").bind(iid, x.client.id).first() : null;
  if (!row) return noIndex(bad('Not found.', 404));
  const bytes = await renderInvoicePdf(env, row); if (!bytes) return noIndex(bad('Not found.', 404));
  return noIndex(invPdfResponse(bytes, row.number, 'attachment'));
}

// ---------- approval links and the client page (1.8.4) ----------
// The client page needs no sign-in. The link token is the only credential: 256 random bits, stored only as a hash, valid 24 hours, tied to one draft.
const noIndex = (res) => { res.headers.set('x-robots-tag', 'noindex, nofollow'); return res; };
const FAIL_LIMIT = 30;   // wrong link guesses per address per minute

async function ipKey(req) { return (await sha256hex('ip:' + (req.headers.get('cf-connecting-ip') || 'local'))).slice(0, 32); }
// 1.9.26: tries per address (hashed). The row goes in and is counted in one step, so tries sent at once cannot all slip through.
async function addTry(env, kind, k, minutes) {
  const now = Date.now();
  const r = await env.DB.batch([
    env.DB.prepare('INSERT INTO auth_tries(k, kind, at) VALUES (?, ?, ?)').bind(k, kind, new Date(now).toISOString()),
    env.DB.prepare('SELECT COUNT(*) AS n FROM auth_tries WHERE kind = ? AND k = ? AND at > ?').bind(kind, k, new Date(now - minutes * 60000).toISOString()),
    env.DB.prepare('DELETE FROM auth_tries WHERE at < ?').bind(new Date(now - 86400000).toISOString())
  ]);
  return r[1].results[0].n;
}
async function countTries(env, kind, k, minutes) {
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM auth_tries WHERE kind = ? AND k = ? AND at > ?').bind(kind, k, new Date(Date.now() - minutes * 60000).toISOString()).first();
  return r ? r.n : 0;
}
// A two-factor code works once: its 30 second step is written only when newer than the last one used.
async function useTotp(env, u, code) {
  const step = await totpStep(await decryptSecret(u.totp_secret_enc, env.TOTP_KEY), code);
  if (step === null) return false;
  const r = await env.DB.prepare('UPDATE credentials SET totp_last_step = ? WHERE user_id = ? AND (totp_last_step IS NULL OR totp_last_step < ?)').bind(step, u.id, step).run();
  return !!(r.meta && r.meta.changes > 0);
}
async function reviewFail(env, req) {
  const k = await ipKey(req), since = new Date(Date.now() - 60000).toISOString();
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM public_hits WHERE ip_hash = ? AND at > ?').bind(k, since).first();
  if (n && n.n >= FAIL_LIMIT) return noIndex(bad('Too many tries. Wait a minute and try again.', 429));
  await env.DB.batch([env.DB.prepare('INSERT INTO public_hits(ip_hash, at) VALUES (?, ?)').bind(k, nowIso()), env.DB.prepare('DELETE FROM public_hits WHERE at < ?').bind(new Date(Date.now() - 3600000).toISOString())]);
  return noIndex(bad('This link is not valid.', 404));
}
async function reviewLoad(env, req, token) {
  if (!isLinkToken(token)) return { res: await reviewFail(env, req) };
  const link = await env.DB.prepare('SELECT * FROM post_links WHERE token_hash = ?').bind(await sha256hex(token)).first();
  if (!link) return { res: await reviewFail(env, req) };
  const post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(link.post_id).first();
  const state = linkState({ link, post, nowMs: Date.now() });
  if (state === 'invalid') return { res: noIndex(bad('This link is not valid.', 404)) };
  return { link, post, state };
}
const GONE = {
  revoked: 'This link was switched off. Ask us for a new one.',
  expired: 'This link has expired. Links last 24 hours. Ask us for a new one.',
  stale: 'We changed this draft after sending it. Ask us for the new link.'
};
const gone = (state) => noIndex(json({ state, error: GONE[state] }, 410));
/* 1.9.32: the owner's photo (as a data link, so the client pages need no sign-in to show it) and headline */
async function faceOf(env, post) {
  const own = post.client_id ? await env.DB.prepare('SELECT id, li_headline FROM clients WHERE id = ?').bind(post.client_id).first()
    : ((await env.DB.prepare("SELECT id, name, li_headline FROM users WHERE role = 'founder' AND active = 1").all()).results.find((u) => post.for_founder && ownerOf(u) === post.for_founder) || null);
  if (!own) return { who_photo: null, who_headline: null };
  const a = await env.DB.prepare('SELECT mime, data FROM avatars WHERE kind = ? AND id = ?').bind(post.client_id ? 'client' : 'user', own.id).first();
  const okMime = a && /^image\/(jpeg|png|webp)$/.test(a.mime);
  return { who_photo: okMime ? 'data:' + a.mime + ';base64,' + a.data : null, who_headline: own.li_headline || null };
}
async function setMyHeadline(env, user, req) {
  if (user.claude) return bad('Not allowed.', 403);
  const b = await readJson(req);
  const h = headlineOk(b.headline);
  if (!h.ok) return bad(h.error);
  await env.DB.prepare('UPDATE users SET li_headline = ? WHERE id = ?').bind(h.value, user.id).run();
  await log(env, user.login_id, 'headline_set', 'user', user.id);
  return json({ ok: true, headline: h.value });
}
async function personName(env, post) {
  if (post.client_id) { const c = await env.DB.prepare('SELECT name FROM clients WHERE id = ?').bind(post.client_id).first(); return c ? c.name : 'Client'; }
  return post.for_founder || '';
}
async function reviewView(env, req, token) {
  const x = await reviewLoad(env, req, token); if (x.res) return x.res;
  if (GONE[x.state]) return gone(x.state);
  const { link, post, state } = x;
  await env.DB.prepare('UPDATE post_links SET opened = opened + 1, last_opened_at = ? WHERE id = ?').bind(nowIso(), link.id).run();
  const viewer = await sessionUser(env, req).catch(() => null);   // 1.9.13: signed in as this post's client: open it in her space
  const space = viewer && viewer.role === 'client' && viewer.client_id && viewer.client_id === post.client_id ? '/app/c/#post=' + post.id : null;
  const cm = await env.DB.prepare('SELECT id, parent_id, version, quote, text, by_name, side, resolved, created_at FROM post_comments WHERE post_id = ? ORDER BY created_at, rowid LIMIT 200').bind(post.id).all();
  const viaLink = typeof post.approved_by === 'string' && post.approved_by.endsWith('(approval link)');
  return noIndex(json({
    state, space, ref: refLabel(post.ref_no), draft: link.version, who: await personName(env, post), ...(await faceOf(env, post)), type: post.post_type || 'text',
    planned: post.scheduled_date ? { date: post.scheduled_date, time: post.post_time || null, tz: post.tz || null } : null,
    body: post.body, first_comment: post.first_comment || null, expires_at: link.expires_at,
    files: (await filesOf(env, post.id, link.version)).map((f) => ({ id: f.id, kind: f.kind, mime: f.mime, name: f.name, w: f.w, h: f.h })),
    approved: state === 'approved' ? { by: viaLink ? post.approved_by.replace(/ \(approval link\)$/, '') : 'the team', at: post.approved_at } : null,
    comments: cm.results.map((c) => ({ id: c.id, parent_id: c.parent_id, draft: c.version, quote: c.quote, text: c.text, by: c.side === 'us' ? 'Team' : c.by_name, side: c.side, resolved: !!c.resolved, at: c.created_at })),
    comments_auto: !!post.auto_comments,
    comment_plan: (await planRows(env, post.id)).map((c) => ({ n: c.n, text: c.text, after_min: c.after_min, pin: !!c.pin }))
  }));
}
async function reviewApprove(env, ctx, req, token) {
  const b = await readJson(req);
  const x = await reviewLoad(env, req, token); if (x.res) return x.res;
  if (GONE[x.state]) return gone(x.state);
  if (x.state !== 'open') return noIndex(bad(x.state === 'approved' ? 'This draft is already approved.' : 'Changes were already asked for on this draft.', 409));
  const { post, link } = x, name = cleanName(b.name), t = nowIso(), who = (name + ' (approval link)').slice(0, 120);
  const claim = await env.DB.prepare("UPDATE posts SET status = 'approved', approved_version = version, approved_by = ?, approved_at = ?, approved_note = ?, updated_at = ? WHERE id = ? AND status = 'review' AND version = ?").bind(who, t, 'Approved on the approval link', t, post.id, link.version).run();
  if (!claim.meta || claim.meta.changes < 1) return noIndex(bad('This draft was already answered.', 409));
  await env.DB.prepare('INSERT INTO inbox_items(id,kind,text,post_id,read,created_by,created_at) VALUES (?,?,?,?,0,?,?)').bind(id('ib_'), 'approved', str(refLabel(post.ref_no) + ' "' + post.title + '": draft ' + link.version + ' approved by ' + name + ' on the approval link', 1000), post.id, null, t).run();
  await log(env, 'approval-link', 'post_approved', 'post', post.id, 'draft ' + link.version);
  if (ctx) ctx.waitUntil(notify(env, 'alerts', refLabel(post.ref_no) + ' "' + post.title + '" approved by ' + name + ' on the link.'));
  return noIndex(json({ ok: true }));
}
async function reviewChanges(env, ctx, req, token) {
  const b = await readJson(req);
  const x = await reviewLoad(env, req, token); if (x.res) return x.res;
  if (GONE[x.state]) return gone(x.state);
  const note = fld(b, 'note', 500);
  if (note.err) return noIndex(bad(note.err));
  if (x.state !== 'open') return noIndex(bad(x.state === 'approved' ? 'This draft is already approved.' : 'Changes were already asked for on this draft.', 409));
  if (!note.has || note.v.length < 3) return noIndex(bad('Tell us what to change.'));
  const { post, link } = x, name = cleanName(b.name), t = nowIso();
  const claim = await env.DB.prepare("UPDATE posts SET status = 'feedback', approved_version = NULL, approved_by = NULL, approved_at = NULL, approved_note = NULL, updated_at = ? WHERE id = ? AND status = 'review' AND version = ?").bind(t, post.id, link.version).run();
  if (!claim.meta || claim.meta.changes < 1) return noIndex(bad('This draft was already answered.', 409));
  await env.DB.prepare('INSERT INTO inbox_items(id,kind,text,post_id,read,created_by,created_at) VALUES (?,?,?,?,0,?,?)').bind(id('ib_'), 'feedback', str(refLabel(post.ref_no) + ' "' + post.title + '": ' + name + ' asked for changes on draft ' + link.version + ': ' + note.v, 1000), post.id, null, t).run();
  await log(env, 'approval-link', 'post_changes_asked', 'post', post.id, 'draft ' + link.version);
  if (ctx) ctx.waitUntil(notify(env, 'alerts', refLabel(post.ref_no) + ' "' + post.title + '": ' + name + ' asked for changes.'));
  return noIndex(json({ ok: true }));
}
async function addComment(env, post, version, side, by, b) {
  const text = fld(b, 'text', 500);
  if (text.err) return { err: text.err };
  if (typeof b.text === 'string' && b.text.trim().length > 500) return { err: 'Keep a comment to 500 characters.' };
  if (!text.has || !text.v) return { err: 'Write your comment first.' };
  let parent = null;
  if ('parent_id' in b && b.parent_id !== null) {
    if (typeof b.parent_id !== 'string' || !(await env.DB.prepare('SELECT id FROM post_comments WHERE id = ? AND post_id = ?').bind(b.parent_id.slice(0, 40), post.id).first())) return { err: 'That comment was not found.' };
    parent = b.parent_id;
  }
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM post_comments WHERE post_id = ?').bind(post.id).first();
  if (n && n.n >= MAX_COMMENTS) return { err: 'There are too many comments on this post.', status: 409 };
  const cid = id('cm_'), q = cleanQuote(b.quote, post.body);
  await env.DB.prepare('INSERT INTO post_comments(id,post_id,version,parent_id,quote,text,by_name,side,resolved,created_at) VALUES (?,?,?,?,?,?,?,?,0,?)').bind(cid, post.id, version, parent, q, text.v, by, side, nowIso()).run();
  return { id: cid, text: text.v, quote: q };
}
async function reviewComment(env, ctx, req, token) {
  const b = await readJson(req);
  const x = await reviewLoad(env, req, token); if (x.res) return x.res;
  if (GONE[x.state]) return gone(x.state);
  const name = cleanName(b.name), r = await addComment(env, x.post, x.link.version, 'client', name, b);
  if (r.err) return noIndex(bad(r.err, r.status || 400));
  await env.DB.prepare('INSERT INTO inbox_items(id,kind,text,post_id,read,created_by,created_at) VALUES (?,?,?,?,0,?,?)').bind(id('ib_'), 'feedback', str(refLabel(x.post.ref_no) + ' "' + x.post.title + '": ' + name + ' left a comment' + (r.quote ? ' on "' + r.quote + '"' : '') + ': ' + r.text, 1000), x.post.id, null, nowIso()).run();
  if (ctx) ctx.waitUntil(notify(env, 'alerts', refLabel(x.post.ref_no) + ' "' + x.post.title + '": new comment from ' + name + '.'));
  return noIndex(json({ id: r.id }));
}
// ---------- the client door (1.9.0) ----------
// One private link per client, no sign-in. The page keeps the token after the # (never sent in a page request) and sends it in the x-door header.
// Every query below is tied to the door's client_id, so one client can never reach another client's posts, files or dates.
// itemId is given only by the three approval-item pages. A link made for one item opens that item and nothing else (1.9.43).
async function doorLoad(env, req, itemId) {
  const tk = req.headers.get('x-door') || '';
  if (!tk) {   // 1.9.13: no link: her own sign-in, tied to her client
    const u = await sessionUser(env, req);
    if (!u || u.role !== 'client' || !u.client_id) return { res: noIndex(bad('Sign in first.', 401)) };
    const client = await env.DB.prepare('SELECT id, name, company, owner, next_checkin, pilot_end FROM clients WHERE id = ?').bind(u.client_id).first();
    if (!client) return { res: noIndex(bad('Sign in first.', 401)) };
    return { door: null, user: u, client };
  }
  if (!isDoorToken(tk)) return { res: await reviewFail(env, req) };
  const d = await env.DB.prepare('SELECT * FROM client_doors WHERE token_hash = ? AND revoked = 0').bind(await sha256hex(tk)).first();
  if (!d) return { res: await reviewFail(env, req) };
  if (!itemDoorOpen({ door: d, itemId, nowMs: Date.now() })) return { res: noIndex(bad('This link is not valid.', 404)) };
  const client = await env.DB.prepare('SELECT id, name, company, owner, next_checkin, pilot_end FROM clients WHERE id = ?').bind(d.client_id).first();
  if (!client) return { res: noIndex(bad('This link is not valid.', 404)) };
  return { door: d, client };
}
async function doorView_(env, req) {
  const x = await doorLoad(env, req); if (x.res) return x.res;
  const cid = x.client.id, today = todayStr();
  const [po, st, ev] = await Promise.all([
    env.DB.prepare('SELECT id, client_id, ref_no, status, version, body, scheduled_date, post_time, tz, url, published_at, suggested FROM posts WHERE client_id = ? ORDER BY updated_at DESC LIMIT 500').bind(cid).all(),
    env.DB.prepare('SELECT s.* FROM post_stats s JOIN posts p ON p.id = s.post_id WHERE p.client_id = ?').bind(cid).all(),
    env.DB.prepare('SELECT id, client_id, visible_to_client, date, start_time, title, kind FROM events WHERE client_id = ? AND visible_to_client = 1 AND date >= ? ORDER BY date LIMIT 200').bind(cid, today).all()
  ]);
  if (x.door) await env.DB.prepare('UPDATE client_doors SET opened = opened + 1, last_opened_at = ? WHERE id = ?').bind(nowIso(), x.door.id).run();
  const li = connectionStatus(await liRow(env, 'client', cid));
  const ck = x.user ? await renewSession(env, req).catch(() => null) : null;   // her visit keeps her signed in
  const rp = await env.DB.prepare('SELECT id, client_id, title, period, size, is_new, file_at FROM client_reports WHERE client_id = ? ORDER BY file_at DESC LIMIT 200').bind(cid).all();
  return noIndex(json({ ...doorView({ client: x.client, posts: po.results, stats: st.results, events: ev.results, today }), reports: reportsForDoor(rp.results, cid), invoices: await doorInvoiceList(env, cid), items: await doorItems(env, cid), linkedin: li, comments_due: await doorCommentsDue(env, cid), signed_in: !!x.user }, 200, ck ? { 'set-cookie': ck } : {}));
}
async function doorPost(env, x, pid) {
  if (typeof pid !== 'string' || pid.length > 40) return null;
  return env.DB.prepare('SELECT * FROM posts WHERE id = ? AND client_id = ?').bind(pid, x.client.id).first();
}
async function doorPostView(env, req, pid) {
  const x = await doorLoad(env, req); if (x.res) return x.res;
  const post = await doorPost(env, x, pid);
  if (!post) return noIndex(bad('Not found.', 404));
  const st = await env.DB.prepare('SELECT * FROM post_stats WHERE post_id = ?').bind(post.id).first();
  const hidden = post.status === 'draft' || post.status === 'feedback';   // our edits are not shown until we send them
  const cm = await env.DB.prepare('SELECT id, parent_id, version, quote, text, by_name, side, resolved, created_at FROM post_comments WHERE post_id = ? ORDER BY created_at, rowid LIMIT 200').bind(post.id).all();
  return noIndex(json({
    id: post.id, ref: refLabel(post.ref_no), label: hidden ? (post.suggested && post.version === 1 ? 'Your idea, we are on it: ' + postLabel(post.body) : 'Being written') : postLabel(post.body), status: post.status, draft: post.version, can_answer: post.status === 'review',   // 1.9.14: the label of a draft we are writing is hidden too
    who: x.client.name, ...(await faceOf(env, post)), type: post.post_type || 'text', body: hidden ? null : post.body, first_comment: hidden ? null : post.first_comment || null,
    planned: post.scheduled_date ? { date: post.scheduled_date, time: post.post_time || null, tz: post.tz || null } : null,
    url: post.status === 'published' ? post.url || null : null, published_at: post.published_at || null, numbers: post.status === 'published' ? numbersOf(st) : null,
    files: hidden ? [] : (await filesOf(env, post.id, post.version)).map((f) => ({ id: f.id, kind: f.kind, mime: f.mime, name: f.name, w: f.w, h: f.h })),
    approved: post.approved_at ? { at: post.approved_at, version: post.approved_version } : null,
    comments: cm.results.map((c) => ({ id: c.id, parent_id: c.parent_id, draft: c.version, quote: c.quote, text: c.text, by: c.side === 'us' ? 'Team' : c.by_name, side: c.side, resolved: !!c.resolved, at: c.created_at })),
    comments_auto: !hidden && !!post.auto_comments,
    comment_plan: hidden ? [] : planOut(await planRows(env, post.id), post).map((c) => ({ id: c.id, n: c.n, text: c.text, after_min: c.after_min, pin: c.pin, state: c.state, due_at: c.due_at }))
  }));
}
async function doorFile(env, req, fid) {
  const x = await doorLoad(env, req); if (x.res) return x.res;
  const row = typeof fid === 'string' && fid.length < 40 ? await env.DB.prepare("SELECT f.* FROM post_files f JOIN posts p ON p.id = f.post_id WHERE f.id = ? AND p.client_id = ? AND f.version = p.version AND p.status NOT IN ('draft', 'feedback')").bind(fid, x.client.id).first() : null;
  if (!row) return noIndex(bad('Not found.', 404));
  const obj = await env.FILES.get(row.r2_key);
  if (!obj) return noIndex(bad('Not found.', 404));
  const res = fileResponse(obj, row, wantsDownload(req));
  res.headers.set('cache-control', 'no-store');
  return noIndex(res);
}
async function doorAnswer(env, ctx, req, pid, kind) {
  const b = await readJson(req);
  const x = await doorLoad(env, req); if (x.res) return x.res;
  const post = await doorPost(env, x, pid);
  if (!post) return noIndex(bad('Not found.', 404));
  const name = x.client.name, t = nowIso(), ref = refLabel(post.ref_no);
  if (kind === 'comments') {
    if (post.status === 'draft' || post.status === 'published') return noIndex(bad(post.status === 'draft' ? 'We are still writing this one.' : 'This post is already live.', 409));
    const r = await addComment(env, post, post.version, 'client', str(name, 60), b);
    if (r.err) return noIndex(bad(r.err, r.status || 400));
    await env.DB.prepare('INSERT INTO inbox_items(id,kind,text,post_id,client_id,read,created_by,created_at) VALUES (?,?,?,?,?,0,?,?)').bind(id('ib_'), 'feedback', str(ref + ' "' + post.title + '": ' + name + ' left a comment on the client door' + (r.quote ? ' on "' + r.quote + '"' : '') + ': ' + r.text, 1000), post.id, x.client.id, null, t).run();
    if (ctx) ctx.waitUntil(notify(env, 'alerts', ref + ' "' + post.title + '": new comment from ' + name + ' on the client door.'));
    return noIndex(json({ id: r.id }));
  }
  if (!Number.isInteger(b.draft)) return noIndex(bad('Missing draft.'));
  let note = null;
  if (kind === 'changes') {
    const n = fld(b, 'note', 500);
    if (n.err) return noIndex(bad(n.err));
    if (!n.has || n.v.length < 3) return noIndex(bad('Tell us what to change.'));
    note = n.v;
  }
  if (post.status !== 'review') return noIndex(bad(post.status === 'approved' ? 'This draft is already approved.' : 'This post is not waiting for you.', 409));
  if (b.draft !== post.version) return noIndex(bad('We changed this draft since you opened it. Reload to see the new one.', 409));
  const claim = kind === 'approve'
    ? await env.DB.prepare("UPDATE posts SET status = 'approved', approved_version = version, approved_by = ?, approved_at = ?, approved_note = ?, updated_at = ? WHERE id = ? AND client_id = ? AND status = 'review' AND version = ?").bind(str(name + ' (client door)', 120), t, 'Approved on the client door', t, post.id, x.client.id, b.draft).run()
    : await env.DB.prepare("UPDATE posts SET status = 'feedback', approved_version = NULL, approved_by = NULL, approved_at = NULL, approved_note = NULL, updated_at = ? WHERE id = ? AND client_id = ? AND status = 'review' AND version = ?").bind(t, post.id, x.client.id, b.draft).run();
  if (!claim.meta || claim.meta.changes < 1) return noIndex(bad('This draft was already answered.', 409));
  const what = kind === 'approve' ? 'draft ' + b.draft + ' approved by ' + name + ' on the client door' : name + ' asked for changes on draft ' + b.draft + ' on the client door: ' + note;
  await env.DB.prepare('INSERT INTO inbox_items(id,kind,text,post_id,client_id,read,created_by,created_at) VALUES (?,?,?,?,?,0,?,?)').bind(id('ib_'), kind === 'approve' ? 'approved' : 'feedback', str(ref + ' "' + post.title + '": ' + what, 1000), post.id, x.client.id, null, t).run();
  await log(env, 'client-door', kind === 'approve' ? 'post_approved' : 'post_changes_asked', 'post', post.id, 'draft ' + b.draft);
  if (ctx) ctx.waitUntil(notify(env, 'alerts', ref + ' "' + post.title + '": ' + (kind === 'approve' ? 'approved by ' + name : name + ' asked for changes') + ' on the client door.'));
  return noIndex(json({ ok: true }));
}
async function doorCreate(env, user, cid, origin) {
  const c = await env.DB.prepare('SELECT id, name FROM clients WHERE id = ?').bind(cid).first();
  if (!c) return bad('Not found.', 404);
  const token = 'cd_' + randomHex(32);
  await env.DB.batch([
    env.DB.prepare('UPDATE client_doors SET revoked = 1 WHERE client_id = ? AND revoked = 0 AND item_id IS NULL').bind(cid),
    env.DB.prepare('INSERT INTO client_doors(id,token_hash,client_id,created_by,created_at) VALUES (?,?,?,?,?)').bind(id('door_'), await sha256hex(token), cid, ownerOf(user), nowIso())
  ]);
  await log(env, user.login_id, 'client_door_created', 'client', cid, c.name);
  return json({ url: origin + '/app/c/#' + token });
}
async function doorRevoke(env, user, cid) {
  if (!(await env.DB.prepare('SELECT id FROM clients WHERE id = ?').bind(cid).first())) return bad('Not found.', 404);
  const r = await env.DB.prepare('UPDATE client_doors SET revoked = 1 WHERE client_id = ? AND revoked = 0').bind(cid).run();
  await log(env, user.login_id, 'client_door_revoked', 'client', cid);
  return json({ revoked: (r.meta && r.meta.changes) || 0 });
}

// ---------- 1.9.24: reports on the client door ----------
// A founder uploads a PDF for one client. The client opens it on their door, read only. Every query is tied to the client id,
// so a report id from another client is simply not found. Only PDFs pass (by their first bytes), up to 15 MB, 100 a client.
const REPORT_COLS = 'id, title, period, name, size, is_new, opened, last_opened_at, created_by, created_at, file_at, updated_at';
function reportHeaders(res, row) {
  res.headers.set('cache-control', 'no-store, private');
  res.headers.set('content-security-policy', "sandbox; default-src 'none'");   // opened straight in a tab it still runs nothing
  res.headers.set('content-disposition', reportDisposition(row.title, row.period));
  return noIndex(res);
}
async function reportBody(req) {
  if (+(req.headers.get('content-length') || 0) > REPORT_MAX_BYTES) return { res: bad('Reports can be up to 15 MB.', 413) };
  const buf = new Uint8Array(await req.arrayBuffer());
  if (buf.length > REPORT_MAX_BYTES) return { res: bad('Reports can be up to 15 MB.', 413) };
  if (!buf.length) return { res: bad('The file is empty.') };
  if (!isPdf(buf)) return { res: bad('Reports must be PDF files.', 415) };
  return { buf };
}
async function reportsList(env, cid) {
  if (!(await env.DB.prepare('SELECT id FROM clients WHERE id = ?').bind(cid).first())) return bad('Not found.', 404);
  const r = await env.DB.prepare('SELECT ' + REPORT_COLS + ' FROM client_reports WHERE client_id = ? ORDER BY file_at DESC LIMIT 200').bind(cid).all();
  return json({ reports: r.results });
}
async function reportUpload(env, user, cid, req) {
  const c = await env.DB.prepare('SELECT id FROM clients WHERE id = ?').bind(cid).first();
  if (!c) return bad('Not found.', 404);
  const meta = readMeta(req.headers);
  const t = cleanTitle(meta.title); if (t.err) return bad(t.err);
  const p = cleanPeriod(meta.period); if (p.err) return bad(p.err);
  const b = await reportBody(req); if (b.res) return b.res;
  const rid = id('rp_'), key = 'reports/' + cid + '/' + rid + '/' + randomHex(6), now = nowIso();
  await env.FILES.put(key, b.buf, { httpMetadata: { contentType: 'application/pdf' } });
  // the cap is checked inside the insert, so uploads at the same moment cannot pass it
  const ins = await env.DB.prepare(`INSERT INTO client_reports(id,client_id,title,period,name,size,r2_key,is_new,created_by,created_at,file_at,updated_at)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM client_reports WHERE client_id = ?) < ?`)
    .bind(rid, cid, t.v, p.v, cleanFileName(meta.name || 'report.pdf'), b.buf.length, key, meta.isNew ? 1 : 0, ownerOf(user), now, now, now, cid, REPORT_MAX_PER_CLIENT).run();
  if (!ins.meta || ins.meta.changes < 1) { await env.FILES.delete(key); return bad('This client has 100 reports. Delete an old one first.', 409); }
  await log(env, user.login_id, 'client_report_added', 'client', cid, t.v);
  return json(await env.DB.prepare('SELECT ' + REPORT_COLS + ' FROM client_reports WHERE id = ?').bind(rid).first());
}
async function reportReplace(env, user, cid, rid, req) {
  const row = await env.DB.prepare('SELECT id, r2_key FROM client_reports WHERE id = ? AND client_id = ?').bind(rid, cid).first();
  if (!row) return bad('Not found.', 404);
  const meta = readMeta(req.headers);
  const t = meta.title == null ? { v: null } : cleanTitle(meta.title); if (t.err) return bad(t.err);
  const p = cleanPeriod(meta.period); if (p.err) return bad(p.err);
  const b = await reportBody(req); if (b.res) return b.res;
  const key = 'reports/' + cid + '/' + rid + '/' + randomHex(6), now = nowIso();
  await env.FILES.put(key, b.buf, { httpMetadata: { contentType: 'application/pdf' } });
  // tied to the key we read, so two replaces at once cannot leave a file behind
  const u = await env.DB.prepare('UPDATE client_reports SET r2_key = ?, size = ?, name = ?, title = COALESCE(?, title), period = CASE WHEN ? THEN ? ELSE period END, is_new = CASE WHEN ? THEN 1 ELSE is_new END, file_at = ?, updated_at = ? WHERE id = ? AND client_id = ? AND r2_key = ?')
    .bind(key, b.buf.length, cleanFileName(meta.name || 'report.pdf'), t.v, meta.period === undefined ? 0 : 1, p.v, meta.isNew ? 1 : 0, now, now, rid, cid, row.r2_key).run();
  if (!u.meta || u.meta.changes < 1) { await env.FILES.delete(key); return bad('This report changed or was deleted. Reload and try again.', 409); }
  await env.FILES.delete(row.r2_key);
  await log(env, user.login_id, 'client_report_replaced', 'client', cid, rid);
  return json(await env.DB.prepare('SELECT ' + REPORT_COLS + ' FROM client_reports WHERE id = ?').bind(rid).first());
}
async function reportEdit(env, user, cid, rid, req) {
  const b = await readJson(req);
  const row = await env.DB.prepare('SELECT id FROM client_reports WHERE id = ? AND client_id = ?').bind(rid, cid).first();
  if (!row) return bad('Not found.', 404);
  const sets = [], vals = [];
  if ('title' in b) { const t = cleanTitle(b.title); if (t.err) return bad(t.err); sets.push('title = ?'); vals.push(t.v); }
  if ('period' in b) { const p = cleanPeriod(b.period); if (p.err) return bad(p.err); sets.push('period = ?'); vals.push(p.v); }
  if ('is_new' in b) { if (typeof b.is_new !== 'boolean') return bad('Bad is_new.'); sets.push('is_new = ?'); vals.push(b.is_new ? 1 : 0); }
  if (!sets.length) return bad('Nothing to change.');
  await env.DB.prepare('UPDATE client_reports SET ' + sets.join(', ') + ', updated_at = ? WHERE id = ? AND client_id = ?').bind(...vals, nowIso(), rid, cid).run();
  await log(env, user.login_id, 'client_report_changed', 'client', cid, rid);
  return json(await env.DB.prepare('SELECT ' + REPORT_COLS + ' FROM client_reports WHERE id = ?').bind(rid).first());
}
async function reportDelete(env, user, cid, rid) {
  const row = await env.DB.prepare('SELECT id, r2_key, title FROM client_reports WHERE id = ? AND client_id = ?').bind(rid, cid).first();
  if (!row) return bad('Not found.', 404);
  const d = await env.DB.prepare('DELETE FROM client_reports WHERE id = ? AND client_id = ?').bind(rid, cid).run();
  if (!d.meta || d.meta.changes < 1) return bad('Not found.', 404);   // two deletes at once: only one wins
  await env.FILES.delete(row.r2_key);
  await log(env, user.login_id, 'client_report_deleted', 'client', cid, row.title);
  return json({ ok: true });
}
const pdfOut = (obj, row) => reportHeaders(withSec(new Response(obj.body, { status: 200, headers: { 'content-type': 'application/pdf', 'content-length': String(row.size) } })), row);
async function reportFileFounder(env, cid, rid) {
  const row = await env.DB.prepare('SELECT * FROM client_reports WHERE id = ? AND client_id = ?').bind(rid, cid).first();
  if (!row) return bad('Not found.', 404);
  const obj = await env.FILES.get(row.r2_key);
  return obj ? pdfOut(obj, row) : bad('Not found.', 404);
}
async function doorReport(env, req, rid) {
  const x = await doorLoad(env, req); if (x.res) return x.res;
  const row = typeof rid === 'string' && /^rp_[0-9a-f]{12}$/.test(rid) ? await env.DB.prepare('SELECT * FROM client_reports WHERE id = ? AND client_id = ?').bind(rid, x.client.id).first() : null;
  if (!row) return noIndex(bad('Not found.', 404));
  const obj = await env.FILES.get(row.r2_key);
  if (!obj) return noIndex(bad('Not found.', 404));
  await env.DB.prepare('UPDATE client_reports SET is_new = 0, opened = opened + 1, last_opened_at = ? WHERE id = ? AND client_id = ?').bind(nowIso(), row.id, x.client.id).run();
  return pdfOut(obj, row);
}

// ---------- 1.9.28: approval items on the client door ----------
// Things that are not posts: an About text, an email signature, an email sequence. The team adds an item with parts, sends it,
// the client approves the whole item or asks for changes, and can comment on one part. An approved item is locked: a change is
// a new version, waiting on the client again. Every query is tied to the client id, so an id from another client is not found.
const ITEM_ID = /^ci_[0-9a-f]{12}$/, ITEM_FILE_ID = /^cf_[0-9a-f]{12}$/;
const ITEM_COLS = 'id, client_id, title, status, version, parts, created_by, created_by_id, created_at, updated_at, sent_at, answered_at, change_note, approved_at, approved_version';
const teamItem = (r) => r && ({ ...r, parts: partsFromJson(r.parts) });
async function itemRow(env, cid, iid) {
  if (typeof iid !== 'string' || !ITEM_ID.test(iid)) return null;
  return env.DB.prepare('SELECT ' + ITEM_COLS + ' FROM client_items WHERE id = ? AND client_id = ?').bind(iid, cid).first();
}
// every file a part names must be one of this item's own files
async function itemFilesOk(env, cid, iid, parts) {
  const ids = filesInParts(parts);
  if (!ids.length) return true;
  if (!iid) return false;
  const r = await env.DB.prepare('SELECT id FROM client_item_files WHERE item_id = ? AND client_id = ? AND id IN (' + ids.map(() => '?').join(',') + ')').bind(iid, cid, ...ids).all();
  return r.results.length === ids.length;
}
const snapshotStmt = (env, iid, version, title, parts, by, at) => env.DB.prepare('INSERT OR IGNORE INTO client_item_versions(item_id,version,title,parts,by_name,at) VALUES (?,?,?,?,?,?)').bind(iid, version, title, parts, by, at);
async function itemsList(env, cid) {
  if (!(await env.DB.prepare('SELECT id FROM clients WHERE id = ?').bind(cid).first())) return bad('Not found.', 404);
  const r = await env.DB.prepare('SELECT ' + ITEM_COLS + ', (SELECT COUNT(*) FROM client_item_comments c WHERE c.item_id = client_items.id) AS comments FROM client_items WHERE client_id = ? ORDER BY updated_at DESC LIMIT 300').bind(cid).all();
  return json({ items: r.results.map(teamItem) });
}
async function itemGet(env, cid, iid) {
  const row = await itemRow(env, cid, iid);
  if (!row) return bad('Not found.', 404);
  const [f, c, v] = await Promise.all([
    env.DB.prepare('SELECT id, mime, name, size, created_by, created_at FROM client_item_files WHERE item_id = ? AND client_id = ? ORDER BY created_at').bind(iid, cid).all(),
    env.DB.prepare('SELECT id, version, part, text, by_name, side, created_at FROM client_item_comments WHERE item_id = ? ORDER BY created_at, rowid LIMIT 500').bind(iid).all(),
    env.DB.prepare('SELECT version, title, parts, by_name, at FROM client_item_versions WHERE item_id = ? ORDER BY version LIMIT 100').bind(iid).all()
  ]);
  return json({ ...teamItem(row), files: f.results, comments: c.results, versions: v.results.map((x) => ({ ...x, parts: partsFromJson(x.parts) })) });
}
async function itemCreate(env, user, cid, req) {
  const b = await readJson(req);
  if (!(await env.DB.prepare('SELECT id FROM clients WHERE id = ?').bind(cid).first())) return bad('Not found.', 404);
  const t = cleanItemTitle(b.title); if (t.err) return bad(t.err);
  const p = cleanParts(b.parts); if (p.err) return bad(p.err);
  if (filesInParts(p.v).length) return bad('Add the item first, then its files.');
  const iid = id('ci_'), now = nowIso();
  const ins = await env.DB.prepare(`INSERT INTO client_items(id,client_id,title,status,version,parts,created_by,created_by_id,created_at,updated_at)
    SELECT ?,?,?,'draft',1,?,?,?,?,? WHERE (SELECT COUNT(*) FROM client_items WHERE client_id = ?) < ?`)
    .bind(iid, cid, t.v, JSON.stringify(p.v), ownerOf(user), user.id, now, now, cid, ITEM_MAX_PER_CLIENT).run();
  if (!ins.meta || ins.meta.changes < 1) return bad('This client has ' + ITEM_MAX_PER_CLIENT + ' items. Delete an old one first.', 409);
  await log(env, user.login_id, 'client_item_added', 'client', cid, t.v);
  return json(teamItem(await itemRow(env, cid, iid)));
}
async function itemEdit(env, user, cid, iid, req) {
  const b = await readJson(req);
  const row = await itemRow(env, cid, iid);
  if (!row) return bad('Not found.', 404);
  if (!Number.isInteger(b.version)) return bad('Missing version.');
  const t = b.title === undefined ? { v: row.title } : cleanItemTitle(b.title); if (t.err) return bad(t.err);
  const p = cleanParts(b.parts); if (p.err) return bad(p.err);
  if (!(await itemFilesOk(env, cid, iid, p.v))) return bad('A part names a file that is not on this item.');
  if (b.version !== row.version) return bad('Someone changed this item since you opened it. Reload and try again.', 409);
  const next = afterEdit(row.status, row.version), now = nowIso(), parts = JSON.stringify(p.v), by = ownerOf(user);
  // tied to the version and status we read, so two saves at once cannot both win
  const u = await env.DB.prepare('UPDATE client_items SET title = ?, parts = ?, status = ?, version = ?, change_note = CASE WHEN ? THEN NULL ELSE change_note END, sent_at = CASE WHEN ? THEN ? ELSE sent_at END, updated_at = ? WHERE id = ? AND client_id = ? AND version = ? AND status = ?')
    .bind(t.v, parts, next.status, next.version, next.snapshot ? 1 : 0, next.snapshot ? 1 : 0, now, now, iid, cid, row.version, row.status).run();
  if (!u.meta || u.meta.changes < 1) return bad('Someone changed this item since you opened it. Reload and try again.', 409);
  if (next.snapshot) await snapshotStmt(env, iid, next.version, t.v, parts, by, now).run();
  await log(env, user.login_id, next.snapshot ? 'client_item_new_version' : 'client_item_changed', 'item', iid, 'version ' + next.version);
  return json(teamItem(await itemRow(env, cid, iid)));
}
async function itemSend(env, user, cid, iid, req) {
  const b = await readJson(req);
  const row = await itemRow(env, cid, iid);
  if (!row) return bad('Not found.', 404);
  if (row.status !== 'draft') return bad('This item is already with the client.', 409);
  if (b.version !== row.version) return bad('Someone changed this item since you opened it. Reload and try again.', 409);
  const now = nowIso();
  const u = await env.DB.prepare("UPDATE client_items SET status = 'pending', sent_at = ?, updated_at = ? WHERE id = ? AND client_id = ? AND status = 'draft' AND version = ?").bind(now, now, iid, cid, row.version).run();
  if (!u.meta || u.meta.changes < 1) return bad('This item is already with the client.', 409);
  await snapshotStmt(env, iid, row.version, row.title, row.parts, ownerOf(user), now).run();
  await log(env, user.login_id, 'client_item_sent', 'item', iid, row.title);
  return json(teamItem(await itemRow(env, cid, iid)));
}
/** 1.9.33: the words and links to tell the client an item is ready. Only for an item that has been sent. The link is always our own sign-in page. */
async function itemShareInfo(env, req, cid, iid, user) {
  const row = await itemRow(env, cid, iid);
  if (!row) return { err: bad('Not found.', 404) };
  if (row.status === 'draft') return { err: bad('Send it to the client first, then tell them it is ready.', 409) };
  const c = await env.DB.prepare('SELECT name FROM clients WHERE id = ?').bind(cid).first();
  const u = await env.DB.prepare("SELECT email FROM users WHERE role = 'client' AND client_id = ? AND active = 1").bind(cid).first();
  // 1.9.43: a link made for this one item, so she needs no sign-in on her phone. The same link comes back while it has more than a day left,
  // so a message already sent keeps working. Checked by its hash; a sealed copy (server key) is kept only to show it again. At most ITEM_LINKS_LIVE stay on.
  let token = null;
  const live = (await env.DB.prepare('SELECT id, item_id, revoked, token_enc, expires_at FROM client_doors WHERE item_id = ? AND client_id = ? AND revoked = 0 ORDER BY created_at DESC, rowid DESC LIMIT 5').bind(iid, cid).all()).results;
  for (const d of live) {
    if (!itemLinkReusable({ door: d, nowMs: Date.now() })) continue;
    try { const t = await decryptSecret(d.token_enc, env.TOTP_KEY); if (isDoorToken(t)) { token = t; break; } } catch { /* a copy that cannot be read: make a new link */ }
  }
  if (!token) {
    token = 'cd_' + randomHex(32);
    let sealed = null; try { sealed = await encryptSecret(token, env.TOTP_KEY); } catch { /* no key here: the link works but cannot be shown again */ }
    await env.DB.batch([
      env.DB.prepare('INSERT INTO client_doors(id,token_hash,client_id,item_id,expires_at,token_enc,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)').bind(id('door_'), await sha256hex(token), cid, iid, itemLinkExpiry(Date.now()), sealed, ownerOf(user), nowIso()),
      env.DB.prepare('UPDATE client_doors SET revoked = 1 WHERE item_id = ? AND revoked = 0 AND id NOT IN (SELECT id FROM client_doors WHERE item_id = ? AND revoked = 0 ORDER BY created_at DESC, rowid DESC LIMIT ?)').bind(iid, iid, ITEM_LINKS_LIVE)
    ]);
  }
  const url = itemDoorUrl(new URL(req.url).origin, token, iid);   // always our own address
  return { row, url, email: u && u.email ? u.email : null, text: itemMessage({ client: c && c.name, title: row.title, url }) };
}
async function itemShare(env, user, cid, iid, req) {
  if (user.claude || user.role !== 'founder') return bad('Not allowed.', 403);
  const x = await itemShareInfo(env, req, cid, iid, user); if (x.err) return x.err;
  return json({ text: x.text, url: x.url, whatsapp: whatsappLink(x.text), can_email: !!x.email });
}
async function itemEmail(env, user, cid, iid, req) {
  if (user.claude || user.role !== 'founder') return bad('Not allowed.', 403);
  const x = await itemShareInfo(env, req, cid, iid, user); if (x.err) return x.err;
  if (!x.email) return bad('No email on file for this client. Add it when you give them a sign-in, or send the message by WhatsApp.', 409);
  try { await sendMail(env, { to: x.email, subject: itemMailSubject(x.row.title), text: x.text }); }   // the address, words and link are ours, whatever was sent
  catch { return bad('The email could not be sent right now. Send it by WhatsApp instead.', 503); }
  await log(env, user.login_id, 'client_item_emailed', 'item', iid, x.row.title);
  return json({ ok: true });
}
async function itemDelete(env, user, cid, iid) {
  const row = await itemRow(env, cid, iid);
  if (!row) return bad('Not found.', 404);
  const files = (await env.DB.prepare('SELECT r2_key FROM client_item_files WHERE item_id = ? AND client_id = ?').bind(iid, cid).all()).results;
  const d = await env.DB.prepare('DELETE FROM client_items WHERE id = ? AND client_id = ?').bind(iid, cid).run();
  if (!d.meta || d.meta.changes < 1) return bad('Not found.', 404);   // two deletes at once: only one wins
  await env.DB.batch([
    env.DB.prepare('DELETE FROM client_item_files WHERE item_id = ?').bind(iid),
    env.DB.prepare('DELETE FROM client_item_comments WHERE item_id = ?').bind(iid),
    env.DB.prepare('DELETE FROM client_item_versions WHERE item_id = ?').bind(iid),
    env.DB.prepare('DELETE FROM client_doors WHERE item_id = ?').bind(iid)   // its links go with it (1.9.43)
  ]);
  if (files.length) await env.FILES.delete(files.map((f) => f.r2_key));
  await log(env, user.login_id, 'client_item_deleted', 'client', cid, row.title);
  return json({ ok: true });
}
async function itemFileUpload(env, user, cid, iid, req) {
  const row = await itemRow(env, cid, iid);
  if (!row) return bad('Not found.', 404);
  if (+(req.headers.get('content-length') || 0) > ITEM_MAX_BYTES) return bad('Files can be up to 10 MB.', 413);
  const buf = new Uint8Array(await req.arrayBuffer());
  if (buf.length > ITEM_MAX_BYTES) return bad('Files can be up to 10 MB.', 413);
  if (!buf.length) return bad('The file is empty.');
  const mime = sniffType(buf);
  if (!mime) return bad('That file type is not allowed. Use PNG, JPG, GIF, WebP or PDF.', 415);
  let raw = req.headers.get('x-file-name') || '';
  try { raw = decodeURIComponent(raw); } catch { /* keep it as sent */ }
  const fid = id('cf_'), key = 'items/' + cid + '/' + iid + '/' + fid, now = nowIso();
  await env.FILES.put(key, buf, { httpMetadata: { contentType: mime } });
  // the cap is checked inside the insert, and the item must still exist, so uploads at the same moment or after a delete leave nothing behind
  const ins = await env.DB.prepare(`INSERT INTO client_item_files(id,item_id,client_id,r2_key,mime,name,size,created_by,created_at)
    SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM client_item_files WHERE item_id = ?) < ? AND EXISTS (SELECT 1 FROM client_items WHERE id = ? AND client_id = ?)`)
    .bind(fid, iid, cid, key, mime, cleanFileName(raw || 'file'), buf.length, ownerOf(user), now, iid, ITEM_MAX_FILES, iid, cid).run();
  if (!ins.meta || ins.meta.changes < 1) { await env.FILES.delete(key); return bad('This item has ' + ITEM_MAX_FILES + ' files. Delete the item or start a new one.', 409); }
  await log(env, user.login_id, 'client_item_file_added', 'item', iid, mime);
  return json({ id: fid, mime, name: cleanFileName(raw || 'file'), size: buf.length });
}
async function itemFileGet(env, req, cid, iid, fid) {
  if (typeof fid !== 'string' || !ITEM_FILE_ID.test(fid) || typeof iid !== 'string' || !ITEM_ID.test(iid)) return bad('Not found.', 404);
  const row = await env.DB.prepare('SELECT * FROM client_item_files WHERE id = ? AND item_id = ? AND client_id = ?').bind(fid, iid, cid).first();
  if (!row) return bad('Not found.', 404);
  const obj = await env.FILES.get(row.r2_key);
  if (!obj) return bad('Not found.', 404);
  const res = fileResponse(obj, row, wantsDownload(req));
  res.headers.set('cache-control', 'no-store, private');
  return noIndex(res);
}
async function itemCommentAdd(env, iid, version, side, by, b, count) {
  if (b.text != null && typeof b.text !== 'string') return { err: 'Bad text.' };
  const text = cleanText(b.text || '', ITEM_COMMENT_MAX);
  if (!text.trim()) return { err: 'Write your comment first.' };
  const part = cleanPart(b.part, count); if (part.err) return { err: part.err };
  const cmid = id('cc_');
  await env.DB.prepare('INSERT INTO client_item_comments(id,item_id,version,part,text,by_name,side,created_at) VALUES (?,?,?,?,?,?,?,?)').bind(cmid, iid, version, part.v, text, str(by, 80), side, nowIso()).run();
  return { id: cmid, text, part: part.v };
}
async function itemTeamComment(env, user, cid, iid, req) {
  const b = await readJson(req);
  const row = await itemRow(env, cid, iid);
  if (!row) return bad('Not found.', 404);
  const r = await itemCommentAdd(env, iid, row.version, 'us', ownerOf(user), b, partsFromJson(row.parts).length);
  if (r.err) return bad(r.err);
  return json({ id: r.id });
}
// the client answered: the team inbox, Discord, and an email to the person who added it and to Tabish
async function itemAlert(env, ctx, row, client, kind, text) {
  const t = nowIso();
  await env.DB.prepare('INSERT INTO inbox_items(id,kind,text,client_id,read,created_by,created_at) VALUES (?,?,?,?,0,?,?)').bind(id('ib_'), kind === 'approved' ? 'approved' : 'feedback', str(text, 1000), client.id, null, t).run();
  const users = (await env.DB.prepare("SELECT id, login_id, email FROM users WHERE active = 1 AND role = 'founder' AND (id = ? OR login_id = ?)").bind(row.created_by_id || '', ALWAYS_TOLD).all()).results;
  const to = alertTo(row.created_by_id, users);
  const who = users.filter((u) => u.email && to.includes(u.email)).sort((a, b) => (a.login_id === ALWAYS_TOLD) - (b.login_id === ALWAYS_TOLD)).map((u) => u.login_id);
  await log(env, 'client-door', 'item_alert', 'item', row.id, kind + ': ' + [...new Set(who)].join(', '));
  const send = async () => {
    for (const e of to) { try { await sendMail(env, { to: e, subject: 'UNS: ' + client.name + ' ' + (kind === 'approved' ? 'approved' : kind === 'changes' ? 'asked for changes on' : 'commented on') + ' "' + row.title + '"', text: text + '\n\nOpen the client in the app to see it.' }); } catch { /* alerts never block the answer */ } }
    try { await notify(env, 'alerts', text); } catch { /* same */ }
  };
  if (ctx) ctx.waitUntil(send()); else await send();
}
async function doorItems(env, cid) {
  const r = await env.DB.prepare("SELECT id, client_id, title, status, version, parts, updated_at FROM client_items WHERE client_id = ? AND status != 'draft' ORDER BY updated_at DESC LIMIT 300").bind(cid).all();
  return itemsForDoor(r.results, cid);
}
async function doorItemRow(env, x, iid) {
  const row = await itemRow(env, x.client.id, iid);
  return row && row.status !== 'draft' ? row : null;
}
async function doorItemView(env, req, iid) {
  const x = await doorLoad(env, req, iid); if (x.res) return x.res;
  const row = await doorItemRow(env, x, iid);
  if (!row) return noIndex(bad('Not found.', 404));
  if (x.door && x.door.item_id) await env.DB.prepare('UPDATE client_doors SET opened = opened + 1, last_opened_at = ? WHERE id = ?').bind(nowIso(), x.door.id).run();
  const ids = filesInParts(partsFromJson(row.parts));
  const files = ids.length ? (await env.DB.prepare('SELECT id, mime, name, size FROM client_item_files WHERE item_id = ? AND client_id = ? AND id IN (' + ids.map(() => '?').join(',') + ')').bind(row.id, x.client.id, ...ids).all()).results : [];
  const cm = await env.DB.prepare('SELECT id, version, part, text, by_name, side, created_at FROM client_item_comments WHERE item_id = ? ORDER BY created_at, rowid LIMIT 500').bind(row.id).all();
  return noIndex(json({ ...itemForDoor(row, files), comments: cm.results.map((c) => ({ id: c.id, version: c.version, part: c.part, text: c.text, by: c.side === 'us' ? 'Team' : c.by_name, side: c.side, at: c.created_at })) }));
}
async function doorItemFile(env, req, iid, fid) {
  const x = await doorLoad(env, req, iid); if (x.res) return x.res;
  const row = await doorItemRow(env, x, iid);
  // only a file the version she is shown uses
  if (!row || typeof fid !== 'string' || !filesInParts(partsFromJson(row.parts)).includes(fid)) return noIndex(bad('Not found.', 404));
  return itemFileGet(env, req, x.client.id, iid, fid);
}
async function doorItemAnswer(env, ctx, req, iid, kind) {
  const b = await readJson(req);
  const x = await doorLoad(env, req, iid); if (x.res) return x.res;
  const row = await doorItemRow(env, x, iid);
  if (!row) return noIndex(bad('Not found.', 404));
  const name = x.client.name, t = nowIso();
  if (kind === 'comments') {
    const r = await itemCommentAdd(env, iid, row.version, 'client', name, b, partsFromJson(row.parts).length);
    if (r.err) return noIndex(bad(r.err));
    const part = r.part == null ? '' : ' (' + (partsFromJson(row.parts)[r.part] || {}).label + ')';
    await itemAlert(env, ctx, row, x.client, 'comment', '"' + row.title + '"' + part + ': ' + name + ' left a comment on the client door: ' + r.text);
    return noIndex(json({ id: r.id }));
  }
  let note = null;
  if (kind === 'changes') {
    if (b.note != null && typeof b.note !== 'string') return noIndex(bad('Bad note.'));
    note = cleanText(b.note || '', 1000);
    if (note.trim().length < 3) return noIndex(bad('Tell us what to change.'));
  }
  const why = canAnswer(row, b.version);
  if (why) return noIndex(bad(why, why === 'Missing version.' ? 400 : 409));
  const claim = kind === 'approve'
    ? await env.DB.prepare("UPDATE client_items SET status = 'approved', approved_at = ?, approved_version = version, answered_at = ?, updated_at = ? WHERE id = ? AND client_id = ? AND status = 'pending' AND version = ?").bind(t, t, t, iid, x.client.id, b.version).run()
    : await env.DB.prepare("UPDATE client_items SET status = 'changes', change_note = ?, answered_at = ?, updated_at = ? WHERE id = ? AND client_id = ? AND status = 'pending' AND version = ?").bind(note, t, t, iid, x.client.id, b.version).run();
  if (!claim.meta || claim.meta.changes < 1) return noIndex(bad('This was already answered.', 409));
  if (note) await env.DB.prepare('INSERT INTO client_item_comments(id,item_id,version,part,text,by_name,side,created_at) VALUES (?,?,?,NULL,?,?,?,?)').bind(id('cc_'), iid, row.version, 'Changes asked: ' + note, str(name, 80), 'client', t).run();
  await log(env, 'client-door', kind === 'approve' ? 'client_item_approved' : 'client_item_changes_asked', 'item', iid, 'version ' + row.version);
  await itemAlert(env, ctx, row, x.client, kind === 'approve' ? 'approved' : 'changes', '"' + row.title + '" version ' + row.version + ': ' + (kind === 'approve' ? 'approved by ' + name + ' on the client door.' : name + ' asked for changes on the client door: ' + note));
  return noIndex(json({ ok: true }));
}

// founders
async function postLinkCreate(env, user, pid, origin) {
  const post = await env.DB.prepare('SELECT id, status, version, title, ref_no, client_id FROM posts WHERE id = ?').bind(pid).first();
  if (!post) return bad('Not found.', 404);
  if (!post.client_id) return bad(OWN_NO_APPROVAL, 409);
  if (post.status !== 'review') return bad('Send the draft for approval first, then make the link.', 409);
  const token = 'pl_' + randomHex(32), t = nowIso(), exp = linkExpiry(Date.now());
  await env.DB.batch([
    env.DB.prepare('UPDATE post_links SET revoked = 1 WHERE post_id = ? AND revoked = 0').bind(pid),
    env.DB.prepare('INSERT INTO post_links(id,token_hash,post_id,version,created_by,created_at,expires_at) VALUES (?,?,?,?,?,?,?)').bind(id('lk_'), '' + (await sha256hex(token)), pid, post.version, ownerOf(user), t, exp)
  ]);
  await log(env, user.login_id, 'post_link_created', 'post', pid, 'draft ' + post.version);
  return json({ url: origin + '/app/r/' + token, expires_at: exp, draft: post.version });
}
async function postLinkRevoke(env, user, pid) {
  const post = await env.DB.prepare('SELECT id FROM posts WHERE id = ?').bind(pid).first();
  if (!post) return bad('Not found.', 404);
  const r = await env.DB.prepare('UPDATE post_links SET revoked = 1 WHERE post_id = ? AND revoked = 0').bind(pid).run();
  await log(env, user.login_id, 'post_link_revoked', 'post', pid);
  return json({ revoked: (r.meta && r.meta.changes) || 0 });
}
async function postCommentCreate(env, user, pid, req) {
  const b = await readJson(req);
  const post = await env.DB.prepare('SELECT id, version, body FROM posts WHERE id = ?').bind(pid).first();
  if (!post) return bad('Not found.', 404);
  const r = await addComment(env, post, post.version, 'us', ownerOf(user), { text: b.text, parent_id: b.parent_id });
  if (r.err) return bad(r.err, r.status || 400);
  return json({ id: r.id });
}
async function postCommentUpdate(env, pid, cid, req) {
  const b = await readJson(req);
  const c = await env.DB.prepare('SELECT id FROM post_comments WHERE id = ? AND post_id = ?').bind(cid, pid).first();
  if (!c) return bad('Not found.', 404);
  if (typeof b.resolved !== 'boolean') return bad('Say whether it is resolved.');
  await env.DB.prepare('UPDATE post_comments SET resolved = ? WHERE id = ?').bind(b.resolved ? 1 : 0, cid).run();
  return json({ ok: true });
}

// ---------- post files: images and PDFs (1.8.5) ----------
const FILE_COLS = 'id, kind, mime, size, name, w, h, position';
const canChangeFiles = (status) => status === 'draft' || status === 'feedback' || status === 'published';   // 1.9.8: live posts can get their visual after the fact
async function filesOf(env, pid, version) {
  return (await env.DB.prepare('SELECT ' + FILE_COLS + ' FROM post_files WHERE post_id = ? AND version = ? ORDER BY position, created_at').bind(pid, version).all()).results;
}
const wantsDownload = (req) => { try { return new URL(req.url).searchParams.get('download') === '1'; } catch { return false; } };   // 1.9.20: ?download=1 saves the creative
function fileResponse(obj, row, download = false) {
  const h = new Headers();
  h.set('content-type', row.mime);
  h.set('content-length', String(row.size));
  // PDFs and asked-for downloads (?download=1) save; images otherwise show in the page. The name is cleaned, given its real ending, and encoded, so it cannot break the header.
  h.set('content-disposition', contentDisposition(row, download));
  const res = withSec(new Response(obj.body, { status: 200, headers: h }));
  res.headers.set('cache-control', 'private, max-age=600');
  return res;
}
/** 1.9.37: after a file is added, the format follows the files (picture, GIF, carousel, PDF). A text or single-picture post only, and only upwards: a format someone chose stays. */
async function settleFormat(env, pid, version) {
  try {
    const cur = await env.DB.prepare('SELECT post_type FROM posts WHERE id = ?').bind(pid).first();
    if (!cur) return;
    const files = (await env.DB.prepare('SELECT kind, mime FROM post_files WHERE post_id = ? AND version = ?').bind(pid, version).all()).results;
    const up = upgradeType(cur.post_type, formatFromFiles(files));
    if (up !== (cur.post_type || 'text')) await env.DB.prepare('UPDATE posts SET post_type = ? WHERE id = ? AND post_type IS ?').bind(up, pid, cur.post_type).run();
  } catch { /* the format is a convenience: a failure here never loses the upload */ }
}
async function fileUpload(env, user, pid, req) {
  if (+(req.headers.get('content-length') || 0) > MAX_FILE_BYTES) return bad('Files can be up to 15 MB.', 413);
  const post = await env.DB.prepare('SELECT id, status, version FROM posts WHERE id = ?').bind(pid).first();
  if (!post) return bad('Not found.', 404);
  if (!canChangeFiles(post.status)) return bad('Move the post back to draft to change its files.', 409);
  const buf = new Uint8Array(await req.arrayBuffer());
  if (buf.length > MAX_FILE_BYTES) return bad('Files can be up to 15 MB.', 413);
  if (!buf.length) return bad('The file is empty.');
  const mime = sniffType(buf);
  if (!mime) return bad('That file type is not allowed. Use JPG, PNG, GIF, WebP or PDF.', 415);
  const kind = kindOf(mime);
  const kinds = (await env.DB.prepare('SELECT kind FROM post_files WHERE post_id = ? AND version = ?').bind(pid, post.version).all()).results.map((x) => x.kind);
  const why = canAdd(kinds, kind);
  if (why) return bad(why, 409);
  let raw = req.headers.get('x-file-name') || '';
  try { raw = decodeURIComponent(raw); } catch { /* keep it as sent */ }
  const name = cleanFileName(raw);
  // the size in the file's own header wins; the browser's hint is only used when the header cannot be read (1.9.1.1)
  const real = kind === 'image' ? imageSize(buf) : null, hw = dimHint(req.headers.get('x-image-w')), hh = dimHint(req.headers.get('x-image-h'));
  const w = kind !== 'image' ? null : real ? real.w : hw && hh ? hw : null, h = kind !== 'image' ? null : real ? real.h : hw && hh ? hh : null;
  const fid = id('pf_'), key = 'posts/' + pid + '/' + fid, t = nowIso(), v = post.version;
  await env.FILES.put(key, buf, { httpMetadata: { contentType: mime } });
  // The checks again inside one statement, so uploads at the same moment cannot pass 20 images or mix a PDF in.
  const ins = await env.DB.prepare(`INSERT INTO post_files(id,post_id,version,kind,mime,size,name,r2_key,w,h,position,created_by,created_at)
    SELECT ?,?,?,?,?,?,?,?,?,?,(SELECT COALESCE(MAX(position),-1)+1 FROM post_files WHERE post_id = ? AND version = ?),?,?
    WHERE (SELECT COUNT(*) FROM post_files WHERE post_id = ? AND version = ? AND kind = 'pdf') = 0
      AND (? = 'image' OR (SELECT COUNT(*) FROM post_files WHERE post_id = ? AND version = ?) = 0)
      AND (SELECT COUNT(*) FROM post_files WHERE post_id = ? AND version = ?) < ?
      AND (SELECT status FROM posts WHERE id = ?) IN ('draft','feedback','published') AND (SELECT version FROM posts WHERE id = ?) = ?`)
    .bind(fid, pid, v, kind, mime, buf.length, name, key, w, h, pid, v, ownerOf(user), t, pid, v, kind, pid, v, pid, v, MAX_IMAGES, pid, pid, v).run();
  if (!ins.meta || ins.meta.changes < 1) { await env.FILES.delete(key); return bad('That file does not fit on this post (one PDF, or up to 20 images).', 409); }
  await log(env, user.login_id, 'post_file_added', 'post', pid, kind + ' ' + name);
  await settleFormat(env, pid, v);
  const row = await env.DB.prepare('SELECT ' + FILE_COLS + ' FROM post_files WHERE id = ?').bind(fid).first();
  return json(row);
}
async function fileGet(env, req, pid, fid) {
  const row = await env.DB.prepare('SELECT * FROM post_files WHERE id = ? AND post_id = ?').bind(fid, pid).first();
  if (!row) return bad('Not found.', 404);
  const obj = await env.FILES.get(row.r2_key);
  if (!obj) return bad('Not found.', 404);
  return fileResponse(obj, row, wantsDownload(req));
}
async function fileDelete(env, user, pid, fid) {
  const post = await env.DB.prepare('SELECT status, version FROM posts WHERE id = ?').bind(pid).first();
  if (!post) return bad('Not found.', 404);
  const row = await env.DB.prepare('SELECT * FROM post_files WHERE id = ? AND post_id = ? AND version = ?').bind(fid, pid, post.version).first();
  if (!row) return bad('Not found.', 404);
  if (!canChangeFiles(post.status)) return bad('Move the post back to draft to change its files.', 409);
  const r = await env.DB.prepare('DELETE FROM post_files WHERE id = ?').bind(fid).run();
  if (!r.meta || r.meta.changes < 1) return bad('Not found.', 404);
  const still = await env.DB.prepare('SELECT COUNT(*) AS n FROM post_files WHERE r2_key = ?').bind(row.r2_key).first();
  if (!still || !still.n) await env.FILES.delete(row.r2_key);   // older drafts may still point at the same stored file
  await log(env, user.login_id, 'post_file_removed', 'post', pid, row.name);
  return json({ ok: true });
}
async function fileMove(env, pid, fid, req) {
  const b = await readJson(req);
  const post = await env.DB.prepare('SELECT status, version FROM posts WHERE id = ?').bind(pid).first();
  if (!post) return bad('Not found.', 404);
  const list = await filesOf(env, pid, post.version);
  const at = list.findIndex((f) => f.id === fid);
  if (at < 0) return bad('Not found.', 404);
  if (!canChangeFiles(post.status)) return bad('Move the post back to draft to change its files.', 409);
  if (!Number.isInteger(b.position) || b.position < 0 || b.position >= list.length) return bad('Bad position.');
  const [it] = list.splice(at, 1); list.splice(b.position, 0, it);
  await env.DB.batch(list.map((f, i) => env.DB.prepare('UPDATE post_files SET position = ? WHERE id = ?').bind(i, f.id)));
  return json({ ok: true });
}
async function reviewFile(env, req, token, fid) {
  const x = await reviewLoad(env, req, token); if (x.res) return x.res;
  if (GONE[x.state]) return gone(x.state);
  const row = await env.DB.prepare('SELECT * FROM post_files WHERE id = ? AND post_id = ? AND version = ?').bind(fid, x.post.id, x.link.version).first();
  if (!row) return noIndex(bad('Not found.', 404));
  const obj = await env.FILES.get(row.r2_key);
  if (!obj) return noIndex(bad('Not found.', 404));
  return noIndex(fileResponse(obj, row, wantsDownload(req)));
}

// ---------- UNS Sign (1.9.25) ----------
// Founders upload an agreement PDF, name the signers and make one private link each. The link token is the signer's only credential:
// no sign-in, only a hash is stored, it lasts 7 days and can be switched off. All signer text is shown with textContent on the page.
const SIGN_GONE = {
  void: 'This agreement was withdrawn. Ask us if you have questions.',
  revoked: 'This link was switched off. Ask us for a new one.',
  expired: 'This link has expired. Signing links last 7 days. Ask us for a new one.'
};
const signGone = (state) => noIndex(json({ state, error: SIGN_GONE[state] }, 410));
const bytesSha = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
const signTitle = (v) => { if (typeof v !== 'string') return null; const t = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim(); return t && t.length <= 200 ? t : null; };
const pdfName = (v) => { const n = cleanFileName(v); return /\.pdf$/i.test(n) ? n : n + '.pdf'; };
const pdfRow = (name, size) => ({ name, size, mime: 'application/pdf', kind: 'pdf' });
const signerCols = 'id, doc_id, n, name, email, token_hash, link_at, expires_at, revoked, opened, first_opened_at, signed_at';
function signDocOut(d, signers, nowMs = Date.now()) {
  return {
    id: d.id, title: d.title, file_name: d.file_name, size: d.size, sha256: d.sha256, pages: d.pages, email_code: !!d.email_code, status: d.status,
    created_by: d.created_by, created_at: d.created_at, completed_at: d.completed_at || null, final_sha256: d.final_sha256 || null, final_size: d.final_size || null,
    signers: signers.map((s) => ({ id: s.id, n: s.n, name: s.name, email: s.email, status: signerStatus(s, nowMs), opened: s.opened || 0, first_opened_at: s.first_opened_at || null, signed_at: s.signed_at || null, expires_at: s.token_hash ? s.expires_at : null }))
  };
}
async function signNote(env, ctx, text) {
  await env.DB.prepare('INSERT INTO inbox_items(id,kind,text,read,created_by,created_at) VALUES (?,?,?,0,?,?)').bind(id('ib_'), 'note', str(text, 1000), null, nowIso()).run();
  if (ctx) ctx.waitUntil(Promise.resolve().then(() => notify(env, 'alerts', text)).catch(() => {}));
}
/** When everyone has signed: the original PDF plus the certificate page, kept in R2. Safe to run twice: the bytes come out the same and only one run marks it complete. */
async function signFinalize(env, ctx, docId) {
  const doc = await env.DB.prepare('SELECT * FROM sign_docs WHERE id = ?').bind(docId).first();
  if (!doc || doc.status !== 'out') return !!doc && doc.status === 'completed';
  const ss = (await env.DB.prepare('SELECT * FROM sign_signers WHERE doc_id = ? ORDER BY n').bind(docId).all()).results;
  if (!ss.length || ss.some((s) => !s.signed_at)) return false;
  const orig = await env.FILES.get(doc.r2_key);
  if (!orig) throw new Error('UNS Sign: original PDF missing for ' + docId);
  const bytes = new Uint8Array(await orig.arrayBuffer());
  const signers = [];
  for (const s of ss) {
    const o = s.sig_key ? await env.FILES.get(s.sig_key) : null;
    signers.push({ name: s.name, typed: s.signed_name, email: s.email, signed_at: s.signed_at, viewed_at: s.first_opened_at, ip: s.ip, ua: s.user_agent, code: !!s.otp_ok_at, sig: o ? new Uint8Array(await o.arrayBuffer()) : null });
  }
  const completed = ss.map((s) => s.signed_at).sort().pop();
  const out = appendCertificate(bytes, { title: doc.title, file_name: doc.file_name, doc_id: doc.id, sha256: doc.sha256, pages: doc.pages, completed_at: completed, signers });
  const key = 'sign/' + doc.id + '/signed.pdf', h = await bytesSha(out);
  await env.FILES.put(key, out, { httpMetadata: { contentType: 'application/pdf' } });
  const r = await env.DB.prepare("UPDATE sign_docs SET status = 'completed', completed_at = ?, final_key = ?, final_sha256 = ?, final_size = ? WHERE id = ? AND status = 'out'").bind(completed, key, h, out.length, doc.id).run();
  if (r.meta && r.meta.changes > 0) {
    await log(env, 'uns-sign', 'sign_completed', 'sign_doc', doc.id, doc.title);
    await signNote(env, ctx, 'Agreement "' + doc.title + '" is signed by everyone. The signed PDF is in Agreements, Contracts.');
  }
  return true;
}
// ---- owner side (founders only, never Claude: these routes sit past both checks) ----
async function signDocsList(env, ctx) {
  const docs = (await env.DB.prepare('SELECT * FROM sign_docs ORDER BY created_at DESC LIMIT 100').all()).results;
  if (!docs.length) return json({ docs: [] });
  const ss = (await env.DB.prepare('SELECT ' + signerCols + ' FROM sign_signers WHERE doc_id IN (SELECT id FROM sign_docs ORDER BY created_at DESC LIMIT 100) ORDER BY n').all()).results;
  for (const d of docs) {   // a finish that failed half way is tried again here
    const mine = ss.filter((s) => s.doc_id === d.id);
    if (d.status === 'out' && mine.length && mine.every((s) => s.signed_at)) { try { if (await signFinalize(env, ctx, d.id)) Object.assign(d, await env.DB.prepare('SELECT * FROM sign_docs WHERE id = ?').bind(d.id).first()); } catch (e) { console.error('UNS Sign finish', e && e.message); } }
  }
  return json({ docs: docs.map((d) => signDocOut(d, ss.filter((s) => s.doc_id === d.id))) });
}
async function signDocCreate(env, user, req) {
  if (+(req.headers.get('content-length') || 0) > MAX_PDF_BYTES) return bad('Agreements can be up to 10 MB.', 413);
  let rawTitle = req.headers.get('x-title') || '', rawName = req.headers.get('x-file-name') || '';
  try { rawTitle = decodeURIComponent(rawTitle); } catch { rawTitle = ''; }
  try { rawName = decodeURIComponent(rawName); } catch { /* keep it as sent */ }
  const title = signTitle(rawTitle);
  if (!title) return bad('Give the agreement a title (up to 200 characters).');
  const buf = new Uint8Array(await req.arrayBuffer());
  if (buf.length > MAX_PDF_BYTES) return bad('Agreements can be up to 10 MB.', 413);
  if (!buf.length) return bad('The file is empty.');
  let head = ''; for (let i = 0; i < Math.min(1024, buf.length); i++) head += String.fromCharCode(buf[i]);
  if (!head.includes('%PDF-')) return bad('Upload the agreement as a PDF.', 415);
  const info = pdfInfo(buf);
  if (!info.ok) return bad(info.why === 'xrefstream' ? 'This PDF is saved in a way UNS Sign cannot add a certificate page to. Open it in Chrome, use Print, Save as PDF, and upload that file.'
    : info.why === 'encrypted' ? 'This PDF is locked with a password. Upload an unlocked copy.' : 'We could not read this PDF. Export it again and upload the new file.', 422);
  const did = id('sd_'), key = 'sign/' + did + '/original.pdf', t = nowIso(), h = await bytesSha(buf);
  await env.FILES.put(key, buf, { httpMetadata: { contentType: 'application/pdf' } });
  await env.DB.prepare('INSERT INTO sign_docs(id,title,file_name,r2_key,size,sha256,pages,email_code,status,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .bind(did, title, pdfName(rawName), key, buf.length, h, info.pages, req.headers.get('x-email-code') === '1' ? 1 : 0, 'out', ownerOf(user), t).run();
  await log(env, user.login_id, 'sign_doc_created', 'sign_doc', did, title);
  return json(signDocOut(await env.DB.prepare('SELECT * FROM sign_docs WHERE id = ?').bind(did).first(), []));
}
const signDocGet = (env, did) => env.DB.prepare('SELECT * FROM sign_docs WHERE id = ?').bind(did).first();
const signerGet = (env, did, sid) => env.DB.prepare('SELECT * FROM sign_signers WHERE id = ? AND doc_id = ?').bind(sid, did).first();
const anySigned = async (env, did) => !!(await env.DB.prepare('SELECT 1 AS x FROM sign_signers WHERE doc_id = ? AND signed_at IS NOT NULL LIMIT 1').bind(did).first());
async function signerAdd(env, user, did, req) {
  const b = await readJson(req);
  const doc = await signDocGet(env, did);
  if (!doc) return bad('Not found.', 404);
  const name = cleanSignerName(b.name), email = cleanSignerEmail(b.email);
  if (!name) return bad('Type the signer\'s full name.');
  if (!email) return bad('Type the signer\'s email address.');
  if (doc.status !== 'out') return bad('This agreement is ' + (doc.status === 'void' ? 'withdrawn' : 'already signed') + '.', 409);
  const sid = id('ss_');
  // all the checks again inside one statement, so two adds at the same moment cannot pass them both
  const r = await env.DB.prepare(`INSERT INTO sign_signers(id,doc_id,n,name,email)
    SELECT ?,?,(SELECT COALESCE(MAX(n),0)+1 FROM sign_signers WHERE doc_id = ?),?,?
    WHERE (SELECT status FROM sign_docs WHERE id = ?) = 'out'
      AND (SELECT COUNT(*) FROM sign_signers WHERE doc_id = ?) < ?
      AND NOT EXISTS (SELECT 1 FROM sign_signers WHERE doc_id = ? AND (signed_at IS NOT NULL OR email = ?))`)
    .bind(sid, did, did, name, email, did, did, MAX_SIGNERS, did, email).run();
  if (!r.meta || r.meta.changes < 1) {
    if (await anySigned(env, did)) return bad('Someone has signed already, so the list of signers is fixed.', 409);
    if (await env.DB.prepare('SELECT 1 AS x FROM sign_signers WHERE doc_id = ? AND email = ?').bind(did, email).first()) return bad('This email is already a signer on this agreement.', 409);
    return bad('An agreement can have up to ' + MAX_SIGNERS + ' signers.', 409);
  }
  await log(env, user.login_id, 'sign_signer_added', 'sign_doc', did, name);
  const s = await env.DB.prepare('SELECT ' + signerCols + ' FROM sign_signers WHERE id = ?').bind(sid).first();
  return json(signDocOut(doc, [s]).signers[0]);
}
async function signerRemove(env, user, did, sid) {
  const s = await signerGet(env, did, sid);
  if (!s) return bad('Not found.', 404);
  if (await anySigned(env, did)) return bad('Someone has signed already, so the list of signers is fixed.', 409);
  await env.DB.prepare('DELETE FROM sign_old_links WHERE signer_id = ?').bind(sid).run();
  const r = await env.DB.prepare('DELETE FROM sign_signers WHERE id = ? AND signed_at IS NULL AND NOT EXISTS (SELECT 1 FROM sign_signers WHERE doc_id = ? AND signed_at IS NOT NULL)').bind(sid, did).run();
  if (!r.meta || r.meta.changes < 1) return bad('Someone has signed already, so the list of signers is fixed.', 409);
  await log(env, user.login_id, 'sign_signer_removed', 'sign_doc', did, s.name);
  return json({ ok: true });
}
async function signerLink(env, user, did, sid, origin) {
  const doc = await signDocGet(env, did), s = doc && await signerGet(env, did, sid);
  if (!doc || !s) return bad('Not found.', 404);
  if (doc.status !== 'out') return bad('This agreement is ' + (doc.status === 'void' ? 'withdrawn' : 'already signed') + '.', 409);
  if (s.signed_at) return bad('This person has signed already.', 409);
  const token = 'sg_' + randomHex(32), t = nowIso(), exp = signLinkExpiry(Date.now());
  if (s.token_hash) await env.DB.prepare('INSERT OR IGNORE INTO sign_old_links(token_hash, signer_id, at) VALUES (?,?,?)').bind(s.token_hash, sid, t).run();
  const r = await env.DB.prepare("UPDATE sign_signers SET token_hash = ?, link_at = ?, expires_at = ?, revoked = 0, opened = 0 WHERE id = ? AND signed_at IS NULL AND (SELECT status FROM sign_docs WHERE id = ?) = 'out'")
    .bind(await sha256hex(token), t, exp, sid, did).run();
  if (!r.meta || r.meta.changes < 1) return bad('This person has signed already.', 409);
  await log(env, user.login_id, 'sign_link_created', 'sign_doc', did, s.name);
  return json({ url: origin + '/app/s/' + token, expires_at: exp });
}
async function signerRevoke(env, user, did, sid) {
  const s = await signerGet(env, did, sid);
  if (!s) return bad('Not found.', 404);
  if (s.signed_at) return bad('This person has signed already. Their signature stays.', 409);
  await env.DB.prepare('UPDATE sign_signers SET revoked = 1 WHERE id = ? AND signed_at IS NULL').bind(sid).run();
  await log(env, user.login_id, 'sign_link_revoked', 'sign_doc', did, s.name);
  return json({ ok: true });
}
async function signDocVoid(env, user, did) {
  const doc = await signDocGet(env, did);
  if (!doc) return bad('Not found.', 404);
  if (doc.status !== 'out') return bad(doc.status === 'completed' ? 'Everyone has signed. A signed agreement cannot be withdrawn here.' : 'This agreement is already withdrawn.', 409);
  const r = await env.DB.prepare("UPDATE sign_docs SET status = 'void', voided_at = ?, voided_by = ? WHERE id = ? AND status = 'out'").bind(nowIso(), ownerOf(user), did).run();
  if (!r.meta || r.meta.changes < 1) return bad('This agreement changed. Reload and try again.', 409);
  await env.DB.prepare('UPDATE sign_signers SET revoked = 1 WHERE doc_id = ? AND signed_at IS NULL').bind(did).run();
  await log(env, user.login_id, 'sign_doc_void', 'sign_doc', did, doc.title);
  return json({ ok: true });
}
async function signDocDelete(env, user, did) {
  const doc = await signDocGet(env, did);
  if (!doc) return bad('Not found.', 404);
  if (doc.status === 'completed' || await anySigned(env, did)) return bad('Someone has signed this agreement, so it is kept. You can withdraw it instead.', 409);
  const r = await env.DB.prepare("DELETE FROM sign_docs WHERE id = ? AND status != 'completed' AND NOT EXISTS (SELECT 1 FROM sign_signers WHERE doc_id = ? AND signed_at IS NOT NULL)").bind(did, did).run();
  if (!r.meta || r.meta.changes < 1) return bad('Someone has signed this agreement, so it is kept.', 409);
  await env.DB.prepare('DELETE FROM sign_old_links WHERE signer_id IN (SELECT id FROM sign_signers WHERE doc_id = ?)').bind(did).run();
  await env.DB.prepare('DELETE FROM sign_signers WHERE doc_id = ?').bind(did).run();
  await env.FILES.delete(doc.r2_key);
  await log(env, user.login_id, 'sign_doc_deleted', 'sign_doc', did, doc.title);
  return json({ ok: true });
}
async function signDocFile(env, did, which) {
  const doc = await signDocGet(env, did);
  if (!doc) return bad('Not found.', 404);
  if (which === 'final' && (doc.status !== 'completed' || !doc.final_key)) return bad('Not everyone has signed yet.', 409);
  const obj = await env.FILES.get(which === 'final' ? doc.final_key : doc.r2_key);
  if (!obj) return bad('Not found.', 404);
  const name = which === 'final' ? doc.file_name.replace(/\.pdf$/i, '') + ' (signed).pdf' : doc.file_name;
  return fileResponse(obj, pdfRow(name, which === 'final' ? doc.final_size : doc.size), true);
}
// ---- signer side (no sign-in: the token in the address is the credential) ----
async function signLoad(env, req, token) {
  if (!isSignToken(token)) return { res: await reviewFail(env, req) };
  const s = await env.DB.prepare('SELECT * FROM sign_signers WHERE token_hash = ?').bind(await sha256hex(token)).first();
  if (!s) {
    const old = await env.DB.prepare('SELECT 1 AS x FROM sign_old_links WHERE token_hash = ?').bind(await sha256hex(token)).first();
    return { res: old ? signGone('revoked') : await reviewFail(env, req) };
  }
  const doc = await signDocGet(env, s.doc_id);
  const state = signerState({ doc, signer: s, nowMs: Date.now() });
  if (state === 'invalid') return { res: noIndex(bad('This link is not valid.', 404)) };
  return { s, doc, state };
}
async function signView(env, ctx, req, token) {
  const x = await signLoad(env, req, token); if (x.res) return x.res;
  if (SIGN_GONE[x.state]) return signGone(x.state);
  const { s, doc } = x, t = nowIso();
  await env.DB.prepare('UPDATE sign_signers SET opened = opened + 1, first_opened_at = COALESCE(first_opened_at, ?), last_opened_at = ? WHERE id = ?').bind(t, t, s.id).run();
  let state = x.state, final = doc.status === 'completed';
  if (state === 'signed' && !final) { try { final = await signFinalize(env, ctx, doc.id); if (final) state = 'completed'; } catch (e) { console.error('UNS Sign finish', e && e.message); } }
  const others = (await env.DB.prepare('SELECT name, signed_at FROM sign_signers WHERE doc_id = ? AND id != ? ORDER BY n').bind(doc.id, s.id).all()).results;
  return noIndex(json({
    state, title: doc.title, file_name: doc.file_name, pages: doc.pages, sha256: doc.sha256, email_code: !!doc.email_code, code_ok: !!s.otp_ok_at,
    signer: { name: s.name, email: maskEmail(s.email) }, others: others.map((o) => ({ name: o.name, signed: !!o.signed_at })),
    expires_at: s.expires_at, signed_at: s.signed_at || null, final_ready: final
  }));
}
async function signPdf(env, req, token, which) {
  const x = await signLoad(env, req, token); if (x.res) return x.res;
  if (SIGN_GONE[x.state]) return signGone(x.state);
  if (which === 'final' && x.state !== 'completed') return noIndex(bad('Not everyone has signed yet.', 409));
  return noIndex(await signDocFile(env, x.doc.id, which));
}
async function signCode(env, req, token) {
  const x = await signLoad(env, req, token); if (x.res) return x.res;
  if (SIGN_GONE[x.state]) return signGone(x.state);
  const { s, doc } = x;
  if (!doc.email_code) return noIndex(bad('This agreement does not use email codes.', 409));
  if (x.state !== 'open') return noIndex(bad('You have signed already.', 409));
  if (s.otp_ok_at) return noIndex(bad('Your email is already checked.', 409));
  if (!env.RESEND_API_KEY && !env.SMTP_PASS) return noIndex(bad('Email codes are not set up yet. Ask us to send you a new link.', 503));
  const nowMs = Date.now(), c = codeSendCheck({ sends: s.otp_sends, window: s.otp_window }, nowMs);
  if (!c.ok) return noIndex(bad('We sent 3 codes in the last hour. Wait a little and try again.', 429));
  const n = new Uint32Array(1); let code;
  do { crypto.getRandomValues(n); } while (n[0] >= 4294000000);   // no bias toward low numbers
  code = String(n[0] % 1000000).padStart(6, '0');
  const r = await env.DB.prepare('UPDATE sign_signers SET otp_hash = ?, otp_expires_at = ?, otp_tries = 0, otp_sends = ?, otp_window = ? WHERE id = ? AND signed_at IS NULL AND otp_ok_at IS NULL')
    .bind(await sha256hex('otp:' + s.id + ':' + code), new Date(nowMs + CODE_MINUTES * 60e3).toISOString(), c.sends, c.window, s.id).run();
  if (!r.meta || r.meta.changes < 1) return noIndex(bad('You have signed already.', 409));
  try {
    await sendMail(env, { to: s.email, subject: 'Your UNS Sign code', text: 'Your code is ' + code + '.\n\nType it on the signing page for "' + doc.title + '". It works for ' + CODE_MINUTES + ' minutes.\n\nIf you did not ask for it, ignore this email. Nobody can sign for you without the private link.\n\nUnscrollable' });
  } catch (e) {
    await env.DB.prepare('UPDATE sign_signers SET otp_hash = NULL WHERE id = ?').bind(s.id).run();
    console.error('UNS Sign code mail', e && e.message);
    return noIndex(bad('We could not send the email. Try again in a minute.', 503));
  }
  return noIndex(json({ ok: true, to: maskEmail(s.email), minutes: CODE_MINUTES }));
}
async function signVerify(env, req, token) {
  const b = await readJson(req);
  const x = await signLoad(env, req, token); if (x.res) return x.res;
  if (SIGN_GONE[x.state]) return signGone(x.state);
  const { s } = x;
  if (!isCode(b.code)) return noIndex(bad('Type the 6 digit code from the email.'));
  if (s.otp_ok_at) return noIndex(bad('Your email is already checked.', 409));
  if (!s.otp_hash) return noIndex(bad('Ask for a code first.'));
  if ((s.otp_tries || 0) >= CODE_TRIES) return noIndex(bad('Too many wrong codes. Ask for a new code.', 429));
  if (!(Date.parse(s.otp_expires_at) > Date.now())) return noIndex(bad('This code has expired. Ask for a new one.'));
  const claim = await env.DB.prepare('UPDATE sign_signers SET otp_tries = otp_tries + 1 WHERE id = ? AND otp_tries < ? AND otp_hash = ?').bind(s.id, CODE_TRIES, s.otp_hash).run();
  if (!claim.meta || claim.meta.changes < 1) return noIndex(bad('Too many wrong codes. Ask for a new code.', 429));
  if (!safeEqual(await sha256hex('otp:' + s.id + ':' + b.code), s.otp_hash)) return noIndex(bad('That code is not right. Check the email and try again.'));
  const r = await env.DB.prepare('UPDATE sign_signers SET otp_ok_at = ?, otp_hash = NULL WHERE id = ? AND otp_hash = ?').bind(nowIso(), s.id, s.otp_hash).run();
  if (!r.meta || r.meta.changes < 1) return noIndex(bad('Ask for a code first.'));
  return noIndex(json({ ok: true }));
}
async function signSign(env, ctx, req, token) {
  const b = await readJson(req);
  const x = await signLoad(env, req, token); if (x.res) return x.res;
  if (SIGN_GONE[x.state]) return signGone(x.state);
  if (x.state !== 'open') return noIndex(bad('You have signed already.', 409));
  const { s, doc } = x;
  if (b.agree !== true) return noIndex(bad('Tick "I agree to sign this electronically" first.'));
  const typed = cleanSignerName(b.name);
  if (!typed) return noIndex(bad('Type your full name.'));
  const sig = readSignature(b.signature);
  if (sig.err) return noIndex(bad(sig.err));
  if (b.sha256 !== doc.sha256) return noIndex(bad('The document did not load fully. Reload the page and read it again before signing.', 409));
  if (doc.email_code && !s.otp_ok_at) return noIndex(bad('Check the code we email you first.', 409));
  const t = nowIso(), key = 'sign/' + doc.id + '/sig-' + s.id + '-' + randomHex(4) + '.jpg';
  await env.FILES.put(key, sig.bytes, { httpMetadata: { contentType: 'image/jpeg' } });
  const ip = str(req.headers.get('cf-connecting-ip') || 'local', 60), ua = str(req.headers.get('user-agent') || '', 400);
  const r = await env.DB.prepare(`UPDATE sign_signers SET signed_at = ?, signed_name = ?, consent_at = ?, doc_sha256 = ?, ip = ?, user_agent = ?, sig_key = ?, sig_sha256 = ?
    WHERE id = ? AND signed_at IS NULL AND revoked = 0 AND expires_at > ? AND (? = 0 OR otp_ok_at IS NOT NULL) AND (SELECT status FROM sign_docs WHERE id = ?) = 'out'`)
    .bind(t, typed, t, doc.sha256, ip, ua, key, await bytesSha(sig.bytes), s.id, t, doc.email_code ? 1 : 0, doc.id).run();
  if (!r.meta || r.meta.changes < 1) { await env.FILES.delete(key); return noIndex(bad('You have signed already.', 409)); }
  await log(env, 'sign-link', 'sign_signed', 'sign_doc', doc.id, s.name);
  await signNote(env, ctx, s.name + ' signed "' + doc.title + '".');
  let completed = false;
  try { completed = await signFinalize(env, ctx, doc.id); } catch (e) { console.error('UNS Sign finish', e && e.message); }
  return noIndex(json({ ok: true, completed }));
}

// ---------- intake (founder side) ----------
const IN_AUD = ['founder', 'contractor', 'client'], IN_TYPES = ['short', 'long', 'pick', 'multi', 'slider'];
const cleanStr = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
function intakeFields(raw) {
  if (!Array.isArray(raw)) return null;
  const out = [], seen = new Set();
  for (const f of raw.slice(0, 60)) {
    const label = cleanStr(f && f.label, 300); if (!label) continue;
    const type = IN_TYPES.includes(f.type) ? f.type : 'short';
    let fid = /^[a-z][a-z0-9_]{0,23}$/.test(String(f.id || '')) ? String(f.id) : 'q' + (out.length + 1);
    if (seen.has(fid)) fid = 'q' + (out.length + 1); seen.add(fid);
    const o = { id: fid, type, label };
    if (f.section) o.section = cleanStr(f.section, 60);
    if (f.ph) o.ph = cleanStr(f.ph, 120);
    if (f.style) o.style = cleanStr(f.style, 60);
    if (f.own) o.own = cleanStr(f.own, 80);
    if (type === 'pick' || type === 'multi') {
      o.options = (Array.isArray(f.options) ? f.options : []).map(x => cleanStr(x, 100)).filter(Boolean).slice(0, 20);
      if (o.options.length < 2) return null;
      if (type === 'multi' && f.exact) o.exact = Math.min(+f.exact | 0, o.options.length);
      if (type === 'pick' && Array.isArray(f.weights) && f.weights.length === o.options.length) o.weights = f.weights.map(w => (w && typeof w === 'object' ? w : {}));
    }
    if (type === 'slider') {
      o.min = +f.min || 0; o.max = +f.max || 100; if (o.max <= o.min) return null;
      o.def = Math.min(o.max, Math.max(o.min, f.def == null ? Math.round((o.min + o.max) / 2) : +f.def));
      o.unit = cleanStr(f.unit, 12); o.lo = cleanStr(f.lo, 40); o.hi = cleanStr(f.hi, 40);
      if (f.w && typeof f.w === 'object') o.w = f.w;
    }
    out.push(o);
  }
  return out.length ? out : null;
}
function intakeConfig(c) { if (!c || typeof c !== 'object') return null; const t = JSON.stringify(c); return t.length > 20000 ? null : t; }
async function intakeAll(env) {
  const [f, r] = await Promise.all([
    env.DB.prepare('SELECT * FROM intake_forms ORDER BY created_at DESC').all(),
    env.DB.prepare('SELECT * FROM intake_responses ORDER BY created_at DESC LIMIT 1000').all()
  ]);
  return json({
    forms: f.results.map(x => ({ ...x, fields: JSON.parse(x.fields), config: x.config ? JSON.parse(x.config) : {} })),
    responses: r.results.map(x => ({ ...x, answers: JSON.parse(x.answers) }))
  });
}
async function intakeFormCreate(env, user, req) {
  const b = await readJson(req);
  const title = str(b.title, 120); if (!title || !title.trim()) return bad('Give the form a title.');
  const fields = intakeFields(b.fields); if (!fields) return bad('Add at least one question. A pick or multi question needs two or more choices.');
  const aud = IN_AUD.includes(b.audience) ? b.audience : 'founder';
  const fid = id('if_'), t = nowIso();
  await env.DB.prepare('INSERT INTO intake_forms(id,title,about,audience,status,fields,config,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .bind(fid, title.trim(), str(b.about, 500), aud, 'open', JSON.stringify(fields), intakeConfig(b.config), user.name, t, t).run();
  await log(env, user.login_id, 'intake_form_created', 'intake_form', fid, title);
  return json({ id: fid });
}
async function intakeFormUpdate(env, user, fid, req) {
  const b = await readJson(req);
  const cur = await env.DB.prepare('SELECT * FROM intake_forms WHERE id = ?').bind(fid).first();
  if (!cur) return bad('Form not found.', 404);
  const set = [], vals = [];
  if ('status' in b) { if (!['open', 'closed'].includes(b.status)) return bad('Bad status.'); set.push('status = ?'); vals.push(b.status); }
  if ('title' in b) { const t = str(b.title, 120); if (!t || !t.trim()) return bad('Give the form a title.'); set.push('title = ?'); vals.push(t.trim()); }
  if ('about' in b) { set.push('about = ?'); vals.push(str(b.about, 500)); }
  if ('audience' in b) { if (!IN_AUD.includes(b.audience)) return bad('Bad audience.'); set.push('audience = ?'); vals.push(b.audience); }
  if ('config' in b) { const c = intakeConfig(b.config); if (!c) return bad('Bad form settings.'); set.push('config = ?'); vals.push(c); }
  if ('fields' in b) {
    const n = await env.DB.prepare('SELECT COUNT(*) c FROM intake_responses WHERE form_id = ?').bind(fid).first();
    if (n.c > 0) return bad('Questions are locked once there are responses. Make a new form instead.');
    const fields = intakeFields(b.fields); if (!fields) return bad('Add at least one question. A pick or multi question needs two or more choices.');
    set.push('fields = ?'); vals.push(JSON.stringify(fields));
  }
  if (!set.length) return bad('Nothing to change.');
  set.push('updated_at = ?'); vals.push(nowIso());
  await env.DB.prepare(`UPDATE intake_forms SET ${set.join(', ')} WHERE id = ?`).bind(...vals, fid).run();
  return json({ ok: true });
}
async function intakeFormDelete(env, user, fid) {
  await env.DB.prepare('DELETE FROM intake_responses WHERE form_id = ?').bind(fid).run();
  await env.DB.prepare('DELETE FROM intake_forms WHERE id = ?').bind(fid).run();
  await log(env, user.login_id, 'intake_form_deleted', 'intake_form', fid, null);
  return json({ ok: true });
}
async function intakeRespCreate(env, user, fid, req) {
  const b = await readJson(req);
  const f = await env.DB.prepare('SELECT * FROM intake_forms WHERE id = ?').bind(fid).first();
  if (!f) return bad('Form not found.', 404);
  if (f.status !== 'open') return bad('This form is closed.');
  const own = f.audience === 'founder';
  let who = own ? ownerOf(user) : str(b.who, 120);
  if (!who || !who.trim()) return bad('Say who this response is from.');
  who = who.trim();
  const fields = JSON.parse(f.fields), a = b.answers && typeof b.answers === 'object' ? b.answers : {}, ans = {};
  for (const q of fields) {
    const v = a[q.id];
    if (q.type === 'multi') {
      const arr = Array.isArray(v) ? v.map(x => String(x)) : [];
      if (arr.some(x => !q.options.includes(x))) return bad('Pick only listed choices for: ' + q.label);
      if (q.exact && arr.length && arr.length !== q.exact) return bad('Pick exactly ' + q.exact + ' for: ' + q.label);
      if (arr.length) ans[q.id] = arr;
    } else if (q.type === 'slider') {
      if (v === undefined || v === null || v === '') continue;
      const n = Number(v); if (!Number.isFinite(n) || n < q.min || n > q.max) return bad('Out of range for: ' + q.label);
      ans[q.id] = n;
    } else {
      const t = String(v == null ? '' : v).trim().slice(0, q.type === 'long' ? 4000 : 500);
      if (q.type === 'pick' && t && !q.options.includes(t)) return bad('Pick one of the listed choices for: ' + q.label);
      if (t) ans[q.id] = t;
    }
  }
  if (!Object.keys(ans).length) return bad('Answer at least one question.');
  const t = nowIso();
  const old = own ? await env.DB.prepare('SELECT id FROM intake_responses WHERE form_id = ? AND who = ?').bind(fid, who).first() : null;
  if (old) {
    await env.DB.prepare('UPDATE intake_responses SET answers = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(ans), t, old.id).run();
    await log(env, user.login_id, 'intake_response_updated', 'intake_form', fid, who);
    return json({ id: old.id, updated: true });
  }
  const rid = id('ir_');
  await env.DB.prepare('INSERT INTO intake_responses(id,form_id,who,answers,source,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)')
    .bind(rid, fid, who, JSON.stringify(ans), 'founder', user.name, t, t).run();
  await log(env, user.login_id, 'intake_response_added', 'intake_form', fid, who);
  return json({ id: rid });
}
async function intakeRespDelete(env, user, rid) {
  await env.DB.prepare('DELETE FROM intake_responses WHERE id = ?').bind(rid).run();
  await log(env, user.login_id, 'intake_response_deleted', 'intake_response', rid, null);
  return json({ ok: true });
}

async function buildInfo(env, user) {
  if (!user.is_dev) return bad('Not allowed.', 403);
  const n = await env.DB.prepare('SELECT id, text, tag, pin, created_at, updated_at FROM dev_notes ORDER BY pin DESC, updated_at DESC LIMIT 500').all();
  // 1.9.3.1: launch list counts only (the emails stay in the database). Today and the last 7 days are Pakistan days.
  const now = Date.now();
  let launch = null;   // if the count cannot be read, the rest of the Command center still loads
  try {
    const l = await env.DB.prepare('SELECT COUNT(*) AS total, SUM(created_at >= ?) AS today, SUM(created_at >= ?) AS week, MAX(created_at) AS latest FROM launch_signups').bind(pktDayStart(now), pktDayStart(now, 6)).first();
    launch = launchSummary(l, now);
  } catch (e) { console.error('launch list count failed', String(e && e.message || e)); }
  return json({ status: STATUS, notes: n.results, hq: HQ, launch });
}
async function noteCreate(env, user, req) {
  if (!user.is_dev) return bad('Not allowed.', 403);
  const b = await readJson(req);
  const text = String(b.text || '').trim().slice(0, 4000);
  if (!text) return bad('Write something first.');
  const tag = NOTE_TAGS.includes(b.tag) ? b.tag : 'Idea';
  const nid = id('n'), t = nowIso();
  await env.DB.prepare('INSERT INTO dev_notes(id,text,tag,pin,author,created_at,updated_at) VALUES (?,?,?,?,?,?,?)').bind(nid, text, tag, b.pin ? 1 : 0, user.login_id, t, t).run();
  return json({ id: nid });
}
async function noteUpdate(env, user, nid, req) {
  if (!user.is_dev) return bad('Not allowed.', 403);
  const b = await readJson(req);
  const cur = await env.DB.prepare('SELECT * FROM dev_notes WHERE id = ?').bind(nid).first();
  if (!cur) return bad('Not found.', 404);
  const text = b.text === undefined ? cur.text : String(b.text).trim().slice(0, 4000);
  if (!text) return bad('Note cannot be empty.');
  const tag = b.tag === undefined ? cur.tag : (NOTE_TAGS.includes(b.tag) ? b.tag : cur.tag);
  const pin = b.pin === undefined ? cur.pin : (b.pin ? 1 : 0);
  await env.DB.prepare('UPDATE dev_notes SET text=?, tag=?, pin=?, updated_at=? WHERE id=?').bind(text, tag, pin, nowIso(), nid).run();
  return json({ ok: true });
}
async function noteDelete(env, user, nid) {
  if (!user.is_dev) return bad('Not allowed.', 403);
  await env.DB.prepare('DELETE FROM dev_notes WHERE id = ?').bind(nid).run();
  return json({ ok: true });
}

async function setFlag(env, user, key, req) {
  if (!user.is_dev) return bad('Not allowed.', 403);
  const b = await readJson(req);
  if (key === 'developer') return bad('Developer stays on.');
  await env.DB.prepare('UPDATE flags SET on_back = ? WHERE key = ?').bind(b.on ? 1 : 0, key).run();
  await log(env, user.login_id, 'flag', 'flag', key, b.on ? 'on' : 'off');
  return json({ ok: true });
}

// People and access (Tabish only). New people get a random password nobody knows plus a one-time link to choose their own.
async function adminUsers(env, user) {
  if (!user.is_dev) return bad('Not allowed.', 403);
  const r = await env.DB.prepare(
    `SELECT u.id, u.login_id, u.name, u.email, u.role, u.is_dev, u.active, u.last_seen, u.created_at, c.totp_enabled, c.must_reset
     FROM users u JOIN credentials c ON c.user_id = u.id ORDER BY u.created_at`).all();
  return json({ users: r.results });
}
async function adminCreateUser(env, user, req) {
  if (!user.is_dev) return bad('Not allowed.', 403);
  const b = await readJson(req);
  const loginId = String(b.login_id || '').trim().toLowerCase();
  const name = str(b.name, 60)?.trim();
  const role = ['founder', 'contractor', 'client'].includes(b.role) ? b.role : null;
  if (!/^[a-z0-9._-]{3,30}$/.test(loginId)) return bad('Sign-in ID: 3 to 30 letters, numbers, dot, dash or underscore.');
  if (!name) return bad('Name needed.');
  if (!role) return bad('Pick a role.');
  const uid = id('u_'), salt = newSalt();
  try {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO users(id,login_id,name,role,is_dev) VALUES (?,?,?,?,0)').bind(uid, loginId, name, role),
      env.DB.prepare('INSERT INTO credentials(user_id,password_hash,salt,iterations,must_reset) VALUES (?,?,?,?,1)')
        .bind(uid, await hashPassword(randomHex(32), salt), salt, ITERATIONS)
    ]);
  } catch (e) {
    if (String(e).includes('UNIQUE')) return bad('That sign-in ID is taken.', 409);
    throw e;
  }
  const tok = randomHex(24);
  await env.DB.prepare('INSERT INTO reset_tokens(token_hash,user_id,expires_at) VALUES (?,?,?)')
    .bind(await sha256hex(tok), uid, new Date(Date.now() + 3600e3).toISOString()).run();
  await log(env, user.login_id, 'user_created', 'user', uid, `${loginId} (${role})`);
  return json({ id: uid, path: `/app/reset.html#${tok}`, expires_minutes: 60 });
}
async function adminSetActive(env, user, uid, req) {
  if (!user.is_dev) return bad('Not allowed.', 403);
  const b = await readJson(req);
  if (uid === user.id) return bad('You cannot switch off your own account.');
  const t = await env.DB.prepare('SELECT login_id FROM users WHERE id = ?').bind(uid).first();
  if (!t) return bad('No such user.', 404);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET active = ? WHERE id = ?').bind(b.active ? 1 : 0, uid),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid)
  ]);
  await log(env, user.login_id, b.active ? 'user_activated' : 'user_deactivated', 'user', uid, t.login_id);
  return json({ ok: true });
}
async function revokeSessions(env, user, req) {
  if (!user.is_dev) return bad('Not allowed.', 403);
  const b = await readJson(req);
  const t = await env.DB.prepare('SELECT id FROM users WHERE login_id = ?').bind(String(b.login_id || '').toLowerCase()).first();
  if (!t) return bad('No such user.', 404);
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(t.id).run();
  await log(env, user.login_id, 'sessions_revoked', 'user', t.id);
  return json({ ok: true });
}

// ---------- Engage reminder (Connection sent, days 1 to 5) ----------
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
async function leadEngage(env, user, lid, req) {
  const b = await readJson(req);
  const cur = await env.DB.prepare('SELECT * FROM leads WHERE id = ?').bind(lid).first();
  if (!cur) return bad('Not found.', 404);
  if (cur.stage !== 'sent' || !cur.sent_at) return bad('This lead is not at Connection sent.');
  const n = Number(b.n), day = daysBetween(cur.sent_at, todayStr());
  if (!Number.isInteger(n) || n < 1 || n > 5 || n > day) return bad('That touch is not due.');
  let done = []; try { done = JSON.parse(cur.engage_done || '[]'); } catch { done = []; }
  if (!done.includes(n)) done.push(n);
  const skip = !!b.skip;
  await env.DB.prepare('UPDATE leads SET engage_done = ?, last_action_at = ?, updated_at = ? WHERE id = ?')
    .bind(JSON.stringify(done), skip ? cur.last_action_at : nowIso(), nowIso(), lid).run();
  await env.DB.prepare('INSERT INTO lead_events(lead_id,kind,detail,by) VALUES (?,?,?,?)')
    .bind(lid, 'engage', `Engage touch ${n} of 5 ${skip ? 'skipped' : 'done'}`, user.name).run();
  await log(env, user.login_id, skip ? 'engage_skipped' : 'engage_done', 'lead', lid, `touch ${n}`);
  return json({ ok: true });
}

// ---------- Watchlist: people we comment on every day ----------
function nameFromUrl(u) {
  const m = /\/in\/([^/?#]+)/i.exec(u); if (!m) return 'Unnamed';
  let s; try { s = decodeURIComponent(m[1]); } catch { s = m[1]; }
  s = s.replace(/-[0-9a-f]{6,}$/i, '').replace(/[-_]+/g, ' ').trim();
  return s ? s.replace(/\b\w/g, c => c.toUpperCase()).slice(0, 120) : 'Unnamed';
}
function cleanUrl(u) {
  const s = String(u || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '');
  return /^https:\/\/([a-z]+\.)?linkedin\.com\/in\/[^/\s]+$/i.test(s) ? s : null;
}
async function watchAdd(env, user, req) {
  const b = await readJson(req);
  const items = Array.isArray(b.items) ? b.items.slice(0, 500) : [];
  if (!items.length) return bad('Paste at least one profile link.');
  const kind = W_KIND.includes(b.kind) ? b.kind : 'outlier';
  const split = b.owner === 'split';
  const fixed = OWNERS.includes(b.owner) ? b.owner : ownerOf(user);
  const have = new Set((await env.DB.prepare('SELECT profile_url FROM watchlist').all()).results.map(r => r.profile_url.toLowerCase()));
  const stmts = []; let skipped = 0, badLinks = 0, i = 0;
  for (const it of items) {
    const url = cleanUrl(it && it.profile_url);
    if (!url) { badLinks++; continue; }
    if (have.has(url.toLowerCase())) { skipped++; continue; }
    have.add(url.toLowerCase());
    const owner = split ? OWNERS[i++ % OWNERS.length] : fixed;
    stmts.push(env.DB.prepare('INSERT INTO watchlist(id,name,profile_url,kind,owner) VALUES (?,?,?,?,?)')
      .bind(id('w_'), (str(it.name, 120) || '').trim() || nameFromUrl(url), url, kind, owner));
  }
  for (let k = 0; k < stmts.length; k += 50) await env.DB.batch(stmts.slice(k, k + 50));
  await log(env, user.login_id, 'watch_added', 'watchlist', null, `${stmts.length} added, ${skipped} duplicates, ${badLinks} bad links`);
  return json({ added: stmts.length, skipped, bad: badLinks });
}
async function watchUpdate(env, user, wid, req) {
  const b = await readJson(req);
  const cur = await env.DB.prepare('SELECT * FROM watchlist WHERE id = ?').bind(wid).first();
  if (!cur) return bad('Not found.', 404);
  const set = [], vals = [], add = (k, v) => { set.push(k + ' = ?'); vals.push(v); };
  if ('owner' in b) { if (!OWNERS.includes(b.owner)) return bad('Bad owner.'); add('owner', b.owner); }
  if ('kind' in b) { if (!W_KIND.includes(b.kind)) return bad('Bad type.'); add('kind', b.kind); }
  if ('active' in b) add('active', b.active ? 1 : 0);
  if ('notes' in b) add('notes', str(b.notes, 500));
  if ('name' in b) { const n = str(b.name, 120); if (!n || !n.trim()) return bad('Name needed.'); add('name', n.trim()); }
  if (!set.length) return bad('Nothing to change.');
  await env.DB.prepare(`UPDATE watchlist SET ${set.join(', ')} WHERE id = ?`).bind(...vals, wid).run();
  await log(env, user.login_id, 'watch_updated', 'watchlist', wid, Object.keys(b).join(','));
  return json({ ok: true });
}
async function watchComment(env, user, wid, req) {
  const b = await readJson(req);
  const cur = await env.DB.prepare('SELECT id FROM watchlist WHERE id = ?').bind(wid).first();
  if (!cur) return bad('Not found.', 404);
  const by = OWNERS.includes(b.by) ? b.by : ownerOf(user);
  const t = todayStr();
  const dup = await env.DB.prepare('SELECT id FROM watch_comments WHERE watch_id = ? AND day = ?').bind(wid, t).first();
  if (dup) return json({ ok: true, already: true });
  await env.DB.batch([
    env.DB.prepare('INSERT INTO watch_comments(watch_id,day,by,logged_by) VALUES (?,?,?,?)').bind(wid, t, by, user.name),
    env.DB.prepare('UPDATE watchlist SET last_commented_at = ?, comment_count = comment_count + 1 WHERE id = ?').bind(t, wid)
  ]);
  await log(env, user.login_id, 'watch_comment', 'watchlist', wid, by === ownerOf(user) ? null : `for ${by}`);
  return json({ ok: true });
}
async function watchUncomment(env, user, wid) {
  const t = todayStr();
  const row = await env.DB.prepare('SELECT id FROM watch_comments WHERE watch_id = ? AND day = ? ORDER BY id DESC').bind(wid, t).first();
  if (!row) return json({ ok: true });
  const prev = await env.DB.prepare('SELECT MAX(day) d FROM watch_comments WHERE watch_id = ? AND id <> ?').bind(wid, row.id).first();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM watch_comments WHERE id = ?').bind(row.id),
    env.DB.prepare('UPDATE watchlist SET last_commented_at = ?, comment_count = MAX(comment_count - 1, 0) WHERE id = ?').bind(prev && prev.d || null, wid)
  ]);
  await log(env, user.login_id, 'watch_uncomment', 'watchlist', wid);
  return json({ ok: true });
}
async function watchPromote(env, user, wid, req) {
  const b = await readJson(req);
  const w = await env.DB.prepare('SELECT * FROM watchlist WHERE id = ?').bind(wid).first();
  if (!w) return bad('Not found.', 404);
  if (w.lead_id) return bad('Already a lead.', 409);
  const owner = OWNERS.includes(b.owner) ? b.owner : w.owner;
  const lid = id('l_'), t = todayStr();
  try {
    await env.DB.prepare('INSERT INTO leads(id,name,profile_url,owner,stage,tag,funnel_start,source,next_action,next_due) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .bind(lid, w.name, w.profile_url, owner, 'comment', 'warm', t, 'Watchlist', 'Keep commenting, then send the DM about one specific point', t).run();
  } catch (e) { if (String(e).includes('UNIQUE')) return bad('This profile is already a lead.', 409); throw e; }
  await env.DB.batch([
    env.DB.prepare('UPDATE watchlist SET lead_id = ? WHERE id = ?').bind(lid, wid),
    env.DB.prepare('INSERT INTO lead_events(lead_id,kind,detail,by) VALUES (?,?,?,?)').bind(lid, 'created', 'Moved from the Watchlist', user.name),
    env.DB.prepare("INSERT OR REPLACE INTO avatars(kind,id,mime,data,updated_at) SELECT 'lead', ?, mime, data, updated_at FROM avatars WHERE kind='watch' AND id=?").bind(lid, wid),
    env.DB.prepare('UPDATE leads SET avatar_v = (SELECT avatar_v FROM watchlist WHERE id = ?) WHERE id = ?').bind(wid, lid)
  ]);
  await log(env, user.login_id, 'watch_promoted', 'lead', lid, w.name);
  return json({ id: lid });
}
async function setSetting(env, user, key, req) {
  if (key !== 'watch_target') return bad('Unknown setting.', 404);
  const b = await readJson(req); const n = Number(b.value);
  if (!Number.isInteger(n) || n < 5 || n > 60) return bad('Pick a number from 5 to 60.');
  await env.DB.prepare('UPDATE app_settings SET value = ? WHERE key = ?').bind(String(n), key).run();
  await log(env, user.login_id, 'setting', 'setting', key, String(n));
  return json({ ok: true });
}

// ---------- Claude access (Tabish only). Short-lived, read-only unless he allows writes. ----------
async function claudeIssue(env, user, req) {
  if (!user.is_dev || user.claude) return bad('Not allowed.', 403);
  const b = await readJson(req);
  const mins = Math.min(Math.max(parseInt(b.minutes, 10) || 60, 5), CLAUDE_MAX_MIN);
  const tok = 'cl_' + randomHex(32);
  const exp = new Date(Date.now() + mins * 60000).toISOString();
  await env.DB.prepare('INSERT INTO claude_tokens(token_hash,created_by,expires_at,can_write) VALUES (?,?,?,?)')
    .bind(await sha256hex(tok), user.login_id, exp, b.write ? 1 : 0).run();
  await log(env, user.login_id, 'claude_token_issued', 'claude', null, `${mins} min, ${b.write ? 'read and write' : 'read only'}`);
  return json({ token: tok, expires_at: exp, write: !!b.write });
}
async function claudeRevoke(env, user) {
  if (!user.is_dev || user.claude) return bad('Not allowed.', 403);
  await env.DB.prepare('UPDATE claude_tokens SET revoked = 1 WHERE revoked = 0').run();
  await log(env, user.login_id, 'claude_tokens_revoked', 'claude');
  return json({ ok: true });
}
async function claudeUser(env, tok) {
  if (!/^cl_[0-9a-f]{64}$/.test(tok)) return null;
  const h = await sha256hex(tok);
  const row = await env.DB.prepare('SELECT can_write FROM claude_tokens WHERE token_hash = ? AND revoked = 0 AND expires_at > ?').bind(h, nowIso()).first();
  if (!row) return null;
  await env.DB.prepare('UPDATE claude_tokens SET last_used_at = ? WHERE token_hash = ?').bind(nowIso(), h).run();
  return { id: 'claude', login_id: 'claude', name: 'Claude', role: 'founder', is_dev: 0, claude: true, can_write: !!row.can_write, totp_enabled: 1 };
}

// ---------- profile photos ----------
const AV_TABLE = { lead: 'leads', watch: 'watchlist', user: 'users', client: 'clients' };   // 'user' = the signed-in person's own photo, 'client' (1.9.32) = set by founders
const AV_MAX = 160000;   // base64 characters kept per photo (about 120 KB)
async function avatarSave(env, kind, rid, mime, b64) {
  const v = String(Date.now());
  await env.DB.batch([
    env.DB.prepare('INSERT OR REPLACE INTO avatars(kind,id,mime,data,updated_at) VALUES (?,?,?,?,?)').bind(kind, rid, mime, b64, nowIso()),
    env.DB.prepare(`UPDATE ${AV_TABLE[kind]} SET avatar_v = ? WHERE id = ?`).bind(v, rid)
  ]);
  return v;
}
async function avatarPut(env, user, kind, rid, req) {
  if (!AV_TABLE[kind]) return bad('Not found.', 404);
  if (kind === 'user' && rid !== user.id) return bad('You can only change your own photo.', 403);
  const row = await env.DB.prepare(`SELECT id FROM ${AV_TABLE[kind]} WHERE id = ?`).bind(rid).first();
  if (!row) return bad('Not found.', 404);
  const b = await readJson(req);
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.data || ''));
  if (!m || m[2].length > 60000) return bad('That image is not valid or is too big.');
  const v = await avatarSave(env, kind, rid, 'image/' + m[1], m[2]);
  await log(env, user.login_id, 'avatar_set', kind, rid);
  return json({ ok: true, v });
}
async function avatarGet(env, kind, rid) {
  if (!AV_TABLE[kind]) return bad('Not found.', 404);
  const r = await env.DB.prepare('SELECT mime, data FROM avatars WHERE kind = ? AND id = ?').bind(kind, rid).first();
  if (!r) return bad('Not found.', 404);
  const bin = atob(r.data), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const res = withSec(new Response(bytes, { headers: { 'content-type': r.mime } }));
  res.headers.set('cache-control', 'private, max-age=31536000, immutable');
  return res;
}
async function avatarDelete(env, user, kind, rid) {
  if (!AV_TABLE[kind]) return bad('Not found.', 404);
  if (kind === 'user' && rid !== user.id) return bad('You can only change your own photo.', 403);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM avatars WHERE kind = ? AND id = ?').bind(kind, rid),
    env.DB.prepare(`UPDATE ${AV_TABLE[kind]} SET avatar_v = NULL WHERE id = ?`).bind(rid)
  ]);
  return json({ ok: true });
}
// Best effort: read the public page's og:image. LinkedIn often hides it from servers, so a miss is normal.
async function fetchPhoto(url) {
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'UnscrollableApp/1.2 (+profile photo preview)', accept: 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const html = (await r.text()).slice(0, 300000);
    const m = /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(html) || /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i.exec(html);
    if (!m) return null;
    return await fetchImg(m[1].replace(/&amp;/g, '&'));
  } catch { return null; }
}
// Download one LinkedIn CDN photo (https, licdn.com only) and return it ready to store, or null.
async function fetchImg(src) {
  try {
    let u; try { u = new URL(src); } catch { return null; }
    if (u.protocol !== 'https:' || !/(^|\.)licdn\.com$/i.test(u.hostname)) return null;
    const ir = await fetch(u.href, { signal: AbortSignal.timeout(6000) });
    const ct = (ir.headers.get('content-type') || '').split(';')[0];
    if (!ir.ok || !/^image\/(jpeg|png|webp)$/.test(ct)) return null;
    const buf = new Uint8Array(await ir.arrayBuffer());
    if (!buf.length || buf.length > 120000) return null;
    let s = ''; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
    const b64 = btoa(s);
    return b64.length <= AV_MAX ? { mime: ct, b64 } : null;
  } catch { return null; }
}
// 1.9.49: fetch the latest LinkedIn photo of everyone whose LinkedIn is connected (founders and clients). The stored token reads the member's own profile, nothing else.
// A photo that is the same as the one we hold changes nothing. A photo set by hand is replaced: LinkedIn is the one we show.
async function liPhotosRefresh(env, actor) {
  const rows = (await env.DB.prepare("SELECT l.owner_kind, l.owner_id, l.token_enc, l.expires_at, COALESCE(u.name, c.name) AS who FROM linkedin_connections l LEFT JOIN users u ON l.owner_kind = 'user' AND u.id = l.owner_id LEFT JOIN clients c ON l.owner_kind = 'client' AND c.id = l.owner_id WHERE l.owner_kind IN ('user','client') ORDER BY l.connected_at LIMIT 200").all()).results;
  const { go, skipped } = photoTargets(rows, Date.now());
  const out = { checked: 0, updated: 0, same: 0, skipped };
  const ep = endpoints(env);
  for (const r of go) {
    try {
      const token = await decryptSecret(r.token_enc, env.TOTP_KEY);
      const ur = await fetch(ep.userinfo, { headers: { authorization: 'Bearer ' + token, accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
      if (ur.status === 401 || ur.status === 403) { out.skipped.push({ who: r.who, why: 'expired' }); continue; }
      const info = ur.ok ? readUserinfo(await ur.json().catch(() => null)) : null;
      if (!info) { out.skipped.push({ who: r.who, why: 'error' }); continue; }
      if (!info.picture) { out.skipped.push({ who: r.who, why: 'no photo' }); continue; }
      const got = await fetchImg(info.picture);
      if (!got) { out.skipped.push({ who: r.who, why: 'no photo' }); continue; }
      out.checked++;
      const cur = await env.DB.prepare('SELECT data FROM avatars WHERE kind = ? AND id = ?').bind(r.owner_kind, r.owner_id).first();
      if (cur && cur.data === got.b64) { out.same++; continue; }
      await avatarSave(env, r.owner_kind, r.owner_id, got.mime, got.b64);
      await log(env, actor, 'avatar_from_linkedin', r.owner_kind, r.owner_id);
      out.updated++;
    } catch { out.skipped.push({ who: r.who, why: 'error' }); }
  }
  return out;
}
function liSlug(u) {
  try { const x = new URL(String(u)); if (!/(^|\.)linkedin\.com$/i.test(x.hostname)) return null; const m = /^\/in\/([^/]+)/i.exec(x.pathname); return m ? decodeURIComponent(m[1]).toLowerCase() : null; } catch { return null; }
}
// The "Save to UNS" button on LinkedIn sends the profile link and the photo link. Save the photo on every lead or Watchlist person with that profile.
async function avatarCapture(env, user, req) {
  const b = await readJson(req);
  const slug = liSlug(b.profile_url);
  if (!slug) return json({ ok: false, reason: 'profile' });
  const hits = [];
  for (const kind of ['lead', 'watch']) {
    const rows = (await env.DB.prepare(`SELECT id, name, profile_url FROM ${AV_TABLE[kind]} WHERE profile_url LIKE '%linkedin.com/in/%'`).all()).results;
    for (const r of rows) if (liSlug(r.profile_url) === slug) hits.push({ kind, id: r.id, name: r.name, url: r.profile_url });
  }
  const real0 = String(b.name || '').replace(/^\(\d+\+?\)\s*/, '').split(/\s+[|\u2013\u2014-]\s+/)[0].split(',')[0].replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  let byName = false;
  if (!hits.length && real0.length >= 3) {
    // The saved link does not match this page. If exactly one lead or Watchlist person has this name, use them and fix their link.
    const cand = [];
    for (const kind of ['lead', 'watch']) {
      const rows = (await env.DB.prepare(`SELECT id, name, profile_url FROM ${AV_TABLE[kind]} WHERE lower(name) = lower(?)`).bind(real0).all()).results;
      for (const r of rows) cand.push({ kind, id: r.id, name: r.name, url: r.profile_url });
    }
    if (cand.length === 1) {
      const c = cand[0];
      try { await env.DB.prepare(`UPDATE ${AV_TABLE[c.kind]} SET profile_url = ? WHERE id = ?`).bind('https://www.linkedin.com/in/' + slug, c.id).run(); await log(env, user.login_id, 'link_fixed', c.kind, c.id, String(c.url || '') + ' to ' + slug); c.url = 'https://www.linkedin.com/in/' + slug; } catch (e) { /* link already used elsewhere, keep the old one */ }
      hits.push(c); byName = true;
    }
  }
  if (!hits.length) return json({ ok: false, reason: 'nomatch' });
  // The Add people box names someone from their link (nate-chenette-123 becomes Natechenette123). Fix that name from the real one on the page, but never overwrite a name a person typed.
  const real = String(b.name || '').replace(/^\(\d+\+?\)\s*/, '').split(/\s+[|\u2013\u2014-]\s+/)[0].split(',')[0].replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const renamed = [], valid = /^[\p{L}\p{M}'.\u2019 -]{2,80}$/u.test(real);
  if (valid) {
    for (const h of hits) {
      if (h.name === nameFromUrl(h.url) && h.name !== real) {
        await env.DB.prepare(`UPDATE ${AV_TABLE[h.kind]} SET name = ? WHERE id = ?`).bind(real, h.id).run();
        await log(env, user.login_id, 'name_fixed', h.kind, h.id, h.name + ' to ' + real);
        renamed.push(real); h.name = real;
      }
    }
  }
  const got = await fetchImg(String(b.img_url || ''));
  if (!got) return json({ ok: false, reason: 'image', names: hits.map(h => h.name), renamed, read: valid ? real : '', by_name: byName });
  for (const h of hits) { await avatarSave(env, h.kind, h.id, got.mime, got.b64); await log(env, user.login_id, 'avatar_captured', h.kind, h.id); }
  return json({ ok: true, names: hits.map(h => h.name), renamed, read: valid ? real : '', by_name: byName });
}
async function avatarFetch(env, user, kind, rid) {
  if (!AV_TABLE[kind]) return bad('Not found.', 404);
  const row = await env.DB.prepare(`SELECT profile_url FROM ${AV_TABLE[kind]} WHERE id = ?`).bind(rid).first();
  if (!row) return bad('Not found.', 404);
  const got = row.profile_url ? await fetchPhoto(row.profile_url) : null;
  if (!got) {
    await env.DB.prepare(`UPDATE ${AV_TABLE[kind]} SET avatar_try = ? WHERE id = ?`).bind(todayStr(), rid).run();
    return json({ ok: false });
  }
  await avatarSave(env, kind, rid, got.mime, got.b64);
  return json({ ok: true });
}


// ---------- LinkedIn: connect, status, disconnect, and Sign in with LinkedIn (1.9.3) ----------
// Plan: PLAN_FULL_FUNCTIONAL.md, Phase 5b. The decisions live in src/linkedin.js (unit tested); this part does the database and network work.
// Sign-in is an extra door: password and two-factor stay. LinkedIn never creates an account. Client connections are for posting only.
const LIS_COOKIE = 'uns_lis', LIT_COOKIE = 'uns_li2', LI_PATH = '/app/api/linkedin', LI_MAX_STATES = 300, LI_PER_IP_MINUTE = 20;
const liCookie = (name, val, age) => `${name}=${val}; Path=${LI_PATH}; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
const liReady = (env) => !!(env.LINKEDIN_CLIENT_ID && env.LINKEDIN_CLIENT_SECRET && env.TOTP_KEY);
const liCallbackUrl = (url) => url.origin + LI_PATH + '/callback';
// Every redirect goes to a fixed path on our own site. Nothing from the request decides where.
function goTo(url, path, cookies = []) {
  const h = new Headers({ location: url.origin + path });
  for (const c of cookies) h.append('set-cookie', c);
  return withSec(new Response(null, { status: 302, headers: h }));
}
const liRow = (env, kind, oid) => env.DB.prepare('SELECT * FROM linkedin_connections WHERE owner_kind = ? AND owner_id = ?').bind(kind, oid).first();
async function liStart(env, req, url, purpose, { userId = null, ownerKind = null, ownerId = null, doorId = null } = {}) {
  if (!liReady(env)) return bad('LinkedIn is not set up yet.', 503);
  const now = Date.now(), since = new Date(now - 60e3).toISOString(), ip = await ipKey(req);
  await env.DB.prepare('DELETE FROM linkedin_states WHERE expires_at < ?').bind(new Date(now - 864e5).toISOString()).run();
  // Limits, so nobody can fill the table: per address per minute, and for everyone together.
  const [mine, all] = await Promise.all([
    env.DB.prepare('SELECT COUNT(*) AS n FROM linkedin_states WHERE ip_hash = ? AND created_at > ?').bind(ip, since).first(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM linkedin_states WHERE created_at > ?').bind(new Date(now - STATE_MINUTES * 60e3).toISOString()).first()]);
  if ((mine && mine.n >= LI_PER_IP_MINUTE) || (all && all.n >= LI_MAX_STATES)) return bad('Too many tries. Wait a minute and try again.', 429);
  const state = randomHex(32), browser = randomHex(32);
  await env.DB.prepare('INSERT INTO linkedin_states(state_hash,purpose,browser_hash,user_id,owner_kind,owner_id,door_id,ip_hash,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .bind(await sha256hex(state), purpose, await sha256hex(browser), userId, ownerKind, ownerId, doorId, ip, new Date(now).toISOString(), new Date(now + STATE_MINUTES * 60e3).toISOString()).run();
  const to = authorizeUrl(endpoints(env), { clientId: env.LINKEDIN_CLIENT_ID, redirectUri: liCallbackUrl(url), state, purpose });
  return json({ url: to }, 200, { 'set-cookie': liCookie(LIS_COOKIE, browser, STATE_MINUTES * 60) });
}
async function liRevoke(env, tokenEnc) {
  try {
    const t = await decryptSecret(tokenEnc, env.TOTP_KEY);
    await fetch(endpoints(env).revoke, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: env.LINKEDIN_CLIENT_ID || '', client_secret: env.LINKEDIN_CLIENT_SECRET || '', token: t }), signal: AbortSignal.timeout(8000) });
  } catch { /* best effort: our copy is already deleted */ }
}
// ---------- Comments with set times (1.9.5) ----------
// The plan lives in post_comment_plan. Rules in src/comments.js (unit tested). Editable only while the draft is ours (draft, changes asked).
const PLAN_OPEN = ['draft', 'feedback'];
const FROZEN_PLAN = 'Comments are frozen while the draft waits for approval, after it is approved and once it is live. Move it back to draft to change them.';
const planRows = (env, pid) => env.DB.prepare('SELECT * FROM post_comment_plan WHERE post_id = ? ORDER BY n').bind(pid).all().then((r) => r.results);
function planOut(rows, post, now = Date.now()) {
  const live = post.status === 'published' ? post.published_at : null;
  return rows.map((c) => ({ id: c.id, n: c.n, text: c.text, after_min: c.after_min, pin: !!c.pin, state: commentState(c, live, now), due_at: dueAt(live, c.after_min), done_at: c.done_at || null, done_by: c.done_by || null, pinned_at: c.pinned_at || null }));
}
// The old single First comment box writes comment 1 (keeping its time and pin). Empty removes comment 1 and moves the rest up.
function firstCommentStmts(env, pid, text, t) {
  if (text) return [env.DB.prepare('INSERT INTO post_comment_plan(id,post_id,n,text,after_min,pin,created_at,updated_at) VALUES (?,?,1,?,2,0,?,?) ON CONFLICT(post_id, n) DO UPDATE SET text = excluded.text, updated_at = excluded.updated_at').bind(id('cp_'), pid, text, t, t)];
  return [env.DB.prepare('DELETE FROM post_comment_plan WHERE post_id = ? AND n = 1').bind(pid),
    env.DB.prepare('UPDATE post_comment_plan SET n = -n WHERE post_id = ? AND n > 1').bind(pid),
    env.DB.prepare('UPDATE post_comment_plan SET n = -n - 1 WHERE post_id = ? AND n < 0').bind(pid)];
}
async function commentPlanSave(env, user, pid, req) {
  const b = await readJson(req);
  const post = await env.DB.prepare('SELECT id, status FROM posts WHERE id = ?').bind(pid).first();
  if (!post) return bad('Not found.', 404);
  if (!PLAN_OPEN.includes(post.status)) return bad(FROZEN_PLAN, 409);
  const c = cleanPlan(b.comments);
  if (c.err) return bad(c.err);
  if ('auto' in b && typeof b.auto !== 'boolean') return bad('Send auto as yes or no.');
  const t = nowIso();
  await env.DB.batch([
    ...('auto' in b ? [env.DB.prepare('UPDATE posts SET auto_comments = ? WHERE id = ?').bind(b.auto ? 1 : 0, pid)] : []),
    env.DB.prepare('DELETE FROM post_comment_plan WHERE post_id = ?').bind(pid),
    ...c.v.map((x) => env.DB.prepare('INSERT INTO post_comment_plan(id,post_id,n,text,after_min,pin,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)').bind(id('cp_'), pid, x.n, x.text, x.after_min, x.pin ? 1 : 0, t, t)),
    env.DB.prepare("UPDATE posts SET first_comment = ?, updated_at = ? WHERE id = ? AND status IN ('draft','feedback')").bind(c.v.length ? c.v[0].text : null, t, pid)
  ]);
  await log(env, user.login_id, 'comment_plan_saved', 'post', pid, c.v.length + ' comments');
  return json({ ok: true });
}
// A Done (and Pinned) tick. Only once the comment is due. Ticks never change the text. A pin tick only counts on the comment marked to pin.
async function commentTick(env, row, post, who, b) {
  if (commentState(row, post.status === 'published' ? post.published_at : null, Date.now()) === 'waiting') return bad('This comment is not due yet.', 409);
  const t = nowIso(), pinned = b.pinned === true && !!row.pin;
  await env.DB.prepare('UPDATE post_comment_plan SET done_at = COALESCE(done_at, ?), done_by = COALESCE(done_by, ?), pinned_at = CASE WHEN ? = 1 THEN COALESCE(pinned_at, ?) ELSE pinned_at END, updated_at = ? WHERE id = ?')
    .bind(t, who, pinned ? 1 : 0, t, t, row.id).run();
  return json({ ok: true });
}
async function commentDone(env, user, pid, cid, req) {
  const b = await readJson(req);
  const row = await env.DB.prepare('SELECT * FROM post_comment_plan WHERE id = ? AND post_id = ?').bind(cid, pid).first();
  if (!row) return bad('Not found.', 404);
  const post = await env.DB.prepare('SELECT status, published_at FROM posts WHERE id = ?').bind(pid).first();
  const r = await commentTick(env, row, post, ownerOf(user), b);
  if (r.status === 200) await log(env, user.login_id, 'comment_done', 'post', pid, 'comment ' + row.n);
  return r;
}
async function doorCommentDone(env, req, cid) {
  const b = await readJson(req);
  const x = await doorLoad(env, req); if (x.res) return x.res;
  if (typeof cid !== 'string' || cid.length > 40) return noIndex(bad('Not found.', 404));
  const row = await env.DB.prepare('SELECT c.*, p.status AS p_status, p.published_at AS p_live FROM post_comment_plan c JOIN posts p ON p.id = c.post_id WHERE c.id = ? AND p.client_id = ?').bind(cid, x.client.id).first();
  if (!row) return noIndex(bad('Not found.', 404));
  return noIndex(await commentTick(env, row, { status: row.p_status, published_at: row.p_live }, str(x.client.name, 50) + ' (door)', b));
}
// Her door: comments that are due (reminded) and not done yet, on her own live posts only.
async function doorCommentsDue(env, cid) {
  const r = await env.DB.prepare("SELECT c.id, c.post_id, c.n, c.text, c.pin, c.done_at, c.pinned_at, c.after_min, p.ref_no, p.body, p.published_at FROM post_comment_plan c JOIN posts p ON p.id = c.post_id WHERE p.client_id = ? AND p.status = 'published' AND c.reminded_at IS NOT NULL AND (c.done_at IS NULL OR (c.pin = 1 AND c.pinned_at IS NULL)) ORDER BY p.published_at, c.n LIMIT 50").bind(cid).all();
  return r.results.map((c) => ({ id: c.id, post_id: c.post_id, ref: refLabel(c.ref_no), label: postLabel(c.body), n: c.n, text: c.text, pin: !!c.pin, needs_pin: !!c.done_at && !!c.pin && !c.pinned_at, due_at: dueAt(c.published_at, c.after_min) }));
}
// The 5-minute run: remind what is due, nudge what is still open 30 minutes later. Each row is claimed once.
// 1.9.17: when a comment is due the app tries to post it itself on the right LinkedIn (LinkedIn's Comments API). It needs a LinkedIn post id (a post
// marked live by hand has none) and a connection that can post. If LinkedIn says no, the reminder goes out as before and the app does not try
// again for a day. AUTO_COMMENTS=0 switches this off. Pinning is not possible through any API: the person pins it.
async function autoComment(env, c, now) {
  if (env.AUTO_COMMENTS === '0' || !c.li_urn || !liReady(env)) return { done: false };
  if (autoCommentProblem({ auto_comments: c.auto_comments, client_id: c.client_id, approved_version: c.approved_version, version: c.version })) return { done: false };   // not approved for this: the reminder only
  const target = publishTarget({ client_id: c.client_id, for_founder: c.for_founder, owner: c.owner });
  let conn = null;
  if (target.kind === 'client') conn = await liRow(env, 'client', target.id);
  else {
    const us = (await env.DB.prepare("SELECT id, name FROM users WHERE role = 'founder' AND active = 1").all()).results.filter((u) => ownerOf(u) === target.name);
    if (us.length === 1) conn = await liRow(env, 'user', us[0].id);
  }
  const prob = commentConnProblem(conn, now);
  if (prob) return { done: false, note: '(Not posted by itself: ' + prob + ')' };
  const blk = await env.DB.prepare("SELECT last_run_at, last_error FROM integrations WHERE key = 'li_comments_blocked'").first();
  if (blk && blockedRecently(blk.last_run_at, now)) return { done: false, note: '(LinkedIn does not let the app post comments yet. ' + str(blk.last_error, 300) + ')' };
  const req = commentRequest({ postUrn: c.li_urn, memberId: conn.member_id, text: c.text });
  if (!req) return { done: false };
  let token = '';
  try { token = await decryptSecret(conn.token_enc, env.TOTP_KEY); } catch { return { done: false, note: '(Could not read the stored LinkedIn connection.)' }; }
  let r;
  try {
    r = await fetch(endpoints(env).api + req.path, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'linkedin-version': LI_VERSION, 'x-restli-protocol-version': '2.0.0', 'content-type': 'application/json' }, body: JSON.stringify(req.body), signal: AbortSignal.timeout(15000) });
  } catch {
    return { done: false, note: '(We could not tell if it went out by itself. Check LinkedIn before you post it.)' };   // it may be there: never retry
  }
  const v = commentVerdict(r.status);
  if (v === 'ok') return { done: true };
  // Keep what LinkedIn actually said: the number alone does not tell us why.
  const reason = refusalReason(r.status, (await r.text().catch(() => '')).slice(0, 4000), [token]);
  await log(env, 'app', 'comment_refused', 'post', c.post_id, 'comment ' + c.n + ': ' + reason);
  if (v === 'blocked') {
    await env.DB.prepare("INSERT INTO integrations(key,last_run_at,last_error) VALUES ('li_comments_blocked',?,?) ON CONFLICT(key) DO UPDATE SET last_run_at = excluded.last_run_at, last_error = excluded.last_error")
      .bind(new Date(now).toISOString(), 'LinkedIn answered ' + reason).run();
    return { done: false, note: '(LinkedIn does not let the app post comments yet. LinkedIn answered ' + reason + ')' };
  }
  const what = v === 'throttled' ? 'LinkedIn asked us to slow down, so it was not posted by itself.' : v === 'down' ? 'LinkedIn did not answer well, so it was not posted by itself.' : 'LinkedIn refused this comment.';
  return { done: false, note: '(' + what + ' It answered ' + reason + ')' };
}
async function commentsTick(env, now = Date.now()) {
  const rows = (await env.DB.prepare("SELECT c.*, p.published_at, p.ref_no, p.title, p.client_id, p.for_founder, p.owner, p.li_urn, p.auto_comments, p.approved_version, p.version FROM post_comment_plan c JOIN posts p ON p.id = c.post_id WHERE p.status = 'published' AND p.published_at IS NOT NULL AND (c.done_at IS NULL OR (c.pin = 1 AND c.pinned_at IS NULL)) AND (c.reminded_at IS NULL OR c.nudged_at IS NULL) LIMIT 500").all()).results;
  const send = whatToSend(rows, now), byId = new Map(rows.map((r) => [r.id, r])), t = new Date(now).toISOString();
  const names = new Map();
  const clientName = async (cid) => { if (!names.has(cid)) { const c = await env.DB.prepare('SELECT name FROM clients WHERE id = ?').bind(cid).first(); names.set(cid, c ? c.name : 'the client'); } return names.get(cid); };
  for (const [kind, ids] of [['remind', send.remind], ['nudge', send.nudge]]) {
    for (const rid of ids) {
      const c = byId.get(rid), col = kind === 'remind' ? 'reminded_at' : 'nudged_at';
      const claim = await env.DB.prepare(`UPDATE post_comment_plan SET ${col} = ? WHERE id = ? AND ${col} IS NULL`).bind(t, rid).run();
      if (!claim.meta || claim.meta.changes < 1) continue;
      const ref = refLabel(c.ref_no), who = c.client_id ? await clientName(c.client_id) : (c.for_founder || c.owner);
      const where = c.client_id ? ', on ' + who + "'s client door" : ', for ' + who;
      let why = '';
      if (kind === 'remind') {
        const a = await autoComment(env, c, now);
        if (a.done) {
          await env.DB.prepare("UPDATE post_comment_plan SET done_at = COALESCE(done_at, ?), done_by = COALESCE(done_by, 'auto') WHERE id = ?").bind(t, rid).run();
          const msg = ref + ' "' + c.title + '": comment ' + c.n + ' was posted by itself on ' + who + "'s LinkedIn" + (c.pin ? '. Pin it yourself: LinkedIn lets no app pin a comment.' : '.');
          await env.DB.prepare('INSERT INTO inbox_items(id,kind,text,post_id,client_id,read,created_by,created_at) VALUES (?,?,?,?,?,0,?,?)').bind(id('ib_'), 'comment', str(msg, 1000), c.post_id, c.client_id || null, 'App', t).run();
          if (c.pin) await notify(env, 'alerts', ref + ' "' + c.title + '": comment ' + c.n + ' went out by itself on ' + who + "'s LinkedIn. Pin it.");
          continue;
        }
        why = a.note ? ' ' + a.note : '';
      }
      const text = kind === 'remind'
        ? ref + ' "' + c.title + '": comment ' + c.n + ' is due now' + (c.pin ? ' (pin it after posting)' : '') + where + ': "' + str(c.text, 300) + '"' + why
        : ref + ' "' + c.title + '": comment ' + c.n + ' is still not done, due over 30 minutes ago' + where + '.';
      await env.DB.prepare('INSERT INTO inbox_items(id,kind,text,post_id,client_id,read,created_by,created_at) VALUES (?,?,?,?,?,0,?,?)').bind(id('ib_'), 'comment', str(text, 1000), c.post_id, c.client_id || null, 'App', t).run();
      if (kind === 'remind') await notify(env, 'alerts', ref + ' "' + c.title + '": comment ' + c.n + ' is due now on ' + who + "'s LinkedIn" + (c.pin ? ' (pin it)' : '') + '.');
    }
  }
  return send;
}
// ---------- Publish now (1.9.4) ----------
// One press puts an approved post on the right LinkedIn: the client's, or the founder's own (only that founder may press).
// The rules live in src/publish.js (unit tested). A press claims the post first, so a double press or a replay sends nothing twice.
const UNSURE = 'We could not tell if it went out. Check LinkedIn before you try again.';
async function pubContext(env, user, pid) {
  const post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(pid).first();
  if (!post) return { res: bad('Not found.', 404) };
  const target = publishTarget(post);
  let conn = null, name = '', blocked = null;
  if (target.kind === 'client') {
    const c = await env.DB.prepare('SELECT name FROM clients WHERE id = ?').bind(target.id).first();
    name = c ? c.name : 'This client';
    conn = await liRow(env, 'client', target.id);
  } else {
    name = target.name;
    const us = (await env.DB.prepare("SELECT id, name FROM users WHERE role = 'founder' AND active = 1").all()).results.filter((u) => ownerOf(u) === target.name);
    if (us.length === 1) conn = await liRow(env, 'user', us[0].id);
    // Only that founder may press Publish now. The timer (AUTO_USER, 1.9.16) is the app itself, acting on a post that founder scheduled.
    if (us.length !== 1 || (user !== AUTO_USER && us[0].id !== user.id)) blocked = 'Only ' + target.name + ' can post on their own LinkedIn.';
  }
  const files = (await env.DB.prepare('SELECT * FROM post_files WHERE post_id = ? AND version = ? ORDER BY position, created_at').bind(pid, post.version).all()).results;
  return { post, target, name, conn, blocked, images: files.filter((f) => f.kind === 'image'), pdfs: files.filter((f) => f.kind === 'pdf') };
}
async function publishInfo(env, user, pid) {
  const c = await pubContext(env, user, pid); if (c.res) return c.res;
  const problem = c.blocked || publishProblem({ post: c.post, conn: c.conn, images: c.images, pdfs: c.pdfs });
  const used = findMentions(c.post.body, await mentionBook(env));   // 1.9.48: who gets a real tag and who stays plain text
  return json({ can: !problem, problem, mentions: used.map((x) => ({ name: x.name, tag: !!x.urn })), unsure: !!c.post.li_unsure, last_error: c.post.li_error || null,
    target: { kind: c.target.kind, name: c.name, connected: !!c.conn, linkedin_name: c.conn ? c.conn.name : null, expires_at: c.conn ? c.conn.expires_at : null },
    images: c.images.length, pdf: c.pdfs.length, first_comment: c.post.first_comment || null });
}
async function liWhy(r) {
  if (r.status === 401) return 'LinkedIn no longer accepts this connection. Connect again.';
  let m = ''; try { const j = await r.json(); m = j && (j.message || j.error_description || j.error); } catch { /* not json */ }
  return 'LinkedIn said no: ' + (typeof m === 'string' && m ? m.slice(0, 200) : 'error ' + r.status) + '.';
}
async function postPublish(env, user, ctx, pid, req) {
  const b = await readJson(req);
  const retry = b.retry_unsure === true;
  const c = await pubContext(env, user, pid); if (c.res) return c.res;
  if (c.blocked) return bad(c.blocked, 403);
  const now = Date.now();
  const problem = publishProblem({ post: c.post, conn: c.conn, images: c.images, pdfs: c.pdfs, now, retryUnsure: retry });
  if (problem) return bad(problem, 409);
  if (!liReady(env)) return bad('LinkedIn is not set up yet.', 503);
  const t = new Date(now).toISOString(), stale = new Date(now - CLAIM_MINUTES * 60000).toISOString();
  const claim = await env.DB.prepare("UPDATE posts SET li_started_at = ?, li_unsure = 0 WHERE id = ? AND version = ? AND status <> 'published' AND ((client_id IS NULL AND for_founder IS NOT NULL) OR (approved_version = version AND status IN ('approved','scheduled'))) AND (li_started_at IS NULL OR li_started_at < ?) AND (li_unsure = 0 OR ? = 1)")
    .bind(t, pid, c.post.version, stale, retry ? 1 : 0).run();
  if (!claim.meta || claim.meta.changes < 1) return bad('This post is already going out. Wait a minute.', 409);

  let token = '';
  const fail = async (reason) => {
    const safe = scrub(reason, [token, env.LINKEDIN_CLIENT_SECRET]);
    await env.DB.prepare('UPDATE posts SET li_started_at = NULL, li_error = ? WHERE id = ?').bind(safe, pid).run();
    await log(env, user.login_id, 'post_publish_failed', 'post', pid, safe);
    return bad(safe, 502);
  };
  try { token = await decryptSecret(c.conn.token_enc, env.TOTP_KEY); } catch { return fail('Could not read the stored LinkedIn connection. Connect again.'); }
  const ep = endpoints(env), author = 'urn:li:person:' + c.conn.member_id;
  const H = { authorization: 'Bearer ' + token, 'linkedin-version': LI_VERSION, 'x-restli-protocol-version': '2.0.0', 'content-type': 'application/json' };

  // Files first. If any upload fails, nothing has gone out yet.
  const media = [];
  for (const f of (c.pdfs.length ? c.pdfs : c.images)) {
    const kind = f.kind === 'pdf' ? 'documents' : 'images';
    let r;
    try { r = await fetch(ep.api + '/' + kind + '?action=initializeUpload', { method: 'POST', headers: H, body: JSON.stringify({ initializeUploadRequest: { owner: author } }), signal: AbortSignal.timeout(15000) }); }
    catch { return fail('Could not reach LinkedIn. Nothing went out. Try again.'); }
    if (!r.ok) return fail(await liWhy(r));
    let j = null; try { j = await r.json(); } catch { /* checked below */ }
    const upl = readUpload(j, ep.api);
    if (!upl) return fail('LinkedIn gave an upload address we do not trust. Nothing went out.');
    const obj = await env.FILES.get(f.r2_key);
    if (!obj) return fail('A file on this post is missing. Nothing went out.');
    let pr;
    try { pr = await fetch(upl.uploadUrl, { method: 'PUT', headers: { authorization: 'Bearer ' + token, 'content-type': f.mime }, body: await obj.arrayBuffer(), signal: AbortSignal.timeout(60000) }); }
    catch { return fail('Could not upload a file to LinkedIn. Nothing went out. Try again.'); }
    if (!pr.ok) return fail(await liWhy(pr));
    media.push({ urn: upl.urn, alt: '', title: f.name });
  }

  const doc = c.pdfs.length ? { urn: media[0].urn, title: media[0].title } : null;
  const body = postBody({ author, text: c.post.body, images: doc ? [] : media, doc, book: await mentionBook(env) });
  let r;
  try { r = await fetch(ep.api + '/posts', { method: 'POST', headers: H, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) }); }
  catch {
    // The post may or may not be on LinkedIn now. Hold it, so nobody posts it twice without looking first.
    await env.DB.prepare('UPDATE posts SET li_started_at = NULL, li_unsure = 1, li_error = ? WHERE id = ?').bind(UNSURE, pid).run();
    await log(env, user.login_id, 'post_publish_unsure', 'post', pid, null);
    return bad(UNSURE, 502);
  }
  if (!r.ok) return fail(await liWhy(r));
  const urn = readPostId(r.headers), link = postLink(urn);
  if (!link) {
    const m = 'LinkedIn took the post but did not say where it is. Check LinkedIn, then paste the link.';
    await env.DB.prepare('UPDATE posts SET li_started_at = NULL, li_unsure = 1, li_error = ? WHERE id = ?').bind(m, pid).run();
    return bad(m, 502);
  }
  const at = nowIso();
  await env.DB.prepare("UPDATE posts SET status = 'published', url = ?, published_at = ?, li_urn = ?, li_started_at = NULL, li_unsure = 0, li_error = NULL, updated_at = ? WHERE id = ?").bind(link, at, urn, at, pid).run();
  await log(env, user.login_id, 'post_published_linkedin', 'post', pid, urn);
  if (ctx) ctx.waitUntil(notify(env, 'alerts', refLabel(c.post.ref_no) + ' "' + c.post.title + '" is live on LinkedIn (' + c.name + ').'));
  return json({ ok: true, url: link, first_comment: c.post.first_comment || null });
}
// Wrong password or wrong code: one count toward the same lock. Returns true when this try locked the account.
// 1.9.26: counted in the database in one step, so tries sent at the same moment each count; only one of them writes the lock.
async function countFailure(env, u, actor, via) {
  const row = await env.DB.prepare('UPDATE credentials SET failed_count = failed_count + 1 WHERE user_id = ? RETURNING failed_count').bind(u.id).first();
  let lock = null;
  if (row && row.failed_count >= LOCK_AFTER) {
    const until = new Date(Date.now() + LOCK_MINUTES * 60000).toISOString();
    const r = await env.DB.prepare('UPDATE credentials SET failed_count = 0, locked_until = ? WHERE user_id = ? AND failed_count >= ?').bind(until, u.id, LOCK_AFTER).run();
    if (r.meta && r.meta.changes > 0) lock = until;
  }
  await log(env, actor, 'login_failed', 'user', u.id, [via, lock ? 'locked' : null].filter(Boolean).join(', ') || null);
  if (lock) await notify(env, 'alerts', `Sign-in locked for ${u.name} after ${LOCK_AFTER} failed tries.`);
  return !!lock;
}
const liUserQ = (env, uid) => env.DB.prepare('SELECT u.id, u.login_id, u.name, u.active, c.* FROM users u JOIN credentials c ON c.user_id = u.id WHERE u.id = ?').bind(uid).first();
// The end of a LinkedIn sign-in: a session, a log line, and an alert when the device is new.
async function liSignedIn(env, req, u, detail, knownDevice) {
  await env.DB.prepare('UPDATE credentials SET failed_count = 0, locked_until = NULL WHERE user_id = ?').bind(u.id).run();
  const ck = await startSession(env, req, u.id);
  await log(env, u.login_id, 'login', 'user', u.id, detail);
  if (!knownDevice) await notify(env, 'alerts', `${u.name} signed in with LinkedIn on a new device.`);
  return ck;
}

async function liCallback(env, req, url) {
  const q = url.searchParams, clear = liCookie(LIS_COOKIE, '', 0);
  const expired = () => goTo(url, '/app/login.html#li=expired', [clear]);
  const state = q.get('state') || '';
  if (!isRandomValue(state)) return expired();
  const row = await env.DB.prepare('SELECT * FROM linkedin_states WHERE state_hash = ?').bind(await sha256hex(state)).first();
  const bc = cookieOf(req, LIS_COOKIE);
  const purpose = row && row.purpose === 'signin' ? 'signin' : 'connect';
  if (stateProblem(row, { purpose, browserHash: isRandomValue(bc) ? await sha256hex(bc) : '', now: Date.now() })) return expired();
  // Connect must end where it started: the same signed-in person, or the same client door, still switched on.
  let who = null;
  if (purpose === 'connect') {
    if (row.door_id) {
      const d = await env.DB.prepare('SELECT client_id FROM client_doors WHERE id = ? AND revoked = 0').bind(row.door_id).first();
      if (!d || d.client_id !== row.owner_id || row.owner_kind !== 'client') return expired();
    } else {
      who = await sessionUser(env, req);
      if (!who || who.id !== row.user_id) return expired();
      if (row.owner_kind === 'client' && who.role !== 'founder' && !(who.role === 'client' && who.client_id === row.owner_id)) return expired();
      if (row.owner_kind === 'user' && row.owner_id !== who.id) return expired();
    }
  }
  const used = await env.DB.prepare('UPDATE linkedin_states SET used_at = ? WHERE state_hash = ? AND used_at IS NULL').bind(nowIso(), row.state_hash).run();
  if (!(used.meta && used.meta.changes > 0)) return expired();
  const back = (code) => goTo(url, purpose === 'signin' ? '/app/login.html#li=' + code : row.door_id || (who && who.role === 'client') ? '/app/c/#li=' + code : '/app/?li=' + code + (row.owner_kind === 'client' ? '#clients' : '#account'), [clear]);
  const code = q.get('code') || '';
  if (q.get('error') || !code) return back('cancel');
  if (code.length > 2000) return back('failed');
  const actor = who ? who.login_id : row.door_id ? 'client door' : 'linkedin';
  let tok = null, info = null;
  try {
    const ep = endpoints(env);
    const tr = await fetch(ep.token, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, signal: AbortSignal.timeout(8000),
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: liCallbackUrl(url), client_id: env.LINKEDIN_CLIENT_ID || '', client_secret: env.LINKEDIN_CLIENT_SECRET || '' }) });
    tok = tr.ok ? readTokenAnswer(await tr.json().catch(() => null)) : null;
    if (!tok) throw new Error('LinkedIn token answer ' + tr.status);
    const ur = await fetch(ep.userinfo, { headers: { authorization: 'Bearer ' + tok.token, accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    info = ur.ok ? readUserinfo(await ur.json().catch(() => null)) : null;
    if (!info) throw new Error('LinkedIn userinfo answer ' + ur.status);
  } catch (e) {
    await log(env, actor, 'linkedin_failed', purpose, null, scrub(e && e.message, [code, tok && tok.token, env.LINKEDIN_CLIENT_SECRET]));
    return back('failed');
  }

  if (purpose === 'signin') {
    // The sign-in token is dropped here. It is never stored.
    const links = await env.DB.prepare("SELECT owner_kind, owner_id, member_id, signin FROM linkedin_connections WHERE owner_kind = 'user' AND member_id = ?").bind(info.sub).all();
    const link = findSigninLink(links.results, info.sub);
    const u = link ? await liUserQ(env, link.owner_id) : null;
    const why = link ? signinRefusal(u) : 'inactive';
    if (why === 'inactive') { await log(env, 'linkedin', 'login_failed', 'user', u ? u.id : null, 'linkedin not linked'); return back('nolink'); }
    if (why === 'locked') { await log(env, u.login_id, 'login_failed', 'user', u.id, 'linkedin, locked'); return back('locked'); }
    if (why === 'must_reset') return back('reset');
    const known = await trustedValid(env, u.id, cookieOf(req, TRUST_COOKIE));
    if (u.totp_enabled && !known) {
      const t = randomHex(32), now = Date.now();
      await env.DB.batch([
        env.DB.prepare('DELETE FROM linkedin_tickets WHERE expires_at < ?').bind(new Date(now - 864e5).toISOString()),
        env.DB.prepare('INSERT INTO linkedin_tickets(ticket_hash,user_id,created_at,expires_at) VALUES (?,?,?,?)').bind(await sha256hex(t), u.id, new Date(now).toISOString(), new Date(now + TICKET_MINUTES * 60e3).toISOString())
      ]);
      return goTo(url, '/app/login.html#li=code', [clear, liCookie(LIT_COOKIE, t, TICKET_MINUTES * 60)]);
    }
    const ck = await liSignedIn(env, req, u, known ? 'linkedin, remembered device' : 'linkedin', known);
    return goTo(url, '/app/', [clear, ck]);
  }

  // connect
  if (row.owner_kind === 'client') {
    if (!(await env.DB.prepare('SELECT id FROM clients WHERE id = ?').bind(row.owner_id).first())) return back('failed');
  } else {
    const clash = await env.DB.prepare("SELECT owner_id FROM linkedin_connections WHERE owner_kind = 'user' AND member_id = ? AND owner_id != ?").bind(info.sub, row.owner_id).first();
    if (clash) { await log(env, actor, 'linkedin_taken', 'user', row.owner_id); return back('taken'); }
  }
  const old = await liRow(env, row.owner_kind, row.owner_id);
  try {
    await env.DB.prepare(`INSERT INTO linkedin_connections(id,owner_kind,owner_id,member_id,name,token_enc,scope,expires_at,signin,connected_at,connected_by) VALUES (?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(owner_kind, owner_id) DO UPDATE SET member_id = excluded.member_id, name = excluded.name, token_enc = excluded.token_enc, scope = excluded.scope,
        expires_at = excluded.expires_at, connected_at = excluded.connected_at, connected_by = excluded.connected_by`)
      .bind(id('li_'), row.owner_kind, row.owner_id, info.sub, info.name, await encryptSecret(tok.token, env.TOTP_KEY), tok.scope, expiryOf(tok.expiresIn),
        row.owner_kind === 'user' ? 1 : 0, nowIso(), actor).run();
  } catch (e) {
    if (String(e).includes('UNIQUE')) return back('taken');
    throw e;
  }
  if (old) await liRevoke(env, old.token_enc);
  await log(env, actor, 'linkedin_connected', row.owner_kind, row.owner_id);
  // 1.9.32: copy the LinkedIn photo for the preview, only when there is none yet (a photo set by hand stays)
  if (info.picture && (row.owner_kind === 'user' || row.owner_kind === 'client')) {
    try {
      const has = await env.DB.prepare(`SELECT avatar_v FROM ${AV_TABLE[row.owner_kind]} WHERE id = ?`).bind(row.owner_id).first();
      if (has && !has.avatar_v) { const got = await fetchImg(info.picture); if (got) { await avatarSave(env, row.owner_kind, row.owner_id, got.mime, got.b64); await log(env, actor, 'avatar_from_linkedin', row.owner_kind, row.owner_id); } }
    } catch { /* the photo is a nice-to-have; connecting still worked */ }
  }
  return back('connected');
}

// ---------- Sign in with Google (1.9.15) ----------
// Founders and team only. Google proves the email, we never create an account. No password and no authenticator code: Google's own check stands in for both.
const GS_COOKIE = 'uns_gs', G_PATH = '/app/api/google', G_PER_IP_MINUTE = 20, G_MAX_STATES = 300;
const gCookie = (val, age) => `${GS_COOKIE}=${val}; Path=${G_PATH}; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
const googleReady = (env) => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
const googleCallbackUrl = (url) => url.origin + G_PATH + '/callback';
async function googleStart(env, req, url) {
  if (!googleReady(env)) return bad('Google sign-in is not set up yet.', 503);
  const now = Date.now(), since = new Date(now - 60e3).toISOString(), ip = await ipKey(req);
  await env.DB.prepare('DELETE FROM google_states WHERE expires_at < ?').bind(new Date(now - 864e5).toISOString()).run();
  const [mine, all] = await Promise.all([
    env.DB.prepare('SELECT COUNT(*) AS n FROM google_states WHERE ip_hash = ? AND created_at > ?').bind(ip, since).first(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM google_states WHERE created_at > ?').bind(new Date(now - STATE_MINUTES * 60e3).toISOString()).first()]);
  if ((mine && mine.n >= G_PER_IP_MINUTE) || (all && all.n >= G_MAX_STATES)) return bad('Too many tries. Wait a minute and try again.', 429);
  const state = randomHex(32), browser = randomHex(32), nonce = randomHex(32);
  await env.DB.prepare('INSERT INTO google_states(state_hash,browser_hash,nonce,ip_hash,created_at,expires_at) VALUES (?,?,?,?,?,?)')
    .bind(await sha256hex(state), await sha256hex(browser), nonce, ip, new Date(now).toISOString(), new Date(now + STATE_MINUTES * 60e3).toISOString()).run();
  const to = googleAuthorizeUrl(googleEndpoints(env), { clientId: env.GOOGLE_CLIENT_ID, redirectUri: googleCallbackUrl(url), state, nonce });
  return json({ url: to }, 200, { 'set-cookie': gCookie(browser, STATE_MINUTES * 60) });
}
async function googleCallback(env, req, url) {
  const q = url.searchParams, clear = gCookie('', 0);
  const back = (code) => goTo(url, '/app/login.html#g=' + code, [clear]);
  const state = q.get('state') || '';
  if (!isRandomValue(state)) return back('expired');
  const row = await env.DB.prepare('SELECT * FROM google_states WHERE state_hash = ?').bind(await sha256hex(state)).first();
  const bc = cookieOf(req, GS_COOKIE);
  if (stateProblem(row && { ...row, purpose: 'google' }, { purpose: 'google', browserHash: isRandomValue(bc) ? await sha256hex(bc) : '', now: Date.now() })) return back('expired');
  const used = await env.DB.prepare('UPDATE google_states SET used_at = ? WHERE state_hash = ? AND used_at IS NULL').bind(nowIso(), row.state_hash).run();
  if (!(used.meta && used.meta.changes > 0)) return back('expired');
  const code = q.get('code') || '';
  if (q.get('error') || !code) return back('cancel');
  if (code.length > 2000) return back('failed');
  let claims = null;
  try {
    const tr = await fetch(googleEndpoints(env).token, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, signal: AbortSignal.timeout(8000),
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: googleCallbackUrl(url), client_id: env.GOOGLE_CLIENT_ID || '', client_secret: env.GOOGLE_CLIENT_SECRET || '' }) });
    const ans = tr.ok ? await tr.json().catch(() => null) : null;
    claims = ans ? readIdToken(ans, { clientId: env.GOOGLE_CLIENT_ID, nonce: row.nonce }) : null;
    if (!claims) throw new Error('Google token answer ' + tr.status);
  } catch (e) {
    await log(env, 'google', 'google_failed', 'user', null, scrub(e && e.message, [code, env.GOOGLE_CLIENT_SECRET]));
    return back('failed');
  }
  const cols = 'SELECT u.id, u.login_id, u.name, u.role, u.client_id, u.active, u.email, u.google_sub, u.email2, u.google_sub2, c.locked_until FROM users u JOIN credentials c ON c.user_id = u.id';
  const [bySub, byEmail] = await Promise.all([
    env.DB.prepare(cols + ' WHERE u.google_sub = ? OR u.google_sub2 = ?').bind(claims.sub, claims.sub).first(),
    env.DB.prepare(cols + ' WHERE lower(u.email) = ? OR lower(u.email2) = ?').bind(claims.email, claims.email).all()]);
  const pick = chooseUser(claims, { bySub, byEmail: byEmail.results }, Date.now());
  if (pick.refusal) {
    await log(env, 'google', 'login_failed', 'user', null, 'google, ' + pick.refusal);
    return back(pick.refusal);
  }
  const u = pick.user;
  if (pick.pin) {
    const r = await env.DB.prepare(pick.slot === 2 ? 'UPDATE users SET google_sub2 = ? WHERE id = ? AND google_sub2 IS NULL' : 'UPDATE users SET google_sub = ? WHERE id = ? AND google_sub IS NULL').bind(claims.sub, u.id).run();
    if (!(r.meta && r.meta.changes > 0)) return back('nolink');
    await log(env, u.login_id, 'google_linked', 'user', u.id);
  }
  const known = await trustedValid(env, u.id, cookieOf(req, TRUST_COOKIE));
  // Google has proved who this is, so a person who never set a password (setup link unused) is let in too: the flag that blocks their session is cleared.
  await env.DB.prepare('UPDATE credentials SET failed_count = 0, locked_until = NULL, must_reset = 0 WHERE user_id = ?').bind(u.id).run();
  const ck = await startSession(env, req, u.id);
  await log(env, u.login_id, 'login', 'user', u.id, 'google');
  if (!known) await notify(env, 'alerts', `${u.name} signed in with Google.`);
  return goTo(url, '/app/', [clear, ck]);
}

// The code step after a LinkedIn sign-in, for people with two-factor. The ticket is an HttpOnly cookie: one use, 5 minutes.
async function liTwoFactor(env, req) {
  const b = await readJson(req);
  const again = () => bad('Start again: press Sign in with LinkedIn.', 401);
  const tk = cookieOf(req, LIT_COOKIE);
  if (!isRandomValue(tk)) return again();
  const th = await sha256hex(tk);
  const t = await env.DB.prepare('SELECT * FROM linkedin_tickets WHERE ticket_hash = ?').bind(th).first();
  if (ticketProblem(t)) return again();
  const u = await liUserQ(env, t.user_id);
  const why = signinRefusal(u);
  if (why === 'locked') return json({ error: 'Too many tries. Wait and try again.' }, 429);
  if (why || !u.totp_enabled) return again();
  if (typeof b.code !== 'string' || !b.code.trim() || b.code.length > 20) return bad('Type the 6 digit code or a recovery code.');
  const n = normCode(b.code);
  let codeOk = false, usedRecovery = false;
  if (isRecovery(n)) { codeOk = await useRecoveryCode(env, u.id, n); usedRecovery = codeOk; }
  else codeOk = await useTotp(env, u, b.code);
  if (!codeOk) {
    if (await countFailure(env, u, u.login_id, 'linkedin code')) await env.DB.prepare('UPDATE linkedin_tickets SET used_at = ? WHERE ticket_hash = ?').bind(nowIso(), th).run();
    return bad('Wrong code.', 401);
  }
  const used = await env.DB.prepare('UPDATE linkedin_tickets SET used_at = ? WHERE ticket_hash = ? AND used_at IS NULL').bind(nowIso(), th).run();
  if (!(used.meta && used.meta.changes > 0)) return again();
  const cookies = [await liSignedIn(env, req, u, usedRecovery ? 'linkedin, recovery code' : 'linkedin', false), liCookie(LIT_COOKIE, '', 0)];
  if (b.remember === true) cookies.push(await trustDevice(env, req, u.id));
  let left;
  if (usedRecovery) {
    left = await recoveryLeft(env, u.id);
    await log(env, u.login_id, 'recovery_code_used', 'user', u.id, left + ' left');
    await notify(env, 'alerts', `${u.name} signed in with a recovery code. ${left} left.`);
  }
  return json({ ok: true, recovery_left: left }, 200, { 'set-cookie': cookies });
}

async function liMe(env, user) {
  if (user.claude) return bad('Not allowed.', 403);
  return json(connectionStatus(await liRow(env, 'user', user.id)));
}
async function liSigninSwitch(env, user, req) {
  if (user.claude) return bad('Not allowed.', 403);
  const b = await readJson(req);
  if (typeof b.on !== 'boolean') return bad('on must be true or false.');
  const row = await liRow(env, 'user', user.id);
  if (!row) return bad('Connect LinkedIn first.');
  await env.DB.prepare('UPDATE linkedin_connections SET signin = ? WHERE id = ?').bind(b.on ? 1 : 0, row.id).run();
  await log(env, user.login_id, b.on ? 'linkedin_signin_on' : 'linkedin_signin_off', 'user', user.id);
  return json(connectionStatus({ ...row, signin: b.on ? 1 : 0 }));
}
// Deletes our copy at once, then asks LinkedIn to revoke the token. Also switches off sign-in with it.
async function liDisconnect(env, ctx, kind, oid, actor) {
  const row = await liRow(env, kind, oid);
  if (row) {
    const del = await env.DB.prepare('DELETE FROM linkedin_connections WHERE id = ?').bind(row.id).run();
    if (del.meta && del.meta.changes > 0) {
      ctx.waitUntil(liRevoke(env, row.token_enc));
      await log(env, actor, 'linkedin_disconnected', kind, oid);
    }
  }
  return json({ ok: true, connected: false });
}
async function liClients(env) {
  const r = await env.DB.prepare("SELECT * FROM linkedin_connections WHERE owner_kind = 'client'").all();
  const out = {};
  for (const x of r.results) out[x.owner_id] = connectionStatus(x);
  return json({ clients: out });
}
async function liClientStart(env, user, req, url, cid) {
  if (!(await env.DB.prepare('SELECT id FROM clients WHERE id = ?').bind(cid).first())) return bad('Not found.', 404);
  return liStart(env, req, url, 'connect', { userId: user.id, ownerKind: 'client', ownerId: cid });
}
async function doorLinkedIn(env, req, ctx, url, what) {
  const x = await doorLoad(env, req); if (x.res) return x.res;
  if (what === 'connect') return noIndex(await liStart(env, req, url, 'connect', x.door ? { ownerKind: 'client', ownerId: x.client.id, doorId: x.door.id } : { ownerKind: 'client', ownerId: x.client.id, userId: x.user.id }));
  return noIndex(await liDisconnect(env, ctx, 'client', x.client.id, 'client door'));
}

// ---------- discord status command (1.7.1) ----------
// The one place the app reads from Discord: a slash command. Discord signs every request; we check it.
// Only founders listed in DISCORD_FOUNDER_IDS get an answer, and the answer is shown only to them.
const hexBytes = (h) => { const a = new Uint8Array(h.length / 2); for (let i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; };
async function discordVerified(env, req, raw) {
  const sig = req.headers.get('x-signature-ed25519'), ts = req.headers.get('x-signature-timestamp');
  if (!sig || !ts || !env.DISCORD_PUBLIC_KEY || !/^[0-9a-f]+$/i.test(sig) || !/^[0-9a-f]{64}$/i.test(env.DISCORD_PUBLIC_KEY)) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  try {
    const key = await crypto.subtle.importKey('raw', hexBytes(env.DISCORD_PUBLIC_KEY), { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify('Ed25519', key, hexBytes(sig), new TextEncoder().encode(ts + raw));
  } catch { return false; }
}
async function statusText(env, only) {
  const [c, t, tc] = await Promise.all([
    env.DB.prepare("SELECT * FROM clients WHERE stage != 'ended' ORDER BY updated_at DESC").all(),
    env.DB.prepare("SELECT client_id, COUNT(*) AS n FROM tasks WHERE client_id IS NOT NULL AND status != 'done' GROUP BY client_id").all(),
    env.DB.prepare("SELECT client_id, MAX(at) AS at FROM client_events WHERE kind = 'touch' GROUP BY client_id").all()
  ]);
  let rows = c.results;
  if (only) rows = rows.filter(x => x.name.toLowerCase().includes(only.toLowerCase()));
  if (!rows.length) return only ? 'No client matches "' + only.slice(0, 40) + '".' : 'No clients yet.';
  const today = todayStr();
  return rows.slice(0, 12).map(x => {
    const open = (t.results.find(y => y.client_id === x.id) || {}).n || 0;
    const last = (tc.results.find(y => y.client_id === x.id) || {}).at;
    const q = last ? Math.round((Date.parse(today + 'T12:00:00Z') - Date.parse(todayStr(new Date(last)) + 'T12:00:00Z')) / 864e5) : null;
    const who = x.ball === 'us' ? 'Your move, ' + x.owner : 'Waiting on them';
    const late = x.next_checkin && x.next_checkin < today ? ' (late)' : '';
    return '**' + x.name + '** · ' + C_LABEL[x.stage] + '\n'
      + who + ' · ' + (q == null ? 'no contact logged' : q === 0 ? 'spoke today' : q === 1 ? 'spoke yesterday' : 'quiet ' + q + ' days') + ' · ' + open + ' open task' + (open === 1 ? '' : 's') + '\n'
      + 'Next: ' + (x.next_step || 'nothing set') + (x.next_checkin ? ' on ' + x.next_checkin + late : '');
  }).join('\n\n');
}
async function discordInteraction(env, req) {
  const raw = await req.text();
  if (!(await discordVerified(env, req, raw))) return new Response('Bad signature', { status: 401 });
  let b; try { b = JSON.parse(raw); } catch { return new Response('Bad request', { status: 400 }); }
  const reply = (content) => new Response(JSON.stringify({ type: 4, data: { content: String(content).slice(0, 1900), flags: 64, allowed_mentions: { parse: [] } } }), { headers: { 'content-type': 'application/json' } });
  if (b.type === 1) return new Response(JSON.stringify({ type: 1 }), { headers: { 'content-type': 'application/json' } });
  if (b.type !== 2 || !b.data || b.data.name !== 'status') return reply('Unknown command.');
  const who = String((b.member && b.member.user && b.member.user.id) || (b.user && b.user.id) || '');
  const ok = String(env.DISCORD_FOUNDER_IDS || '').split(',').map(x => x.trim()).filter(Boolean);
  if (!who || !ok.includes(who)) return reply('Only the founders can use this.');
  const opt = (b.data.options || []).find(o => o.name === 'client');
  return reply(await statusText(env, opt ? String(opt.value).slice(0, 60) : ''));
}

// ---------- trap layer (1.9.23) ----------
// Fake scanner targets (src/traps.js). Each hit is logged to trap_hits and mails HQ at most once per address per hour.
// Both ceilings and the alert claim are single SQL statements, so parallel hits cannot slip past them.
async function trapHit(env, req, name, path) {
  const hit = hitRow({ path, ip: req.headers.get('cf-connecting-ip'), ua: req.headers.get('user-agent'), country: req.cf && req.cf.country }, nowIso());
  const since = new Date(Date.now() - ALERT_WINDOW_MS).toISOString();
  const ins = await env.DB.prepare(`INSERT INTO trap_hits(ts, path, ip, user_agent, country) SELECT ?, ?, ?, ?, ?
    WHERE (SELECT COUNT(*) FROM trap_hits WHERE ip = ? AND ts > ?) < ? AND (SELECT COUNT(*) FROM trap_hits WHERE ts > ?) < ?`)
    .bind(hit.ts, hit.path, hit.ip, hit.user_agent, hit.country, hit.ip, since, IP_LOG_CAP, since, ALL_LOG_CAP).run();
  if (!ins.meta || !ins.meta.changes) return;   // over a ceiling: the trap still answers, the row is not kept
  const id = ins.meta.last_row_id;
  const claim = await env.DB.prepare(`UPDATE trap_hits SET alerted = 2 WHERE id = ?
    AND NOT EXISTS (SELECT 1 FROM trap_hits WHERE ip = ? AND ts > ? AND alerted > 0)
    AND (SELECT COUNT(*) FROM trap_hits WHERE ts > ? AND alerted > 0) < ?
    AND (SELECT COUNT(*) FROM trap_hits WHERE ts > ? AND alerted > 0) < ?`).bind(id, hit.ip, since, since, ALL_ALERT_CAP, new Date(Date.now() - 864e5).toISOString(), DAY_ALERT_CAP).run();
  if (!claim.meta || !claim.meta.changes) return;
  try {
    await sendMail(env, alertMail(hit, name));
    await env.DB.prepare('UPDATE trap_hits SET alerted = 1 WHERE id = ?').bind(id).run();
  } catch (e) { console.error('Trap alert mail failed:', String((e && e.message) || e).slice(0, 160)); }
}
function trapAnswer(req, env, ctx, name, url) {
  ctx.waitUntil(trapHit(env, req, name, cleanPath(url.pathname)).catch((e) => console.error('Trap log failed:', String((e && e.message) || e).slice(0, 160))));
  const r = trapResponse(name, env, req.method);
  const out = withSec(new Response(req.method === 'HEAD' || !r.body ? null : r.body, { status: r.status, headers: r.headers }));
  out.headers.set('x-robots-tag', 'noindex, nofollow');
  return out;
}

// ---------- router ----------
async function route(req, env, ctx) {
  const url = new URL(req.url);
  const p = url.pathname.replace(/\/+$/, '') || '/';
  const method = req.method;

  // Trap paths never start with /app, so no real route can reach this (test/unit/traps.test.mjs checks every one).
  const trap = trapFor(url.pathname);
  if (trap) return trapAnswer(req, env, ctx, trap, url);

  // Public privacy policy (t54). Plain page, no sign-in, no scripts. Served at unscrollable.studio/privacy by its own route.
  if (p === '/privacy') {
    if (method !== 'GET' && method !== 'HEAD') return withSec(new Response('Method not allowed', { status: 405 }));
    const res = await env.ASSETS.fetch(new Request(new URL('/privacy.html', url.origin), { method }));
    const out = withSec(new Response(res.body, res));
    if (res.status === 200) out.headers.set('cache-control', 'public, max-age=60');
    return out;
  }
  if (p !== '/app' && !p.startsWith('/app/')) return withSec(new Response('Not found', { status: 404 }));

  if (p === '/app/discord' && method === 'POST') return withSec(await discordInteraction(env, req));

  if (p.startsWith('/app/api/')) {
    const api = p.slice('/app/api'.length);
    let m0;
    // 1.9.10: Save to UNS. The Chrome button's key is the only credential here; a cookie is ignored, so there is nothing to forge.
    if (api.startsWith('/save/')) return saveRoutes(env, req, api, method);
    if (method !== 'GET' && method !== 'HEAD') {
      // CSRF: custom header plus same-origin check, on top of SameSite=Lax.
      if (req.headers.get('x-uns') !== '1') return bad('Bad request.', 403);
      const o = req.headers.get('origin');
      if (o && o !== url.origin) return bad('Bad origin.', 403);
    }
    // The client door. No sign-in: the token in the x-door header is the credential.
    if (api === '/door' || api.startsWith('/door/')) {
      if (api === '/door' && method === 'GET') return doorView_(env, req);
      if ((m0 = api.match(/^\/door\/files\/([^/]+)$/)) && method === 'GET') return doorFile(env, req, m0[1]);
      if ((m0 = api.match(/^\/door\/reports\/([^/]+)$/)) && method === 'GET') return doorReport(env, req, m0[1]);
      if (api === '/door/invoices' && method === 'GET') return doorInvoices(env, req);   // 1.9.36
      if ((m0 = api.match(/^\/door\/invoices\/([^/]+)\/pdf$/)) && method === 'GET') return doorInvoicePdf(env, req, m0[1]);
      if ((m0 = api.match(/^\/door\/items\/([^/]+)$/)) && method === 'GET') return doorItemView(env, req, m0[1]);   // 1.9.28
      if ((m0 = api.match(/^\/door\/items\/([^/]+)\/files\/([^/]+)$/)) && method === 'GET') return doorItemFile(env, req, m0[1], m0[2]);
      if ((m0 = api.match(/^\/door\/items\/([^/]+)\/(approve|changes|comments)$/)) && method === 'POST') return doorItemAnswer(env, ctx, req, m0[1], m0[2]);
      if ((m0 = api.match(/^\/door\/posts\/([^/]+)$/)) && method === 'GET') return doorPostView(env, req, m0[1]);
      if ((m0 = api.match(/^\/door\/posts\/([^/]+)\/(approve|changes|comments)$/)) && method === 'POST') return doorAnswer(env, ctx, req, m0[1], m0[2]);
      if ((m0 = api.match(/^\/door\/linkedin\/(connect|disconnect)$/)) && method === 'POST') return doorLinkedIn(env, req, ctx, url, m0[1]);
      if ((m0 = api.match(/^\/door\/comments\/([^/]+)\/done$/)) && method === 'POST') return doorCommentDone(env, req, m0[1]);
      if (api === '/door/suggest' && method === 'POST') return doorSuggest(env, ctx, req);
      if ((m0 = api.match(/^\/door\/posts\/([^/]+)\/files$/)) && method === 'POST') return doorSuggestFile(env, req, m0[1]);
      return noIndex(bad('Not found.', 404));
    }
    // The audit intake form (1.9.36). No sign-in: the long link is the credential.
    if ((m0 = api.match(/^\/intake-link\/([^/]+)$/))) return intakePublic(env, req, m0[1]);
    if ((m0 = api.match(/^\/feedback-link\/([^/]+)$/))) return fbPublic(env, req, m0[1]);   // 1.9.39: feedback after an audit
    // The client approval page. No sign-in: the long random link token is the credential.
    if ((m0 = api.match(/^\/review\/([^/]+)\/files\/([^/]+)$/))) {
      if (method === 'GET') return reviewFile(env, req, m0[1], m0[2]);
      return noIndex(bad('Not found.', 404));
    }
    if ((m0 = api.match(/^\/review\/([^/]+)(?:\/(approve|changes|comments))?$/))) {
      if (!m0[2] && method === 'GET') return reviewView(env, req, m0[1]);
      if (m0[2] === 'approve' && method === 'POST') return reviewApprove(env, ctx, req, m0[1]);
      if (m0[2] === 'changes' && method === 'POST') return reviewChanges(env, ctx, req, m0[1]);
      if (m0[2] === 'comments' && method === 'POST') return reviewComment(env, ctx, req, m0[1]);
      return noIndex(bad('Not found.', 404));
    }
    // UNS Sign (1.9.25): the signer's page. No sign-in: the long random link token is the credential.
    if ((m0 = api.match(/^\/sign\/([^/]+)(?:\/(pdf|final|code|verify|sign))?$/))) {
      if (!m0[2] && method === 'GET') return signView(env, ctx, req, m0[1]);
      if ((m0[2] === 'pdf' || m0[2] === 'final') && method === 'GET') return signPdf(env, req, m0[1], m0[2]);
      if (m0[2] === 'code' && method === 'POST') return signCode(env, req, m0[1]);
      if (m0[2] === 'verify' && method === 'POST') return signVerify(env, req, m0[1]);
      if (m0[2] === 'sign' && method === 'POST') return signSign(env, ctx, req, m0[1]);
      return noIndex(bad('Not found.', 404));
    }
    // Sign in with LinkedIn (1.9.3): public, like the password door. A Claude token can never use it.
    if (api === '/linkedin/callback') return method === 'GET' ? liCallback(env, req, url) : bad('Not found.', 404);
    if ((api === '/linkedin/signin' || api === '/linkedin/2fa') && method === 'POST') {
      if (req.headers.get('authorization')) return bad('Not allowed.', 403);
      return api === '/linkedin/signin' ? liStart(env, req, url, 'signin') : liTwoFactor(env, req);
    }
    // Sign in with Google (1.9.15): public, like the password door. A Claude token can never use it.
    if (api === '/google/callback') return method === 'GET' ? googleCallback(env, req, url) : bad('Not found.', 404);
    if (api === '/google/signin' && method === 'POST') return req.headers.get('authorization') ? bad('Not allowed.', 403) : googleStart(env, req, url);
    if (api === '/login' && method === 'POST') return login(env, req);
    if (api === '/reset' && method === 'POST') return resetWithToken(env, req);
    if (api === '/forgot' && method === 'POST') return forgot(env, req, ctx);
    let user;
    const auth = req.headers.get('authorization') || '';
    if (auth.startsWith('Bearer ')) {
      user = await claudeUser(env, auth.slice(7).trim());
      if (!user) return bad('Token not valid.', 401);
      // Claude can reach the data screens only. Never accounts, passwords, two-factor, access, flags or the developer area.
      const okPath = api === '/me' || api === '/data' || /^\/(tasks|leads|watch|radar|settings)(\/|$)/.test(api);
      if (!okPath) return bad('Claude has no access to this.', 403);
      if (method !== 'GET' && !user.can_write) return bad('This Claude token is read-only.', 403);
      if (method === 'DELETE') return bad('Claude cannot delete.', 403);
    } else {
      user = await sessionUser(env, req);
    }
    if (!user) return bad('Sign in first.', 401);
    let m;
    if (api === '/me' && method === 'GET') { const ck = user.claude ? null : await renewSession(env, req).catch(() => null); return json({ id: user.id, name: ownerOf(user), full_name: user.name, login_id: user.login_id, role: user.role, is_dev: !!user.is_dev, totp_enabled: !!user.totp_enabled, recovery_left: user.claude ? 0 : await recoveryLeft(env, user.id), ...(user.claude ? { email: null, seen_release: null } : (await env.DB.prepare('SELECT email, email2, seen_release, avatar_v, li_headline FROM users WHERE id = ?').bind(user.id).first()) || {}) }, 200, ck ? { 'set-cookie': ck } : {}); }
    if (api === '/logout' && method === 'POST') return logout(env, req);
    if (api === '/password' && method === 'POST') return changePassword(env, user, req);
    if (api === '/2fa/setup' && method === 'POST') return twofaSetup(env, user, req);
    if (api === '/2fa/enable' && method === 'POST') return twofaEnable(env, user, req);
    if (api === '/2fa/recovery' && method === 'POST') return recoveryNew(env, user, req);
    if (api === '/2fa/forget-devices' && method === 'POST') return forgetDevices(env, user);
    if (api === '/me/email' && method === 'POST') return setMyEmail(env, user, req);
    if (api === '/me/email2' && method === 'POST') return setMySecondEmail(env, user, req);
    if (api === '/me/seen' && method === 'POST') return setSeenRelease(env, user, req);
    if (api === '/me/headline' && method === 'PUT') return setMyHeadline(env, user, req);   // 1.9.32
    // 1.9.10: button keys for Save to UNS. Founders only, never Claude.
    if (api === '/save-keys' || api.startsWith('/save-keys/')) {
      if (user.claude || user.role !== 'founder') return bad('Not allowed.', 403);
      if (api === '/save-keys' && method === 'GET') return saveKeysList(env, user);
      if (api === '/save-keys' && method === 'POST') return saveKeyCreate(env, user, req);
      if ((m = api.match(/^\/save-keys\/([\w]+)$/)) && method === 'DELETE') return saveKeyRevoke(env, user, m[1]);
      return bad('Not found.', 404);
    }
    // Your own LinkedIn (1.9.3): founders and contractors. Claude never reaches these (not in its paths above).
    if (api.startsWith('/linkedin/') && user.role !== 'founder' && user.role !== 'contractor') return bad('Not allowed.', 403);
    if (api === '/linkedin/photos' && method === 'POST') return user.claude || user.role !== 'founder' ? bad('Not allowed.', 403) : json(await liPhotosRefresh(env, user.login_id));   // 1.9.49
    if (api === '/linkedin/me' && method === 'GET') return liMe(env, user);
    if (api === '/linkedin/me' && method === 'DELETE') return user.claude ? bad('Not allowed.', 403) : liDisconnect(env, ctx, 'user', user.id, user.login_id);
    if (api === '/linkedin/me/connect' && method === 'POST') return user.claude ? bad('Not allowed.', 403) : liStart(env, req, url, 'connect', { userId: user.id, ownerKind: 'user', ownerId: user.id });
    if (api === '/linkedin/me/signin' && method === 'POST') return liSigninSwitch(env, user, req);
    // Contractor and client accounts can sign in and manage their own login, but see no founder data until their own screens exist.
    if (user.role !== 'founder') return bad('This account has no access to the founders app yet.', 403);
    if (api === '/data' && method === 'GET') return allData(env, user);
    if (api === '/avatar/capture' && method === 'POST') return avatarCapture(env, user, req);
    if ((m = api.match(/^\/avatar\/(lead|watch|user|client)\/([\w]+)$/))) {
      if (method === 'GET') return avatarGet(env, m[1], m[2]);
      if (method === 'PUT') return avatarPut(env, user, m[1], m[2], req);
      if (method === 'DELETE') return avatarDelete(env, user, m[1], m[2]);
    }
    if ((m = api.match(/^\/avatar\/(lead|watch)\/([\w]+)\/fetch$/)) && method === 'POST') return avatarFetch(env, user, m[1], m[2]);
    if (api === '/clients' && method === 'GET') return clientsAll(env);
    if (api === '/clients' && method === 'POST') return clientCreate(env, user, req);
    if ((m = api.match(/^\/clients\/([\w]+)$/)) && method === 'PATCH') return clientUpdate(env, user, m[1], req);
    if ((m = api.match(/^\/clients\/([\w]+)\/touch$/)) && method === 'POST') return clientTouch(env, user, m[1], req);
    if ((m = api.match(/^\/clients\/([\w]+)\/audience$/)) && method === 'POST') return audienceSave(env, user, m[1], req);   // 1.9.47
    if ((m = api.match(/^\/clients\/([\w]+)\/audience$/)) && method === 'DELETE') return audienceDelete(env, user, m[1]);
    if ((m = api.match(/^\/clients\/([\w]+)\/signin$/)) && method === 'POST') return clientSigninCreate(env, user, m[1], req);
    if ((m = api.match(/^\/clients\/([\w]+)\/signin\/off$/)) && method === 'POST') return clientSigninOff(env, user, m[1]);
    if ((m = api.match(/^\/clients\/([\w]+)\/signin\/link$/)) && method === 'POST') return clientSigninLink(env, user, m[1]);
    if (api === '/linkedin/clients' && method === 'GET') return liClients(env);
    if ((m = api.match(/^\/linkedin\/clients\/([\w]+)\/connect$/)) && method === 'POST') return liClientStart(env, user, req, url, m[1]);
    if ((m = api.match(/^\/linkedin\/clients\/([\w]+)$/)) && method === 'DELETE') return liDisconnect(env, ctx, 'client', m[1], user.login_id);
    if (api === '/delivery' && method === 'GET') return deliveryAll(env);
    if (api === '/posts' && method === 'POST') return postCreate(env, user, req);
    if (api === '/pillars' && method === 'GET') return pillarsView(env, user, url);
    if (api === '/pillars' && method === 'POST') return pillarCreate(env, user, req);
    if ((m = api.match(/^\/pillars\/([\w]+)$/))) {
      if (method === 'PATCH') return pillarUpdate(env, user, m[1], req);
      if (method === 'DELETE') return pillarDelete(env, user, m[1]);
    }
    // 1.9.12: Inspiration (founders only: this is past the founders check)
    if (api === '/inspiration' && method === 'GET') return inspList(env);
    if (api === '/inspiration/people' && method === 'POST') return inspPerson(env, user, req);
    if ((m = api.match(/^\/inspiration\/([\w]+)$/))) {
      if (method === 'PATCH') return inspEdit(env, user, m[1], req);
      if (method === 'DELETE') return inspDelete(env, user, m[1]);
    }
    if ((m = api.match(/^\/inspiration\/([\w]+)\/use$/)) && method === 'POST') return inspUse(env, user, m[1], req);
    if ((m = api.match(/^\/inspiration\/([\w]+)\/files\/([\w]+)$/)) && method === 'GET') return inspFile(env, m[1], m[2]);
    if (api === '/posts/log' && method === 'POST') return postLog(env, user, req);
    if (api === '/posts/log-file' && method === 'POST') return postLogFile(env, user, req);
    if (api === '/posts/stats-file' && method === 'POST') return postsStatsFile(env, user, req);   // 1.9.27
    if ((m = api.match(/^\/posts\/([\w]+)\/stats\/file$/)) && method === 'POST') return postStatsFile(env, user, m[1], req);
    if ((m = api.match(/^\/posts\/([\w]+)\/files$/)) && method === 'POST') return fileUpload(env, user, m[1], req);
    if ((m = api.match(/^\/posts\/([\w]+)\/files\/([\w]+)$/))) {
      if (method === 'GET') return fileGet(env, req, m[1], m[2]);
      if (method === 'DELETE') return fileDelete(env, user, m[1], m[2]);
      if (method === 'PATCH') return fileMove(env, m[1], m[2], req);
    }
    if ((m = api.match(/^\/posts\/([\w]+)$/))) {
      if (method === 'GET') return postGet(env, m[1]);
      if (method === 'PATCH') return postUpdate(env, user, ctx, m[1], req);
      if (method === 'DELETE') return postDelete(env, user, m[1], url);
    }
    if ((m = api.match(/^\/posts\/([\w]+)\/compare$/)) && method === 'GET') return postCompare(env, m[1], url);
    if ((m = api.match(/^\/posts\/([\w]+)\/link$/)) && method === 'POST') return postLinkCreate(env, user, m[1], url.origin);
    if ((m = api.match(/^\/posts\/([\w]+)\/link\/email$/)) && method === 'POST') return postLinkEmail(env, user, m[1], req);
    if ((m = api.match(/^\/posts\/([\w]+)\/link\/revoke$/)) && method === 'POST') return postLinkRevoke(env, user, m[1]);
    if ((m = api.match(/^\/posts\/([\w]+)\/comments$/)) && method === 'POST') return postCommentCreate(env, user, m[1], req);
    if ((m = api.match(/^\/posts\/([\w]+)\/comments\/([\w]+)$/)) && method === 'PATCH') return postCommentUpdate(env, m[1], m[2], req);
    if ((m = api.match(/^\/posts\/([\w]+)\/approve$/)) && method === 'POST') return postApprove(env, user, m[1], req);
    if ((m = api.match(/^\/posts\/([\w]+)\/stats$/)) && method === 'PUT') return postStatsSave(env, user, m[1], req);
    if ((m = api.match(/^\/posts\/([\w]+)\/takeaway$/)) && method === 'PUT') return postTakeaway(env, user, m[1], req);
    if ((m = api.match(/^\/posts\/([\w]+)\/publish$/))) {
      if (method === 'GET') return publishInfo(env, user, m[1]);
      if (method === 'POST') return postPublish(env, user, ctx, m[1], req);
    }
    if ((m = api.match(/^\/posts\/([\w]+)\/comment-plan$/)) && method === 'PUT') return commentPlanSave(env, user, m[1], req);
    if ((m = api.match(/^\/posts\/([\w]+)\/comment-plan\/([\w]+)\/done$/)) && method === 'POST') return commentDone(env, user, m[1], m[2], req);
    if ((m = api.match(/^\/clients\/([\w]+)\/reports$/))) {
      if (method === 'GET') return reportsList(env, m[1]);
      if (method === 'POST') return reportUpload(env, user, m[1], req);
    }
    if ((m = api.match(/^\/clients\/([\w]+)\/reports\/([\w]+)$/))) {
      if (method === 'PATCH') return reportEdit(env, user, m[1], m[2], req);
      if (method === 'DELETE') return reportDelete(env, user, m[1], m[2]);
    }
    if ((m = api.match(/^\/clients\/([\w]+)\/reports\/([\w]+)\/file$/))) {
      if (method === 'GET') return reportFileFounder(env, m[1], m[2]);
      if (method === 'PUT') return reportReplace(env, user, m[1], m[2], req);
    }
    // 1.9.28: approval items for this client
    if ((m = api.match(/^\/clients\/([\w]+)\/items$/))) {
      if (method === 'GET') return itemsList(env, m[1]);
      if (method === 'POST') return itemCreate(env, user, m[1], req);
    }
    if ((m = api.match(/^\/clients\/([\w]+)\/items\/([^/]+)$/))) {
      if (method === 'GET') return itemGet(env, m[1], m[2]);
      if (method === 'PUT') return itemEdit(env, user, m[1], m[2], req);
      if (method === 'DELETE') return itemDelete(env, user, m[1], m[2]);
    }
    if ((m = api.match(/^\/clients\/([\w]+)\/items\/([^/]+)\/(send|comments|files|email)$/)) && method === 'POST') {
      if (m[3] === 'email') return itemEmail(env, user, m[1], m[2], req);
      if (m[3] === 'send') return itemSend(env, user, m[1], m[2], req);
      if (m[3] === 'comments') return itemTeamComment(env, user, m[1], m[2], req);
      return itemFileUpload(env, user, m[1], m[2], req);
    }
    if ((m = api.match(/^\/clients\/([\w]+)\/items\/([^/]+)\/share$/)) && method === 'GET') return itemShare(env, user, m[1], m[2], req);
    if ((m = api.match(/^\/clients\/([\w]+)\/items\/([^/]+)\/files\/([^/]+)$/)) && method === 'GET') return itemFileGet(env, req, m[1], m[2], m[3]);
    if ((m = api.match(/^\/clients\/([\w]+)\/door$/))) {
      if (method === 'POST') return doorCreate(env, user, m[1], url.origin);
      if (method === 'DELETE') return doorRevoke(env, user, m[1]);
    }
    // UNS Sign (1.9.25): agreements to sign. Founders only (past the founders check), never a Claude token.
    if (api === '/sign-docs' && method === 'GET') return signDocsList(env, ctx);
    if (api === '/sign-docs' && method === 'POST') return signDocCreate(env, user, req);
    if ((m = api.match(/^\/sign-docs\/([\w]+)$/)) && method === 'DELETE') return signDocDelete(env, user, m[1]);
    if ((m = api.match(/^\/sign-docs\/([\w]+)\/(pdf|final)$/)) && method === 'GET') return signDocFile(env, m[1], m[2]);
    if ((m = api.match(/^\/sign-docs\/([\w]+)\/void$/)) && method === 'POST') return signDocVoid(env, user, m[1]);
    if ((m = api.match(/^\/sign-docs\/([\w]+)\/signers$/)) && method === 'POST') return signerAdd(env, user, m[1], req);
    if ((m = api.match(/^\/sign-docs\/([\w]+)\/signers\/([\w]+)$/)) && method === 'DELETE') return signerRemove(env, user, m[1], m[2]);
    if ((m = api.match(/^\/sign-docs\/([\w]+)\/signers\/([\w]+)\/link$/)) && method === 'POST') return signerLink(env, user, m[1], m[2], url.origin);
    if ((m = api.match(/^\/sign-docs\/([\w]+)\/signers\/([\w]+)\/revoke$/)) && method === 'POST') return signerRevoke(env, user, m[1], m[2]);
    if (api === '/templates' && method === 'POST') return templateCreate(env, user, req);
    if ((m = api.match(/^\/templates\/([\w]+)$/))) {
      if (method === 'PATCH') return templateUpdate(env, user, m[1], req);
      if (method === 'DELETE') return templateDelete(env, user, m[1]);
    }
    // 1.9.48: the team's mention list. Founders only, never a Claude token (past both checks).
    if (api === '/mentions' && method === 'GET') return mentionList(env);
    if (api === '/mentions' && method === 'POST') return mentionCreate(env, user, req);
    if ((m = api.match(/^\/mentions\/([\w]+)$/)) && method === 'DELETE') return mentionDelete(env, user, m[1]);
    if (api === '/inbox' && method === 'POST') return inboxCreate(env, user, req);
    if (api === '/inbox/read-all' && method === 'POST') return inboxReadAll(env);
    if ((m = api.match(/^\/inbox\/([\w]+)$/))) {
      if (method === 'PATCH') return inboxUpdate(env, m[1], req);
      if (method === 'DELETE') return inboxDelete(env, user, m[1]);
    }
    if (api === '/audits' && method === 'POST') return auditCreate(env, user, req);
    if ((m = api.match(/^\/audits\/([\w]+)\/log$/)) && method === 'POST') return auditLog(env, user, m[1]);
    if ((m = api.match(/^\/audits\/([\w]+)$/)) && method === 'DELETE') return auditDelete(env, user, m[1]);
    if (api === '/audit-intakes' || api.startsWith('/audit-intakes/')) {   // 1.9.36: founders only, Claude never
      if (user.claude || user.role !== 'founder') return bad('Not allowed.', 403);
      if (api === '/audit-intakes' && method === 'GET') return intakesList(env, req);
      if (api === '/audit-intakes' && method === 'POST') return intakeCreate(env, user, req);
      if ((m = api.match(/^\/audit-intakes\/([\w]+)$/))) {
        if (method === 'GET') return intakeGet(env, req, m[1]);
        if (method === 'DELETE') return intakeDelete(env, user, m[1]);
      }
      return bad('Not found.', 404);
    }
    if (api === '/feedback' || api.startsWith('/feedback/') || api === '/feedback-settings') {   // 1.9.39: founders only, Claude never
      if (user.claude || user.role !== 'founder') return bad('Not allowed.', 403);
      if (api === '/feedback' && method === 'GET') return fbList(env, user, req);
      if (api === '/feedback' && method === 'POST') return fbCreate(env, user, req);
      if (api === '/feedback-settings' && method === 'PUT') return fbSaveSettings(env, user, req);
      if ((m = api.match(/^\/feedback\/([\w]+)$/))) {
        if (method === 'PATCH') return fbPatch(env, user, req, m[1]);
        if (method === 'DELETE') return fbDelete(env, user, m[1]);
      }
      return bad('Not found.', 404);
    }
    if (api === '/audit-docs' || api.startsWith('/audit-docs/')) {   // 1.9.35: founders only, Claude never
      if (user.claude || user.role !== 'founder') return bad('Not allowed.', 403);
      if (api === '/audit-docs' && method === 'GET') return auditDocsList(env, req);
      if (api === '/audit-docs' && method === 'POST') return auditDocCreate(env, user, req);
      if ((m = api.match(/^\/audit-docs\/([\w]+)$/))) {
        if (method === 'GET') return auditDocGet(env, req, m[1]);
        if (method === 'PUT') return auditDocUpdate(env, user, req, m[1]);
        if (method === 'DELETE') return auditDocDelete(env, user, m[1]);
      }
      if ((m = api.match(/^\/audit-docs\/([\w]+)\/pdf$/)) && method === 'GET') return auditDocPdf(env, m[1]);
      if ((m = api.match(/^\/audit-docs\/([\w]+)\/log$/)) && method === 'POST') return auditDocLog(env, user, m[1]);
      return bad('Not found.', 404);
    }
    if (api === '/billing' || api.startsWith('/billing/')) {   // 1.9.36: founders only, Claude never
      if (user.claude || user.role !== 'founder') return bad('Not allowed.', 403);
      if (api === '/billing' && method === 'GET') return billingOverview(env, req);
      if ((m = api.match(/^\/billing\/plans\/([\w]+)$/))) {
        if (method === 'PUT') return planSave(env, user, m[1], req);
        if (method === 'DELETE') return planDelete(env, user, m[1]);
      }
      if (api === '/billing/invoices' && method === 'POST') return invoiceCreate(env, user, req);
      if ((m = api.match(/^\/billing\/invoices\/([\w]+)$/))) {
        if (method === 'GET') return invoiceGet(env, req, m[1]);
        if (method === 'PUT') return invoiceUpdate(env, user, req, m[1]);
        if (method === 'DELETE') return invoiceDelete(env, user, m[1]);
      }
      if ((m = api.match(/^\/billing\/invoices\/([\w]+)\/(send|void|pdf|payments)$/))) {
        if (m[2] === 'send' && method === 'POST') return invoiceSend(env, user, req, m[1]);
        if (m[2] === 'void' && method === 'POST') return invoiceVoid(env, user, req, m[1]);
        if (m[2] === 'pdf' && method === 'GET') return invoicePdf(env, m[1]);
        if (m[2] === 'payments' && method === 'POST') return paymentAdd(env, user, req, m[1]);
      }
      if ((m = api.match(/^\/billing\/invoices\/([\w]+)\/payments\/([\w]+)$/)) && method === 'DELETE') return paymentDelete(env, user, req, m[1], m[2]);
      if (api === '/billing/expenses' && method === 'GET') return expensesList(env, req);
      if (api === '/billing/expenses' && method === 'POST') return expenseAdd(env, user, req);
      if ((m = api.match(/^\/billing\/expenses\/([\w]+)$/)) && method === 'DELETE') return expenseDelete(env, user, m[1]);
      return bad('Not found.', 404);
    }
    if (api === '/analytics' && method === 'GET') return analyticsAll(env, url);
    if (api === '/calendar' && method === 'GET') return calendarAll(env, url);
    if (api === '/calendar' && method === 'POST') return calendarCreate(env, user, req);
    if ((m = api.match(/^\/calendar\/([\w]+)$/))) {
      if (method === 'PATCH') return calendarUpdate(env, user, m[1], req);
      if (method === 'DELETE') return calendarDelete(env, user, m[1]);
    }
    if (api === '/intake' && method === 'GET') return intakeAll(env);
    if (api === '/intake/forms' && method === 'POST') return intakeFormCreate(env, user, req);
    if ((m = api.match(/^\/intake\/forms\/([\w]+)$/))) {
      if (method === 'PATCH') return intakeFormUpdate(env, user, m[1], req);
      if (method === 'DELETE') return intakeFormDelete(env, user, m[1]);
    }
    if ((m = api.match(/^\/intake\/forms\/([\w]+)\/responses$/)) && method === 'POST') return intakeRespCreate(env, user, m[1], req);
    if ((m = api.match(/^\/intake\/responses\/([\w]+)$/)) && method === 'DELETE') return intakeRespDelete(env, user, m[1]);
    if (api === '/tasks' && method === 'POST') return taskCreate(env, user, req);
    if ((m = api.match(/^\/tasks\/([\w]+)$/))) {
      if (method === 'PATCH') return taskUpdate(env, user, m[1], req);
      if (method === 'DELETE') return taskDelete(env, user, m[1]);
    }
    if (api === '/leads' && method === 'POST') return leadCreate(env, user, req);
    if ((m = api.match(/^\/leads\/([\w]+)$/)) && method === 'PATCH') return leadUpdate(env, user, m[1], req);
    if ((m = api.match(/^\/leads\/([\w]+)\/event$/)) && method === 'POST') return leadEvent(env, user, m[1], req);
    if ((m = api.match(/^\/leads\/([\w]+)\/engage$/)) && method === 'POST') return leadEngage(env, user, m[1], req);
    if (api === '/watch' && method === 'POST') return watchAdd(env, user, req);
    if ((m = api.match(/^\/watch\/([\w]+)$/)) && method === 'PATCH') return watchUpdate(env, user, m[1], req);
    if ((m = api.match(/^\/watch\/([\w]+)\/comment$/))) {
      if (method === 'POST') return watchComment(env, user, m[1], req);
      if (method === 'DELETE') return watchUncomment(env, user, m[1]);
    }
    if ((m = api.match(/^\/watch\/([\w]+)\/promote$/)) && method === 'POST') return watchPromote(env, user, m[1], req);
    if ((m = api.match(/^\/settings\/(\w+)$/)) && method === 'POST') return setSetting(env, user, m[1], req);
    if (api === '/admin/claude-token' && method === 'POST') return claudeIssue(env, user, req);
    if (api === '/admin/claude-token/revoke' && method === 'POST') return claudeRevoke(env, user);
    if (api === '/radar' && method === 'POST') return radarCreate(env, user, req);
    if ((m = api.match(/^\/radar\/([\w]+)$/)) && method === 'PATCH') return radarUpdate(env, user, m[1], req);
    if (api === '/dev' && method === 'GET') return devInfo(env, user);
    if (api === '/admin/build' && method === 'GET') return buildInfo(env, user);
    if (api === '/admin/notes' && method === 'POST') return noteCreate(env, user, req);
    if ((m = api.match(/^\/admin\/notes\/(\w+)$/))) {
      if (method === 'PATCH') return noteUpdate(env, user, m[1], req);
      if (method === 'DELETE') return noteDelete(env, user, m[1]);
    }
    if ((m = api.match(/^\/flags\/(\w+)$/)) && method === 'POST') return setFlag(env, user, m[1], req);
    if (api === '/admin/reset-link' && method === 'POST') return adminResetLink(env, user, req);
    if (api === '/admin/user-email' && method === 'POST') return adminSetEmail(env, user, req);
    if (api === '/admin/mail-test' && method === 'POST') return adminMailTest(env, user);
    if (api === '/admin/users' && method === 'GET') return adminUsers(env, user);
    if (api === '/admin/users' && method === 'POST') return adminCreateUser(env, user, req);
    if ((m = api.match(/^\/admin\/users\/(\w+)\/active$/)) && method === 'POST') return adminSetActive(env, user, m[1], req);
    if (api === '/admin/revoke' && method === 'POST') return revokeSessions(env, user, req);
    return bad('Not found.', 404);
  }

  // The client door page. The token stays after the #, so the page address is always just /app/c/.
  if (p === '/app/c' || p.startsWith('/app/c/')) {
    if (method !== 'GET' || (p !== '/app/c' && p !== '/app/c/')) return noIndex(withSec(new Response('Not found', { status: 404 })));
    const res = await env.ASSETS.fetch(new Request(new URL('/app/door.html', url.origin), req));
    return noIndex(withSec(new Response(res.body, res)));
  }
  // The client approval page. Same page for every token, the data comes from the API. Bad shapes are not found.
  if (p === '/app/r' || p.startsWith('/app/r/')) {
    const tk = p.slice('/app/r/'.length);
    if (method !== 'GET' || !isLinkToken(tk)) return noIndex(withSec(new Response('Not found', { status: 404 })));
    const res = await env.ASSETS.fetch(new Request(new URL('/app/review.html', url.origin), req));
    return noIndex(withSec(new Response(res.body, res)));
  }
  // Audit intake page (1.9.36). The page is the same for every link; it only opens for a link that exists.
  if (p === '/app/i' || p.startsWith('/app/i/')) {
    const tk = p.slice('/app/i/'.length);
    if (method !== 'GET' || !isIntakeToken(tk) || !(await env.DB.prepare('SELECT 1 AS x FROM audit_intakes WHERE token = ?').bind(tk).first())) return noIndex(withSec(new Response('Not found', { status: 404 })));
    const res = await env.ASSETS.fetch(new Request(new URL('/app/intake-link.html', url.origin), req));
    return noIndex(withSec(new Response(res.body, res)));
  }
  // Feedback page (1.9.39). Same idea as the intake page: the same page for every link, it only opens for a link that exists.
  if (p === '/app/f' || p.startsWith('/app/f/')) {
    const tk = p.slice('/app/f/'.length);
    if (method !== 'GET' || !isFeedbackToken(tk) || !(await env.DB.prepare('SELECT 1 AS x FROM audit_feedback WHERE token = ?').bind(tk).first())) return noIndex(withSec(new Response('Not found', { status: 404 })));
    const res = await env.ASSETS.fetch(new Request(new URL('/app/feedback-link.html', url.origin), req));
    return noIndex(withSec(new Response(res.body, res)));
  }
  // Audit PDF link (1.9.35). The long link is the only credential. Bad shapes and removed audits are not found.
  if (p === '/app/a' || p.startsWith('/app/a/')) {
    if (method !== 'GET') return noIndex(withSec(new Response('Not found', { status: 404 })));
    return auditDocPublic(env, p.slice('/app/a/'.length));
  }
  // Invoice PDF link (1.9.36). The long link is the only credential. Drafts, void invoices and bad shapes are not found.
  if (p === '/app/v' || p.startsWith('/app/v/')) {
    if (method !== 'GET') return noIndex(withSec(new Response('Not found', { status: 404 })));
    return invoicePublic(env, p.slice('/app/v/'.length));
  }
  // UNS Sign page (1.9.25). Same page for every token, the data comes from the API. Bad shapes are not found.
  if (p === '/app/s' || p.startsWith('/app/s/')) {
    const tk = p.slice('/app/s/'.length);
    if (method !== 'GET' || !isSignToken(tk)) return noIndex(withSec(new Response('Not found', { status: 404 })));
    const res = await env.ASSETS.fetch(new Request(new URL('/app/sign.html', url.origin), req));
    return noIndex(withSec(new Response(res.body, res)));
  }
  // Pages and scripts: only the sign-in files are public. Everything else needs a session.
  const path = (p === '/app') ? '/app/index.html' : p;
  if (method !== 'GET' && method !== 'HEAD') return withSec(new Response('Method not allowed', { status: 405 }));
  if (path === '/app/login.html') {
    // Already signed in: skip the sign-in page, so the back gesture never shows a login screen.
    if (await sessionUser(env, req)) return withSec(Response.redirect(url.origin + '/app/', 302));
  }
  if (!PUBLIC_PAGES.has(path)) {
    const user = await sessionUser(env, req);
    if (!user) return withSec(Response.redirect(url.origin + '/app/login.html', 302));
  }
  const file = (path === '/app' || path === '/app/') ? '/app/index.html' : path;
  const assetReq = new Request(new URL(file, url.origin), req);
  const res = await env.ASSETS.fetch(assetReq);
  const out = withSec(res);
  // Scripts and styles are app code, not data: the browser may keep them, but must check they are current (cheap 304).
  if (/^\/app\/(js\/[\w.]+\.js|app\.css|early\.js|eye\.js)$/.test(file) && (res.status === 200 || res.status === 304)) out.headers.set('cache-control', 'private, no-cache');
  if (/^\/app\/vendor\/pdfjs\/pdf(\.worker)?\.min\.mjs$/.test(file) && res.status === 200) { out.headers.set('cache-control', 'public, max-age=604800'); out.headers.set('content-type', 'text/javascript'); }
  return out;
}

// ---------- cron ----------
async function health(env) {
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE active = 1').first();
  const ok = r && r.n > 0;
  await env.DB.prepare(`INSERT INTO integrations(key,last_run_at,last_error) VALUES ('health',?,?)
    ON CONFLICT(key) DO UPDATE SET last_run_at=excluded.last_run_at, last_error=excluded.last_error`)
    .bind(nowIso(), ok ? null : 'no active users').run();
  return ok;
}

// Slow network stage 3: a save with an x-uns-key is done once, however often the phone sends it.
// Only signed-in people (not Claude tokens, not the client door). The first request claims the key (status 0),
// then stores its answer; a repeat gets that answer back with x-uns-replay: 1 and changes nothing.
const IDEM_KEY = /^[A-Za-z0-9_-]{16,64}$/;
const IDEM_SKIP = /^\/app\/api\/(login|logout|reset|forgot|password|2fa|linkedin|google|save|door|admin)(\/|$)/;   // sign-in and account routes set cookies or secrets: never replayed
const IDEM_STALE_MS = 60000, IDEM_BODY_MAX = 20000;
async function withIdem(req, env, run, again) {
  const m = req.method, k = req.headers.get('x-uns-key');
  if (m === 'GET' || m === 'HEAD' || k === null) return run();
  const path = new URL(req.url).pathname;
  if (!path.startsWith('/app/api/') || req.headers.get('authorization') || IDEM_SKIP.test(path)) return run();
  if (!/json/i.test(req.headers.get('content-type') || '') || Number(req.headers.get('content-length') || 0) > 100000) return run();   // uploads and odd bodies are never read for a key
  if (!IDEM_KEY.test(k)) return bad('Bad key.', 400);
  const user = await sessionUser(env, req);
  if (!user) return run();
  const sig = await sha256hex(m + ' ' + path + ' ' + await req.clone().text());
  const claim = await env.DB.prepare('INSERT OR IGNORE INTO idem(user_id, key, sig, status, created) VALUES (?, ?, ?, 0, ?)').bind(user.id, k, sig, nowIso()).run();
  if (!claim.meta || !claim.meta.changes) {
    const row = await env.DB.prepare('SELECT sig, status, body, created FROM idem WHERE user_id = ? AND key = ?').bind(user.id, k).first();
    if (!row) return again ? bad('Try again.', 425) : withIdem(req, env, run, true);
    if (row.status === 0) {
      if (!again && Date.parse(row.created) < Date.now() - IDEM_STALE_MS) {   // the Worker stopped before it answered: take the key over
        await env.DB.prepare('DELETE FROM idem WHERE user_id = ? AND key = ? AND status = 0').bind(user.id, k).run();
        return withIdem(req, env, run, true);
      }
      return json({ error: 'Still saving. Try again in a moment.' }, 425, { 'retry-after': '3' });
    }
    if (row.sig !== sig) return bad('That key was used for a different request.', 409);
    return json(JSON.parse(row.body || '{}'), row.status, { 'x-uns-replay': '1' });
  }
  let res;
  try { res = await run(); }
  catch (e) { await env.DB.prepare('DELETE FROM idem WHERE user_id = ? AND key = ?').bind(user.id, k).run().catch(() => {}); throw e; }
  if (res.status >= 500) { await env.DB.prepare('DELETE FROM idem WHERE user_id = ? AND key = ?').bind(user.id, k).run().catch(() => {}); return res; }
  let text = await res.clone().text();
  if (text.length > IDEM_BODY_MAX) text = '{"ok":true}';
  try { JSON.parse(text); } catch { text = '{"ok":true}'; }
  await env.DB.prepare('UPDATE idem SET status = ?, body = ? WHERE user_id = ? AND key = ?').bind(res.status, text, user.id, k).run();
  return res;
}

/* Slow-network Stage 4: the daily list reads carry a tag of their content. A repeat read that presents the same tag gets an empty 304 instead
   of the whole list. Only these exact GET paths; the tag is a hash of the answer, so it only ever matches the same person's same content. */
const ETAG_PATHS = /^\/app\/api\/(me|data|clients|delivery|calendar|pillars|inspiration|intake|analytics)$/;
async function withEtag(req, run) {
  const res = await run();
  if (req.method !== 'GET' || res.status !== 200 || !ETAG_PATHS.test(new URL(req.url).pathname)) return res;
  const buf = await res.clone().arrayBuffer();
  const d = await crypto.subtle.digest('SHA-256', buf);
  const tag = 'W/"' + [...new Uint8Array(d)].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('') + '"';
  const sent = (req.headers.get('if-none-match') || '').split(',').map((x) => x.trim());
  const out = sent.includes(tag) ? new Response(null, { status: 304, headers: res.headers }) : new Response(buf, { status: 200, headers: res.headers });
  out.headers.set('etag', tag);
  if (out.status === 304) { out.headers.delete('content-length'); out.headers.delete('content-type'); }
  return out;
}

export default {
  async fetch(req, env, ctx) {
    try { return await withEtag(req, () => withIdem(req, env, () => route(req, env, ctx))); }
    catch (e) {
      if (e instanceof HttpError) return bad(e.message, e.status);
      console.error('App error', redactPath(new URL(req.url).pathname), e && e.stack || e);   // shows in the Worker logs and in the local dev log
      ctx.waitUntil(notify(env, 'errors', `App error on ${new URL(req.url).pathname}: ${String(e && e.message || e).slice(0, 200)}`));
      return bad('Something broke. The team was alerted.', 500);
    }
  },
  async scheduled(event, env, ctx) {
    if (event.cron === '*/5 * * * *') {   // 1.9.5: comment reminders only
      try { await commentsTick(env); } catch (e) { await notify(env, 'errors', `Comment reminders error: ${String(e && e.message || e).slice(0, 200)}`); }
      try { await numbersTick(env); } catch (e) { await notify(env, 'errors', `Numbers reminders error: ${String(e && e.message || e).slice(0, 200)}`); }
      try { await publishTick(env, ctx); } catch (e) { await notify(env, 'errors', `Scheduled posting error: ${String(e && e.message || e).slice(0, 200)}`); }
      return;
    }
    // 1.9.23: trap IP data is kept 14 days at most. Its own try, so a failed health check never keeps old IP data.
    try { await env.DB.prepare('DELETE FROM trap_hits WHERE ts < ?').bind(new Date(Date.now() - KEEP_DAYS * 864e5).toISOString()).run(); }
    catch (e) { await notify(env, 'errors', `Trap log clean-up error: ${String(e && e.message || e).slice(0, 200)}`); }
    try { await env.DB.prepare('DELETE FROM idem WHERE created < ?').bind(new Date(Date.now() - 3 * 864e5).toISOString()).run(); }
    catch (e) { await notify(env, 'errors', `Save-key clean-up error: ${String(e && e.message || e).slice(0, 200)}`); }
    if (event.cron === '30 3 * * *') {   // 1.9.49: the latest LinkedIn photo of everyone connected, once a day
      try { await liPhotosRefresh(env, 'daily'); } catch (e) { await notify(env, 'errors', `LinkedIn photo refresh error: ${String(e && e.message || e).slice(0, 200)}`); }
    }
    try {
      const ok = await health(env);
      if (!ok) { await notify(env, 'errors', 'Health check failed: no active users found.'); return; }
      if (event.cron === '0 4 * * 1') await notify(env, 'alerts', 'Monday check: the app is healthy.');
      await env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(nowIso()).run();
      await env.DB.prepare('DELETE FROM trusted_devices WHERE expires_at < ?').bind(nowIso()).run();
      await env.DB.prepare('DELETE FROM linkedin_states WHERE expires_at < ?').bind(nowIso()).run();
      await env.DB.prepare('DELETE FROM linkedin_tickets WHERE expires_at < ?').bind(nowIso()).run();
      await env.DB.prepare('DELETE FROM claude_tokens WHERE expires_at < ?').bind(new Date(Date.now() - 864e5).toISOString()).run();
    } catch (e) {
      await notify(env, 'errors', `Health check error: ${String(e && e.message || e).slice(0, 200)}`);
    }
  }
};
