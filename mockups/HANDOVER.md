# [main] Handover to the delivery account (15 Dec 2026)

Tabish's main account is near its limit. The delivery account picks up from here. Read STATUS.json first as always.

## 0. Dates (15 Dec 2026)
Soft launch stays 20 Dec 2026. Public launch moved to 10 Jan 2027. A New Year deal (market price crossed out, our current price as the deal price) is in offer-plan.md section 8. The launch page countdown in `site/` still counts to 20 Dec 00:00 Pakistan time: change it only when Tabish says what the page should show.

## 1. Billing (built, tested, NOT merged, NOT deployed)
- Branch `billing-136`, worktree `.claude/worktrees/billing-136`. Commits 1390195 (Billing) and 26c0109 (12 currencies). Migration `0043_billing.sql`.
- Checks passed: unit 683/0, billing-api 166, door 96, client-space 74, audit 176, lazy-screens 11. Full `npm test` not run (30+ min).
- VERSION CLASH: main already shipped a different 1.9.36 (audit intake form, commit c40a2a4, live as 7a53893e). Billing must be renumbered to 1.9.37 when merged: STATUS.json, releases.js entry, `sw.js` var V, version.js, and the slownet test that checks the sw version. Check migration numbers on main too (0043 must still be free).
- To ship: rebase or merge onto main (agree the order with any other session), renumber, `node scripts/build-assets.mjs` in main, full npm test on delivery ports (8941/8946/8947/8948), back up the DB to E:\_private-backups\uns-db-backups, `node scripts/hq-sync.mjs`, HQ deploys only on Tabish's explicit yes, then a line in D:\Projects\_hq\SYNC_REPORT.md.
- Not in this release: proposals, overdue reminders, Stripe or Wise, EIN on invoices (Worker var `COMPANY_EIN` once the EIN arrives).

## 2. Landing page and menu (mockup only, no app code)
- `mockups/uns-landing-simple.html`: the current design Tabish liked the direction of. Light (periwinkle on white) and dark (periwinkle on black), smaller type, one sticky total bar, quote link view, 12 currencies with sample rates, icons from the app's own `core.js` set.
- `mockups/offer-plan.md`: the offer structure, full catalog (Voice DNA profile, website items, guides library, audit tool, growth plan), three plans, honest upsells. Prices are samples.
- A Sonnet session ("menu-v4") was building v4 of the mockup from offer-plan.md when this was saved. Its edits to the HTML may be newer than this commit: check `git status` in this worktree and commit them.
- `mockups/uns-menu-mockup.html`: the older, denser version. Keep for reference only.
- Open questions for Tabish: real prices and founding discount; "Voice DNA profile" name and $149 credited; can we say "2 new founders a month"; website builds on our Cloudflare or the client's; after "Yes, start my plan" first invoice or a call first; the right logo (never the hook SVGs).
- If approved, the build plan: quote and proposal flow on the invoice-link pattern (`/app/v/...`); an accepted quote becomes the client's plan plus a first invoice in Billing. Founders set exchange rates; an invoice keeps the rate of the day the client says yes.
