# Security runbook: when a trap fires (app 1.9.23)

One page. Defence only: we look, we block, we rotate. We never attack back, never contact the sender, never run anything on their side.

## 1. What fired and what it means

A trap email ("UNS trap hit: ...") goes to hq.unscrollable@gmail.com, at most one per address per hour, at most 10 an hour and 40 a day in all (so alerts never use up the mail that password resets need). Every hit is also a row in the `trap_hits` table.

| Trap | Paths | What it usually means |
|---|---|---|
| env | /.env, /.env.bak, /.env.backup | A scanner hunting for a leaked settings file. Very common, mostly bots. |
| git | /.git/config | A scanner hoping our source code is published by mistake. |
| wp-login, wp-admin | /wp-login.php, /wp-admin/* | A bot guessing WordPress passwords. We do not run WordPress. |
| phpmyadmin, admin-php | /phpmyadmin/*, /admin.php | A scanner looking for an open database or admin page. |
| aws | /config/aws_credentials | A scanner hunting for cloud keys. |
| server-status, backup-sql | /server-status, /backup.sql | A scanner mapping the server or looking for a database dump. |

Every answer is fake. What someone types into a fake login is never read or kept.

**Canarytoken emails are different and more serious.** The decoy keys live in five places: 1 `.env.backup` in the repo, 2 `config/aws_credentials` in the repo, 3 `ci/deploy-credentials.env` in the repo, 4 the fake `/.env` page, 5 the fake `/config/aws_credentials` page. If a Canarytoken from place 1, 2 or 3 fires, someone has a copy of our **repo**: treat it as a real leak and do section 2 now. Place 4 or 5 firing means a scanner tried the keys it found on a trap page: block the address (section 4), no rotation needed.

## 2. Rotate secrets (only Tabish, from his PC, in the app folder)

- **LinkedIn client secret:** LinkedIn developer portal, the app, Auth, generate a new secret. Then `npx wrangler secret put LINKEDIN_CLIENT_SECRET` and paste it. Connected LinkedIn accounts keep working.
- **Resend key:** resend.com, API keys, make a new one, delete the old one. `npx wrangler secret put RESEND_API_KEY`. Then send the test email from the Developer screen.
- **Discord webhooks:** in Discord delete and recreate the webhook, then `npx wrangler secret put DISCORD_ERRORS` (and `DISCORD_ALERTS`, `DISCORD_CLIENTS`).
- **Cloudflare token** (uns-app-wrangler, in the repo `.env`): Cloudflare dashboard, My profile, API tokens, Roll. Put the new value in `.env` only.
- **Claude codes and Save to UNS keys:** in the app, Developer screen, switch all Claude codes off. My account, Save to UNS, switch off each key and make a new one. To sign someone out on every device: Developer screen, Access, their login, Sign out everywhere.
- **TOTP_KEY: careful.** It locks the two-factor secrets and the stored LinkedIn connections. A new key makes every one of them unreadable: everyone must set up two-factor again and reconnect LinkedIn. Only rotate it if it really leaked, and ask Claude first for a re-encrypt step. If you must: `npx wrangler secret put TOTP_KEY` with 32 random bytes in base64.

## 3. Look at what happened

- Live log while it happens: `npx wrangler tail unscrollable-app --format pretty`
- Recent hits: `npx wrangler d1 execute uns-app --remote --command "SELECT ts, path, ip, country, user_agent, alerted FROM trap_hits ORDER BY id DESC LIMIT 50"`
- Who keeps coming: `npx wrangler d1 execute uns-app --remote --command "SELECT ip, country, COUNT(*) AS n, MAX(ts) AS last FROM trap_hits GROUP BY ip ORDER BY n DESC LIMIT 20"`
- Did they touch anything real? Check the Activity log on the Developer screen, and the Worker logs in the Cloudflare dashboard (Workers, unscrollable-app, Logs) for the same address on `/app/api/` paths.

## 4. Block an address

Cloudflare dashboard, unscrollable.studio, Security, WAF, Custom rules, Create rule. Name it "Trap block <date>". Field IP Source Address, equals, the address (or "is in" a list). Action Block. Deploy. One-off scanners need no block: block only an address that keeps coming or also touched `/app/api/`. Remove old blocks after a few months.

## 5. IP data is kept 14 days

The daily cron (03:30 UTC) deletes `trap_hits` rows older than 14 days. Nobody copies trap IPs anywhere else, and they are never shown to clients. To delete sooner: `npx wrangler d1 execute uns-app --remote --command "DELETE FROM trap_hits WHERE ts < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-14 days')"`.

## 6. Never

No hack-back, no scanning their address, no messages to them, no publishing their address. If it looks like a real attack on client data, tell Tabish and HQ, keep the logs, and stop there.
