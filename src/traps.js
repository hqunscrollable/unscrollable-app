// 1.9.23 Trap layer. Fake copies of the files and pages that scanners look for first.
// Defence only: every answer is static fake text, nothing runs on the visitor's side, and nothing real is ever read here.
// The only settings read are the four canary values below (fake keys from canarytokens.org that Tabish sets himself).
// What to do when a trap fires: docs/SECURITY_RUNBOOK.md.

export const ALERT_TO = 'hq.unscrollable@gmail.com';
export const ALERT_WINDOW_MS = 3600e3;   // one alert per address per hour
export const IP_LOG_CAP = 60;            // rows logged per address per hour, so one address cannot fill the database
export const ALL_LOG_CAP = 500;          // rows logged per hour from everyone together (at most about 170k rows in 14 days)
export const ALL_ALERT_CAP = 10;         // alert emails per hour from everyone together (a scan from many addresses)
export const DAY_ALERT_CAP = 40;         // alert emails per 24 hours. Resend's free plan sends about 100 a day, shared with password reset mail
export const KEEP_DAYS = 14;             // the daily cron deletes older rows

// The paths in wrangler.toml routes and in the runbook. '*' means anything below.
export const TRAP_PATHS = ['/.env', '/.env.bak', '/.env.backup', '/.git/config', '/wp-login.php', '/wp-admin/*', '/phpmyadmin/*', '/admin.php', '/config/aws_credentials', '/server-status', '/backup.sql'];

const EXACT = {
  '/.env': 'env', '/.env.bak': 'env', '/.env.backup': 'env', '/.git/config': 'git', '/wp-login.php': 'wp-login',
  '/admin.php': 'admin-php', '/config/aws_credentials': 'aws', '/server-status': 'server-status', '/backup.sql': 'backup-sql'
};

// What each trap means, in plain words (the alert email and the runbook use the same names).
export const TRAP_INFO = {
  'env': 'Someone looked for a leaked settings file (.env). Usually an automatic scanner hunting for keys.',
  'git': 'Someone looked for the source code history (.git/config). A scanner hoping the code was published by mistake.',
  'wp-login': 'Someone tried the WordPress login. We do not run WordPress: a bot guessing passwords.',
  'wp-admin': 'Someone tried the WordPress admin. We do not run WordPress: a bot.',
  'phpmyadmin': 'Someone looked for a database admin page (phpMyAdmin). A scanner hunting for an open database.',
  'admin-php': 'Someone looked for a generic admin page (admin.php). A scanner.',
  'aws': 'Someone looked for cloud keys (config/aws_credentials). A scanner hunting for keys to rent servers with.',
  'server-status': 'Someone looked for the web server status page. A scanner mapping the server.',
  'backup-sql': 'Someone looked for a database backup (backup.sql). A scanner hunting for user data.'
};

// The trap name for a path, or null. Decoded, doubled slashes and trailing slashes folded, any case.
export function trapFor(pathname) {
  if (typeof pathname !== 'string' || !pathname) return null;
  let p;
  try { p = decodeURIComponent(pathname); } catch { return null; }
  p = p.replace(/\/{2,}/g, '/').replace(/\/+$/, '').toLowerCase();
  if (Object.prototype.hasOwnProperty.call(EXACT, p)) return EXACT[p];
  if (p === '/wp-admin' || p.startsWith('/wp-admin/')) return 'wp-admin';
  if (p === '/phpmyadmin' || p.startsWith('/phpmyadmin/')) return 'phpmyadmin';
  return null;
}

// A canary value from its own setting, or the placeholder. Anything that does not look like a key is ignored.
const SAFE = /^[A-Za-z0-9/+=_-]{1,128}$/;
const canary = (env, key, fallback) => { const v = env && env[key]; return typeof v === 'string' && SAFE.test(v) ? v : fallback; };

const page = (title, inner) => '<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>' + title + '</title></head>\n<body>\n' + inner + '\n</body></html>\n';
const loginForm = (action, user, pass, extra = '') => '<form name="loginform" method="post" action="' + action + '">\n<p><label>Username<br><input type="text" name="' + user + '" size="20"></label></p>\n<p><label>Password<br><input type="password" name="' + pass + '" size="20"></label></p>\n' + extra + '<p><input type="submit" value="Log In"></p>\n</form>';
const TEXT = 'text/plain; charset=utf-8', HTML = 'text/html; charset=utf-8';

