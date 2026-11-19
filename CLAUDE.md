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
