UNS app status note, 19 Nov 2026 (paste into Command center, Notes tab)

WHERE WE ARE
Live is 1.7.3. Versions 1.7.4 to 1.8.4 are built, tested and committed (commit fa8d5c0 on main) but NOT deployed. Migrations 0013 to 0016 are not on the live database yet.

WHAT WAS BUILT
1.7.4 Command center replaces the Build screen.
1.8.0 Calendar: team events plus lead, task, client and post dates, month and agenda, owner filter.
1.8.1 Analytics: new Analytics screen and a Numbers strip on Today, Leads, Tasks and Calendar. Calendar security pass fixed 3 bugs (a bad request body crashed the server, impossible dates like 31 Feb were saved, a date sent as a list crashed it). npm test now works.
1.8.2 Posts, Inbox, Templates and Audits are real and saved on the server, with analytics. Templates start empty so no sample wording is invented. Only Tabish approves wording. Logging an audit moves the lead to Audit.
1.8.3 Posts are client first. A post belongs to a client or to Tabish, Ali or Mehak. Reference like PO-0042. Draft 1 is the client's own words and is never edited. Every edit is a new draft with who and when, and a compare view shows what changed. Live LinkedIn-style preview, time and time zone, first comment. Nothing can be scheduled or published until the client has approved the current draft.
1.8.4 Approval link. From a post that is Sent for approval, make a private link. It is tied to one draft and lasts 24 hours. The client opens it on any phone with no sign-in, reads the post, selects words to comment on a line, replies, approves, or asks for changes. We reply and resolve. Everything lands in the Inbox and Discord with the post number. A new link or taking the post out of review switches the old link off.

SECURITY
Every feature had a security pass: wrong or missing login, other roles, Claude tokens, missing x-uns header, bad origin, huge and wrong-type input, HTML in text, ids from other records, double and parallel requests. The approval link stores only a hash of the token, throttles wrong guesses (30 a minute per address), and leaks no titles, ids or founder names to the client page.

TESTS
npm test starts its own temporary database. 63 unit tests and about 710 API checks pass. Playwright screen tests (test/calendar.mjs, analytics.mjs, delivery.mjs) are written but not run because Playwright is not installed where Claude works. Run them on your PC.

WHAT TABISH DOES NEXT (in this order)
1. Back up the live database: node scripts/backup-db.mjs
2. Run migrations 0013 to 0016: npx wrangler d1 migrations apply uns-app --remote
3. Run npm test, then node scripts/hq-sync.mjs, then npm run deploy
4. After deploying, open one approval link on a phone with no sign-in to check it on the real domain
5. Create the file bucket for step C: npx wrangler r2 bucket create uns-files

WHAT IS NEXT TO BUILD
1.8.5 images and PDFs on posts, stored in Cloudflare R2, 15 MB limit, shown in the preview and on the client page. Needs the bucket.
1.8.6 manual analytics per post: type the numbers in, add readings later, engagement rate worked out, bangers and flops against the median. Replaces the demo Stats screen.
Then Phase 4: Agreements and Business (Onboarding, NDAs, Contracts, Billing, Stats, Contractors, Decisions). Needs your answer on who sees the money screens.

STILL WAITING ON TABISH
Mobile look (playful or premium). Watchlist for three founders in one sentence. Founders Desk personal or shared. Founder Traits rebuild direction. Ali and Mehak to sign in and save recovery codes. Next action dates on the 34 new leads. Who sees money screens.

KNOWN LIMITS
The Client door preview and the data export still use old sample posts until Phase 5. The phone shell shows the Analytics screen but not the Numbers strips. Approval link tokens sit in the address, so they can appear in server request logs; they expire after 24 hours and can be switched off.

WHERE TO LOOK
STATUS.json (live status, the App build tab), PLAN_FULL_FUNCTIONAL.md (the plan), the Overview tab (made from TODO.md and the ROOM.md files by hq-sync).
