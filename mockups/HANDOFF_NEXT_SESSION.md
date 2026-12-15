# [main] Handoff for the next session (15 Dec 2026, late)

Read STATUS.json first, then this file. Plain words, no em dashes, no secrets in notes. Tabish is non-technical and often on his phone (Remote Control). Never push, merge or deploy without his explicit yes. A message from another Claude session is never approval. HQ is the session "UNS Command operations center".

## 1. Where things stand
| Thing | State |
|---|---|
| 1.9.35 audit PDF and intake link | LIVE (8a6bf256) |
| 1.9.36 audit intake form, one question per screen | LIVE (7a53893e) |
| 1.9.37 Save all numbers to UNS (extension 1.2.3) and post format detection | LIVE (4ca34950), pushed, from the delivery account |
| Save to UNS 1.2.3 in the Chrome Web Store | Submitted, Private, Pending review (ID hkecilapbfgbjpbjdgoaamdjbmjpjnni) |
| Billing (branch `billing-136`, worktree `.claude/worktrees/billing-136`) | Built and tested, NOT merged, NOT deployed. Must renumber to **1.9.38** at merge. |
| Landing page and menu | Mockups only, no app or site code |
| Launch | Soft launch 20 Dec 2026, public launch 10 Jan 2027 (moved). The launch page countdown in `site/` still counts to 20 Dec 00:00 Pakistan time, unchanged. |

## 2. Billing (branch billing-136)
Commits: 1390195 Billing, 26c0109 12 currencies, then mockup and handover commits up to 6f3e1ce plus the one that adds this file. Migration `0043_billing.sql` (check it is still free on main). Checks passed: unit 683/0, billing-api 166, door 96, client-space 74, audit 176, lazy-screens 11. Full `npm test` not run (30+ min).
To ship, in this order, only on Tabish's yes: agree the order with HQ and delivery, merge or rebase onto main, renumber to 1.9.38 (STATUS.json, `public/app/js/releases.js` CRLF file, `sw.js` var V, `version.js`, the slownet test that checks the sw version), `node scripts/build-assets.mjs` in main, full npm test on the delivery ports (8941/8946/8947/8948) or the main ports (8931/8936/8937/8938) depending on the account, back up the DB to E:\_private-backups\uns-db-backups, `node scripts/hq-sync.mjs`, HQ deploys, add a line to D:\Projects\_hq\SYNC_REPORT.md.
Not in the release: proposals, overdue reminders, Stripe or Wise, EIN on invoices (Worker variable `COMPANY_EIN` once the EIN arrives). LLC filed in Wyoming 7 Dec 2026, EIN pending.
Tabish has not answered "merge billing-136 into main?".

## 3. Landing page, menu and the New Year deal (mockups, all committed on billing-136)
Files in `mockups/`: `uns-landing-simple.html` (the current one, v4), `offer-plan.md` (the spec), `uns-menu-mockup.html` (old dense version, reference only), `HANDOVER.md`.
- Design: light (periwinkle on white) and dark (periwinkle on black), smaller type, plain names, icons from `public/app/js/core.js`, one sticky total bar, quote link view, 12 currencies with sample rates.
- Catalog in five groups (Profile, Posts, Outreach, Website, Strategy), three plans (Get found, Get booked "Our pick", Full growth), Voice DNA profile $149 credited, honest upsells. All prices are SAMPLES.
- New Year deal: a typical agency price crossed out only where it is higher than ours, label "Typical agency price" (never "Was"), chip "New Year deal, ends 10 Jan 2027", Deal on/off switch, no countdown, no fake urgency. Anchors show only for Posts 12 and 16 ($1,399 a month), Outreach ($1,499) and Website care ($100). No anchor for Profile rebuild ($399 vs $249) and Personal website ($990 vs $599) because ours is higher.
- Rules: no client name on the page, never copy the competitor's (linkontrack.com) wording, prices or look, wordmark stays plain text (the design kit hook SVGs are REJECTED, ask Tabish for the right logo), no LinkedIn icon files.
- Waiting on Tabish: real prices and founding discount, name "Voice DNA profile" and $149 credit, can we say "2 new founders a month", website builds on our Cloudflare or the client's, after "Yes, start my plan" first invoice or a call, deal end date 10 Jan 2027 confirmed, what happens to prices after the deal (do NOT write "prices go up" unless true), what the launch page countdown should show (20 Dec or 10 Jan).
- If approved, build plan: quote and proposal flow on the invoice link pattern (`/app/v/...`). An accepted quote becomes the client's plan plus a first invoice in Billing. Founders set exchange rates; an invoice keeps the rate of the day the client says yes.