// The fake answer for a trap: { status, headers, body }. A login try (POST) always gets "incorrect"; what was typed is never read.
export function trapResponse(name, env, method = 'GET') {
  const tried = method === 'POST';
  const wrong = tried ? '<div id="login_error"><strong>Error:</strong> The password you entered is incorrect.</div>\n' : '';
  switch (name) {
    case 'env': return { status: 200, headers: { 'content-type': TEXT }, body: [
      'APP_NAME=unscrollable', 'APP_ENV=production', 'APP_DEBUG=false', 'APP_URL=https://unscrollable.studio', '',
      'DB_CONNECTION=mysql', 'DB_HOST=127.0.0.1', 'DB_PORT=3306', 'DB_DATABASE=uns_prod', 'DB_USERNAME=uns_app', 'DB_PASSWORD=changeme', '',
      'AWS_ACCESS_KEY_ID=' + canary(env, 'TRAP_CANARY_ENV_ID', 'CANARY_PLACEHOLDER_4_ID'),
      'AWS_SECRET_ACCESS_KEY=' + canary(env, 'TRAP_CANARY_ENV_SECRET', 'CANARY_PLACEHOLDER_4_SECRET'),
      'AWS_DEFAULT_REGION=us-east-1', 'AWS_BUCKET=uns-backups', ''].join('\n') };
    case 'aws': return { status: 200, headers: { 'content-type': TEXT }, body: [
      '[default]',
      'aws_access_key_id = ' + canary(env, 'TRAP_CANARY_AWS_ID', 'CANARY_PLACEHOLDER_5_ID'),
      'aws_secret_access_key = ' + canary(env, 'TRAP_CANARY_AWS_SECRET', 'CANARY_PLACEHOLDER_5_SECRET'),
      'region = us-east-1', ''].join('\n') };
    case 'git': return { status: 200, headers: { 'content-type': TEXT }, body: [
      '[core]', '\trepositoryformatversion = 0', '\tfilemode = true', '\tbare = false', '\tlogallrefupdates = true',
      '[remote "origin"]', '\turl = git@git.internal.example:web/site.git', '\tfetch = +refs/heads/*:refs/remotes/origin/*',
      '[branch "main"]', '\tremote = origin', '\tmerge = refs/heads/main', ''].join('\n') };
    case 'wp-login': return { status: 200, headers: { 'content-type': HTML }, body: page('Log In', '<h1>Log In</h1>\n' + wrong + loginForm('/wp-login.php', 'log', 'pwd', '<input type="hidden" name="redirect_to" value="/wp-admin/">\n') + '\n<p>Powered by WordPress</p>') };
    case 'wp-admin': return { status: 302, headers: { 'content-type': HTML, location: '/wp-login.php?redirect_to=%2Fwp-admin%2F&reauth=1' }, body: '' };
    case 'phpmyadmin': return { status: 200, headers: { 'content-type': HTML }, body: page('phpMyAdmin', '<h1>Welcome to phpMyAdmin</h1>\n' + (tried ? '<div class="error">Cannot log in to the MySQL server</div>\n' : '') + loginForm('index.php', 'pma_username', 'pma_password') + '\n<p>phpMyAdmin 5.2.1</p>') };
    case 'admin-php': return { status: 200, headers: { 'content-type': HTML }, body: page('Admin login', '<h1>Administration</h1>\n' + (tried ? '<p class="error">Login incorrect.</p>\n' : '') + loginForm('/admin.php', 'username', 'password')) };
    case 'server-status': return { status: 200, headers: { 'content-type': HTML }, body: page('Apache Status', '<h1>Apache Server Status for localhost (via 127.0.0.1)</h1>\n<dl><dt>Server Version: Apache/2.4.57 (Unix)</dt>\n<dt>Server MPM: event</dt>\n<dt>Current Time: Monday, 01-Jan-2024 00:00:00 UTC</dt>\n<dt>Server uptime: 41 days 3 hours 12 minutes</dt>\n<dt>Total accesses: 1203345 - Total Traffic: 18.2 GB</dt>\n<dt>12 requests currently being processed, 38 idle workers</dt></dl>') };
    case 'backup-sql': return { status: 200, headers: { 'content-type': 'application/octet-stream' }, body: [
      '-- MySQL dump 10.13  Distrib 8.0.35', '-- Host: localhost    Database: uns_prod', '-- ------------------------------------------------------', '',
      'DROP TABLE IF EXISTS `users`;', 'CREATE TABLE `users` (', '  `id` int NOT NULL AUTO_INCREMENT,', '  `email` varchar(190) NOT NULL,', '  `password` varchar(255) NOT NULL,', '  PRIMARY KEY (`id`)', ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;', '',
      'LOCK TABLES `users` WRITE;', "INSERT INTO `users` VALUES (1,'admin@example.com','not-a-real-hash'),(2,'editor@example.com','not-a-real-hash');", 'UNLOCK TABLES;', ''].join('\n') };
    default: return { status: 404, headers: { 'content-type': TEXT }, body: 'Not found' };
  }
}

// Cleaners: what reaches the log and the email is one short line of plain text.
const CTRL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g;
const line = (s, max) => String(s == null ? '' : s).replace(CTRL, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export const cleanIp = (s) => (typeof s === 'string' && /^[0-9a-fA-F:.]{2,45}$/.test(s) ? s : 'unknown');
export const cleanUa = (s) => line(s, 300);
export const cleanPath = (s) => line(String(s == null ? '' : s).split('?')[0], 200) || '/';
export const cleanCountry = (s) => (typeof s === 'string' && /^[A-Z][A-Z0-9]$/.test(s) ? s : null);

export const hitRow = ({ path, ip, ua, country }, ts) => ({ ts, path: cleanPath(path), ip: cleanIp(ip), user_agent: cleanUa(ua), country: cleanCountry(country) });

// The alert email. The subject is fixed text; the visitor's values only appear after a label, each on its own line.
export function alertMail(hit, name) {
  const n = Object.prototype.hasOwnProperty.call(TRAP_INFO, name) ? name : 'unknown';
  const text = [
    'A visitor opened a trap on unscrollable.studio. Nothing real was shown to them: the answer was fake.', '',
    'Trap: ' + n + '. ' + (TRAP_INFO[n] || ''),
    'Path: ' + cleanPath(hit.path),
    'IP: ' + cleanIp(hit.ip),
    'Country: ' + (cleanCountry(hit.country) || 'not known'),
    'User agent: ' + (cleanUa(hit.user_agent) || '(none)'),
    'Time (UTC): ' + line(hit.ts, 40), '',
    'This is the only email for this address for the next hour. Every hit is in the trap_hits table for ' + KEEP_DAYS + ' days.',
    'What to do: docs/SECURITY_RUNBOOK.md in the app repo. Check, block the address with a WAF rule if it keeps coming, never contact or attack back.'
  ].join('\n');
  return { to: ALERT_TO, subject: 'UNS trap hit: ' + n, text };
}
