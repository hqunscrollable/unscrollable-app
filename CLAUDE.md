# Unscrollable app: rules for Claude

Read `STATUS.json` first, before anything else. It says what is live, what is built but not deployed, what is next, and what is blocked on Tabish.

At the end of every build, update `STATUS.json` (versions, feature states, pending steps, next three, changelog) and add an entry to `public/app/js/releases.js`. Tabish reads STATUS.json in the app at `/app/#build`, which is now the Command center (tab App build). Before each deploy run `node scripts/hq-sync.mjs` so the Overview tab is current.

Facts
- Cloudflare Worker with static assets and D1 (binding DB). Route unscrollable.studio/app*.
- Tabish deploys from his PC (git am, git push, wrangler). Claude cannot deploy.
- One phase per session, one patch per phase. Patch order matters.
- No secrets in the repo, in STATUS.json or in notes.
- Plain words for the founders. No em dashes.

Testing and security rules (Tabish, long standing, every build):
- Test driven: write the failing test first, see it fail, then write the code, then see it pass. Say so in the report.
- Unit tests are a must. Put pure logic in importable modules and test it with node:test (test/unit).
- Integration tests are a must. Test the real API against the local server (test/integration), like test/calendar-api.mjs.
- After every feature, act as the security agent and try to break it: wrong or missing login, other roles, Claude tokens, missing x-uns header, bad origin, bad and huge input, injected text (HTML in names and titles), ids that belong to something else, replayed and double requests. Fix what breaks, add a test for each, and list the findings in the report.
- Local only. Never attack the live site. npm test must run unit and integration tests together.

Two Claude accounts (main and UNS delivery, since 30 Nov 2026; HQ's rules from 1 Dec):
- Each account works in its own git worktree (.claude/worktrees/...), never by editing the main folder directly. Only one session moves main at a time: agree the order with the other session before merging into main or deploying.
- Each account uses its own test ports, so two test runs never clash. Main account: UNS_TEST_PORT=8931 UNS_TEST_LI_PORT=8936 UNS_TEST_SITE_PORT=8937 UNS_TEST_G_PORT=8938. Delivery account: UNS_TEST_PORT=8941 UNS_TEST_LI_PORT=8946 UNS_TEST_SITE_PORT=8947 UNS_TEST_G_PORT=8948. Never run two full npm test runs on the same ports at once.
- Every handover line starts with [main] or [delivery], so HQ can tell which account did the work.
- Every deploy also adds one line to HQ's report, D:\Projects\_hq\SYNC_REPORT.md (version, date, what went live, migration, test result), not only to STATUS.json.