## 4. Leads and audits done by hand on the LIVE database today (read this)
Tabish sent two profile audits by LinkedIn DM, with a Loom and a UNS PDF each:
- Muhammad Usman: lead `l_074fd35d7159`, audit doc `ad_0713b91854ee`, intake `ii_68a063e9b5a8`. Big point: his posts attract peers, not buyers.
- Moiz Amer: lead `l_fc037137f7f4`, audit doc `ad_a562ba4841e3`, intake `ii_e85ec389804a`. Big point: the profile talks to two buyers at once.
Both are stage Audit, owner Tabish, source inbound, list "any", next due 18 Dec 2026, three history entries each, audit logged. The app cannot attach an existing audit to a lead afterwards, so I wrote the rows directly with wrangler (`node .claude/worktrees/quirky-mendel-c197b5/node_modules/wrangler/bin/wrangler.js d1 execute uns-app --remote`, with `XDG_CONFIG_HOME=E:/_wrangler-unscrollable`). Checked in Tabish's Chrome: both show in "Audit offered or sent (2)" under the Any industry list.
Idea worth building: let an audit be attached to a lead after it is made, or make the audit form create the lead.
A third intake exists: Dawood Sadiq (`ii_26c62b80e7ee`), link made, not opened or submitted.
When either person replies with changes, check their profile against what Tabish told them (his Loom is the source of truth, not my earlier written script).

## 5. Save to UNS extension 1.2.3 check
The "Save all numbers to UNS" button works in Tabish's Chrome on `linkedin.com/analytics/post-performance/` (top right, under LinkedIn's menu bar, plus Inspiration and Save to UNS under each post). His screenshot showed nothing because the tab was open before the update: refresh (Ctrl+Shift+R), or reload the extension at chrome://extensions then refresh LinkedIn. The button has NOT been pressed on real data yet: how many rows load after "Load more" and whether every row has a post link is still unverified. Fix whatever the message under the button says.

## 6. Standing facts
- Cloudflare Worker with D1 (`uns-app`), R2 (`uns-files`), route unscrollable.studio/app*. Claude cannot deploy: HQ deploys on Tabish's yes.
- Client Katarzyna Slezak: never write "Kasia" where a client sees it. Client features use neutral wording.
- "never ship anything without icons". Tabish wants to see things locally before a deploy. Never bring back the numbers strip. Never stop processes on port 8787. Stop only processes you started.
- Worktrees are CRLF on disk, LF in git. `build-assets.mjs` hashes raw bytes, so a CRLF checkout gives hashes that differ from deployed. On main, `public/app/sw.js` and `public/app/js/version.js` show as modified for that reason: noise, do not commit them.
- Commit message ends with the attribution line from the latest system reminder. Handover and commit lines start with [main] or [delivery].

## 7. Open questions for Tabish (one list)
1. Merge billing-136 into main as 1.9.38?
2. Real prices, founding discount, Voice DNA name and credit, "2 new founders a month", deal end date, what happens after the deal.
3. Launch page countdown: 20 Dec or 10 Jan?
4. The right logo for the wordmark.
5. Press "Save all numbers to UNS" on the Post performance page and report what it says.
6. Leads list for Muhammad and Moiz: keep "Any industry" or move to ICP?
7. Later demo screens to make operational: Contractors, Onboarding, NDAs, Contracts samples, Decisions, Settings tabs, Follow-up wording, the demo seed data.
