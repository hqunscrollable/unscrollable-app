# Plan: make the UNS app fully functional (written 19 Nov 2026)

Goal from Tabish: a calendar for us and for clients, analytics for every menu group and every screen, and every demo screen built for real and tested.

Rules that shape the plan (from CLAUDE.md): one phase per session, one patch per phase, patch order matters, Tabish deploys (Claude cannot), update STATUS.json and `public/app/js/releases.js` at the end of every build, run `node scripts/hq-sync.mjs` before each deploy, plain words, no em dashes.

## What is live and what is a demo today
Live (real data, saved on the server): Home, Leads, Follow-ups, Tasks, Watchlist, Clients (1.7.0), Intake, What's new, My account, Developer, Build (Command center).

Demo (example data only, nothing saved): Posts, Inbox, Templates, Audits, Onboarding, NDAs, Contracts, Billing, Stats, Contractors, Decisions, Settings (except the live parts), and the whole Client door (review, calendar, alerts, files). The Client door calendar is a prototype with sample dates.

Database today: migrations 0001 to 0012. Tables: users, credentials, sessions, tasks, leads, lead_events, watchlist, clients, client_events, intake_forms, intake_responses, app_settings, claude_tokens, avatars, dev_notes and others. No calendar table, no analytics, no posts, billing or contract tables.

## Phases
| # | Phase | What gets built | Done means |
|---|---|---|---|
| 0 | Plan | This file, the map above, decisions listed below | Tabish approves the order |
| 1 | Calendar for us | Migration 0013 `events`. New Calendar screen in the Daily group: month and agenda views, filter by owner, add, edit and delete events, link an event to a lead or a client. It also shows dates that already exist: lead next due, task due dates, client next check-in and pilot end, booked calls. Phone layout | **Built 19 Nov 2026 as 1.8.0.** API test passes (`test/calendar-api.mjs`, every check). Checked by hand at phone and desktop width. `test/calendar.mjs` (Playwright) is written but not run, because Playwright is not installed where Claude works. The "Today and next 7 days" strip on Home moved to Phase 2 with the Numbers strip. Dark mode not checked |
| 2 | Analytics foundation and the Daily group | One `/api/analytics` endpoint computed on the server from live tables. A "Numbers" strip on Home, Leads (funnel conversion, time in stage, reply rate), Tasks (done, late, by owner), Follow-ups, Calendar (load per week). An Analytics view for the Daily menu group | **Built 19 Nov 2026 as 1.8.1.** Numbers match a hand count (unit tests on a fixture, API test on seeded data). Empty state added. Also done: security pass on the Phase 1 calendar, and `npm test` now works (runner, unit and integration folders). Not done: Playwright test `test/analytics.mjs` is written but not run; the phone shell shows the Analytics screen but not the Numbers strips; the Home "Today and next 7 days" strip was not built (the calendar load chart and follow-up counts cover it). Reply rate is shown as accept rate, because the app has no reply field |
| 3 | Delivery group becomes real | Posts (status flow, scheduled date, feeds the calendar), Templates, Inbox (replies log), Audits, plus analytics for Clients, Posts, Inbox and Audits. Demo pills removed from these screens | **Built 19 Nov 2026 as 1.8.2** (migration 0014). One API test file per screen (posts, templates, inbox, audits), each with the attack list, plus unit tests for the rules and the analytics. Each screen saves and reloads. Notes: Inbox is a log of replies, feedback and approvals (by hand, and automatic when a post becomes approved or feedback) because client review needs the client door. Templates start empty so no sample wording is invented. The Client door preview still uses sample posts until phase 5. `test/delivery.mjs` (Playwright) is written, not run |
| 4 | Agreements and Business | Onboarding (checklist per client), NDAs, Contracts (status, dates, renewal dates into the calendar), Billing (invoices, paid or unpaid, revenue share), Stats (replaces demo numbers), Contractors, Decisions. Analytics for each group. Money screens visible to Tabish only unless he says otherwise | One test file per screen. Billing totals checked by hand |
| 5 (built 27 Nov 2026 as 1.9.0, private link only, by Tabish's choice) | Client door and client calendar | Real client sign-in by emailed code, private link, data limited to that client. The client sees their calendar (calls, post review dates, due dates), approvals and files. Alerts by email. Claude stays blocked on the client areas as it is now | Security checks: a client can never read another client. Rate limits and lockout tested. Tabish reviews before deploy |
| 6 | Polish and full test pass | Settings made real. Every screen checked on desktop and phone, light and dark, empty and full. Backup and restore drill. Last "Demo" pills removed. Release notes | Test list green. STATUS.json shows no demo screens left |

Order reasoning: the calendar was asked for first and needs no new modules. Analytics needs real data, so it starts with the screens that are already live. Client calendar waits for the client door because it needs separate sign-in, which is the riskiest part.

## What each phase ends with
A migration file if needed, one patch, tests passing locally, `STATUS.json` updated, a `releases.js` entry, a bumped `sw.js` version, and a short list for Tabish: which patch to apply, which migration to run, what to check on the live app. Nothing is deployed by Claude.

## Decisions I need from Tabish
1. Calendar scope for Phase 1: internal only first (my suggestion), with a read-only calendar link for Google or Apple Calendar later. Or build the link in Phase 1.
2. Who sees money screens (Billing, revenue share): Tabish only, or all three founders.
3. Client sign-in method for Phase 5: emailed one-time code (my suggestion, the prototype already shows it), or a private link only.
4. The open mobile look decision (playful or premium), which the screen pass still waits on.
5. Claude access to the new tables. Today Claude can reach leads, tasks, watchlist, radar and settings, not clients or follow-ups. I will not change that without his word.

## Risks
- Size: 12 demo screens is several sessions of work, not one. The plan keeps each phase small enough to test.
- Live data: each migration needs a backup first (`scripts/backup-db.mjs`). Migrations only add tables or columns.
- Client door: a mistake here could show one client another's data. It gets its own phase and review.
- Testing happens locally (`npm run db:local`, `npm run dev`, `npm test`). Claude cannot test on the live site.

## Phase 3b: Posts become a full workspace (added 19 Nov 2026, priority over phase 4)
Tabish's brief: Posts should work like MagicPost without the LinkedIn API (publishing stays by hand). The flow is client first: a client or founder gives us a draft, we file it under their name, we edit it, we send one approval link tied to one draft, the client approves or comments, then it is scheduled and published. Each post can hold a visual or a PDF, and you type its numbers in by hand. All three founders have their own posts section, next to the clients'. Approval links are valid for 24 hours. PDFs and carousels are under 15 MB.

Decisions made: links last 24 hours (can be re-sent, can be revoked); post owners are clients or the three founders; Draft 1 is the client's own words and is never edited; an approval counts for one draft only; nothing can be scheduled or published until the current draft is approved; files go in Cloudflare R2 (limit 15 MB each, Tabish creates the bucket); publishing stays manual.

| Step | Version | What gets built | Done means |
|---|---|---|---|
| A (built 19 Nov 2026) | 1.8.3 | Client-first editor. A post belongs to a client or to Tabish, Ali or Mehak. Reference like PO-0042. Draft 1 (from the client) and Draft 2, 3 (our edits) with who and when, and a compare view. Live LinkedIn-style preview (desktop and phone), character count, post type, time and time zone, first comment. Approval gate on the server: a founder logs the client's yes with a note until the link exists. Migration 0015 | Unit and API tests with the attack list. Posts screen checked by hand at phone and desktop width |
| B (built 19 Nov 2026) | 1.8.4 | Approval link. Private link tied to one draft, valid 24 hours, revocable. Client page with no sign-in: sees the post and file, Approve or Ask for changes, comments on a highlighted line, we reply and resolve. Inbox and Discord notices | Full security pass: unguessable token, expiry, revoke, one post only, rate limits, Claude blocked, a client can never read another client |
| C (built 27 Nov 2026) | 1.8.5 | Visuals and PDF in Cloudflare R2. Image or PDF per draft, 15 MB limit, type checked by content not name, shown in the preview and on the client page | Upload tests: wrong type, too big, renamed file, other client's file |
| D | 1.8.6 | Manual analytics per post. Type the numbers, add readings later (day 1, 7, 30). Engagement rate worked out, bangers and flops against the median of the last 20, all-posts table, CSV export. Replaces the demo Stats screen | Numbers match a hand count |

Needs from Tabish: before step C is deployed, create the bucket with `npx wrangler r2 bucket create uns-files`.

## Phase 5b: LinkedIn sign-in and posting (planned 27 Nov 2026, sign-in added 28 Nov 2026; 1.9.3 connect and sign-in, 1.9.4 publish)

Why: today a founder copies an approved post into LinkedIn by hand. With the existing LinkedIn app ("Unscrollable App", Share on LinkedIn approved, scope w_member_social) the app can publish an approved post to the person's own profile. Analytics through the API waits for the Community Management API, which needs the Wyoming LLC (see the HQ LinkedIn and LLC note), so post numbers stay typed in or imported (1.9.2).

What it does
1. Connect LinkedIn. On a client (Clients, or their client door) and on each founder (Settings), a Connect LinkedIn button. Standard OAuth sign-in on linkedin.com, scopes openid profile email w_member_social. We store the LinkedIn member id, name, and the access token encrypted with the app's existing secret encryption. Never the password.
2. Status. Shows who is connected, since when, and when the connection runs out. LinkedIn member tokens last about 60 days; the app warns 7 days before and asks the person to connect again.
3. Publish. On a post that is Approved or Scheduled, owned by a connected person: Publish now. The server checks the approval again (the approved draft must be the current draft), sends text, then images (LinkedIn image upload) or the PDF (LinkedIn document upload), stores the LinkedIn post link, and marks the post Published. One press, one post: a second press or a replay is refused. If LinkedIn says no, the post stays Approved and the reason is shown.
4. First comment is not posted automatically (that needs a different permission); the app shows it ready to copy.
5. Disconnect and delete. Anyone (founder, or the client on their door) can disconnect. That deletes the stored token at once and revokes it at LinkedIn where possible. This matches the privacy page.
6. Scheduled publishing at the planned time comes after this works by hand (a cron that publishes due, approved posts), as its own step.

Needs from Tabish before the build
- In the LinkedIn developer portal, Auth tab: add the redirect URL https://unscrollable.studio/app/api/linkedin/callback (and http://localhost:8795/app/api/linkedin/callback for local tests).
- On his PC: set two Worker secrets, LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET (npx wrangler secret put ...). Never in chat, the repo or STATUS.json.
- One LinkedIn account to test real publishing with (a partner's), and his OK for one real test post.

Tests and security (as always: failing test first)
- Unit: OAuth state value, token expiry and warning dates, building the LinkedIn post body from a post (text, images, PDF), the approval check before publishing.
- API: against a fake LinkedIn server inside the test run (no real LinkedIn calls in npm test). Connect, callback with a wrong or replayed state, publish twice at once (only one goes out), publish a draft or an unapproved draft (refused), another client's post or token (refused), disconnect, contractor and Claude tokens (refused), missing x-uns, bad origin.
- Tokens never appear in any answer, log or error message; the redirect only goes back to our own site.
- One real publish to the test account, by hand, after Tabish says yes.

### Sign in with LinkedIn (added 28 Nov 2026, Tabish asked for it)

Why: one tap to get into the app on a phone, without typing a password. It is an extra door, not a replacement: the password and two-factor stay.

Split: 1.9.3 builds the shared LinkedIn base (Connect, status, disconnect) plus Sign in with LinkedIn. 1.9.4 adds Publish now on top. Each is its own patch.

How it works
1. Link first, from inside the app. A signed-in founder (or contractor) presses Connect LinkedIn in Settings. That one connection is used for posting (1.9.4) and, with a switch "Let me sign in with LinkedIn" (on by default, can be turned off), for signing in. We store the LinkedIn member id (the sub from LinkedIn's OpenID answer) on the connection. One LinkedIn account links to one person here, and one person has one LinkedIn. Client connections (from Clients or the client door) are only ever for posting, never for signing in.
2. No new accounts from LinkedIn. If a LinkedIn account is not linked to anyone, the answer is the same plain message for every case: "This LinkedIn is not linked to an account here. Sign in with your password, then link it in Settings." Nothing says whether a person or email exists.
3. Sign-in page: a Sign in with LinkedIn button under the password form. It goes to linkedin.com asking only for openid profile email (never the posting permission). Back on our callback, the server swaps the code for a token server to server, reads the member id from LinkedIn's userinfo, and throws that sign-in token away at once. It is never stored.
4. Same rules as the password door: the account must be active, not locked, not waiting for a password setup. If two-factor is on and the device is not remembered, no session yet: the page asks for the 6 digit code (or a recovery code) using a short one-use ticket that lasts 5 minutes. Wrong codes count toward the same lock as wrong passwords.
5. The state value is random, one use, 10 minutes, tied to this browser by a cookie and to its purpose (sign-in or connect), so a connect state cannot be used to sign in and nobody can sign someone into another account (login CSRF). After sign-in the only place it goes is /app/.
6. Every LinkedIn sign-in is logged ("login" with "linkedin"), and a sign-in from a new device is posted to the alerts channel like a recovery code is today. Disconnecting LinkedIn also switches off sign-in with it.
7. Claude tokens can never link or use LinkedIn sign-in.

Needs from Tabish (in addition to the list above)
- In the LinkedIn developer portal, Products tab: check that "Sign In with LinkedIn using OpenID Connect" is added to the Unscrollable App (it gives openid profile email).
- The same redirect URL and the same two secrets cover both sign-in and posting.
- The privacy page gets one line: if you link LinkedIn for sign-in we keep your LinkedIn member id, nothing else.

Tests and security for sign-in (failing test first, fake LinkedIn server in npm test)
- Unit: state create and check (purpose, expiry, one use, browser cookie), matching a member id to a person, the two-factor ticket.
- API: unknown LinkedIn gets the generic message; replayed state, expired state, state from another browser, connect state used for sign-in, all refused; inactive, locked and must-reset people refused; two-factor person gets no session without the code; ticket replay and wrong codes refused and counted toward the lock; linking a LinkedIn that is already linked to someone else refused; switch off sign-in then try it, refused; disconnect then try it, refused; Claude token and contractor rules; missing x-uns and bad origin on the POST routes; LinkedIn returning an error or junk handled without a 500; no token or code in any answer, log or error.

Not in this phase: company Page posting, analytics from the API, follower growth (all need the Community Management API after the LLC).

## Phase 5c: Comments with set times (planned 28 Nov 2026, build 1.9.5)

Why: the first comment and the follow-up comments matter for reach, and today they rely on memory. LinkedIn does not let our app post comments yet (that needs the Community Management API after the LLC) and, as far as we know, no app can pin a comment. So the app plans every comment, reminds the right person at the right moment with the text ready to copy, and keeps score.

Decisions (Tabish, 28 Nov 2026)
- Client posts: the reminder goes to the client on her client door (the comment must come from her own LinkedIn). The founder in charge gets a copy so they can nudge her.
- Founder reminders: the in-app Inbox and the Discord alerts channel (no preference given, so the recommended default).
- Timing: minutes after the post goes live (no preference given, so the recommended default). Works even when a post goes out early or late.

What it does
1. Comment plan on each post: up to 5 comments. Each has its text (up to 1,250 characters), minutes after live (0 to 1,440; the first comment starts at 2), and "Pin this one" (at most one per post). The old single First comment box becomes comment 1, and existing first comments are moved into it.
2. The plan can be edited until the post is live, then it is locked except for the ticks. It is shown on the approval link and the client door preview, so the client approves the comments with the post.
3. The clock starts when the post goes live: Publish now, or Mark published by hand. Each comment is due at live time plus its minutes.
4. A new 5-minute cron finds comments that are due and not yet reminded, claims each one once (so two runs never send two reminders), and:
   - our own post: an Inbox line for that founder with the text and a Done tick, plus a Discord alert;
   - a client post: a "Your comment is ready" card on her client door with Copy and Done, plus an Inbox copy and a Discord alert for the founder in charge.
   The 5-minute cron only does this job; the daily health check and the Monday message stay on their own times.
5. Right after Publish now the app already shows comment 1 ready to copy (as in 1.9.4), so the first comment never waits for the cron.
6. Done and Pinned ticks: by the founder (post editor or Inbox) or by the client (her door, only her own posts). A comment marked "Pin this one" asks for both Done and Pinned. The post editor shows each comment as Waiting, Due, Done or Pinned.
7. A missed comment (not Done 30 minutes after it was due) gets one more nudge, Inbox only.
8. Later, when the LLC access arrives: the same plan posts the comments by itself. Pinning stays a tap in LinkedIn unless LinkedIn adds it.

Data: migration 0022 adds post_comment_plan (id, post_id, n, text, after_min, pin, reminded_at, nudged_at, done_at, done_by, pinned_at, created_at, updated_at) and copies posts.first_comment into it. posts.first_comment stays for older screens until they are moved over.

Tests and security (failing test first)
- Unit: plan checks (count, length, minutes range, one pin), due times from live time, which comments are due or missed at a given moment.
- API: save and edit the plan, locked after live; the cron run through wrangler's test-scheduled address: due comments reminded once, a second run sends nothing, nothing before live, the nudge after 30 minutes.
- Door: only her own posts' comments, only ticks (never the text), wrong or missing door code, another client's comment id, replayed and double ticks.
- Founders only in the app; contractors, Claude tokens, missing x-uns and bad origin refused. HTML in comment text shown as text everywhere, including Discord.

Needs from Tabish: nothing new. No LinkedIn change, no secrets.

## Phase 5d: Own posts, posts calendar and post numbers (28 Nov 2026, builds 1.9.6 and 1.9.7)
- 1.9.6: our own posts (Tabish, Ali, Mehak) skip approval. Client posts keep it.
- 1.9.7: the Calendar shows everyone's posts with a colour per person and our events, no Show checkboxes. Tap a day to log a past post (link or the LinkedIn export file) or schedule several posts that day.
- 1.9.7: one Numbers box per live post: typed (impressions, reactions, comments, reposts, saves) or read from the LinkedIn single post analytics export (all of those plus reach, video, profile, followers, link clicks, sends, who saw it). A reminder 24 hours after going live. Migration 0023.
- Next, 1.9.8: post editor upgrade (Bold, Italic, Underline, Strikethrough, lists, counts, feed-style preview with Like, Comment, Repost, Send), our own build, inspired by the linkedinpreview.com page Tabish shared.

## Phase 5e: Finish live posts and what worked (28 Nov 2026, build 1.9.8)
- Seven post types (video keeps a cover screenshot and the LinkedIn link). A live post keeps its link, date, time and owner; type, title, text, visuals, numbers and takeaway can be added after, saving on their own.
- Takeaway: Hit, OK or Miss and what to do next, ours only. No comment plan on logged posts.
- Analytics: What worked, by post type. Migration 0024.
- The editor upgrade (bold, italic, feed icons) moves to 1.9.9.

## Phase 5f: Post editor upgrade (28 Nov 2026, build 1.9.9)
- Formatting bar: Bold, Italic, Underline, Strikethrough (Unicode look-alikes, public/app/js/fmt.js), bullet and numbered lists, word count.
- Feed preview: our own Like, Comment, Repost and Send icons, and the reactions and comments line from the post numbers. No database change.

## Phase 5g: Paste images and Save to UNS (28 Nov 2026, builds 1.9.9.1 and 1.9.10)
- 1.9.9.1: paste a copied image (WebP or PNG from LinkedIn) into a post: Ctrl+V or Paste image.
- 1.9.10: Save to UNS, a Chrome extension (extension/, packed to public/app/save-to-uns.zip by scripts/pack-extension.mjs). Button keys (migration 0025) open only /app/api/save/*. The exact post time comes from the LinkedIn post id.
- Next, 1.9.11: design pass on the post editor screen (contrast, hierarchy), asked by Tabish.

## Phase 5h: Post editor redesign (28 Nov 2026, build 1.9.11)
- From a design critique: sections with contrast (public/app/js/editorview.js decides which and in what order), status first, results first on live posts, sticky Save bar, sticky preview, team strip hidden while editing.

## Phase 4a: UNS Sign, agreements signed on a phone (4 Dec 2026, build 1.9.24, branch uns-sign)

Why: nobody could sign a UNS agreement in the app. First real use: Katarzyna's LinkedIn access agreement. Only the signing part of Contracts; money screens stay blocked on Tabish.

- Owner side (founders only, never a Claude token, never contractors or clients): Agreements, Contracts. Upload the final PDF (up to 10 MB) to the private R2 bucket under sign/, add up to 6 signers (name and email, UNS included), make one private link per signer, see Not sent, Sent, Viewed, Signed, Link off, Link expired. New link (the old one says "switched off"), Switch off, Remove (only before anyone signs), Withdraw, Delete (only if nobody signed). The sample cards stay below, marked as prototype data.
- Signer page /app/s/<token>: no sign-in, the link token is the only credential (sg_ plus 64 hex, only a hash stored), works 7 days. Shows the PDF with the pdf.js copy on this site, works out the file's SHA-256 in the browser, then: optional email code (6 digits, 10 minutes, 5 tries, 3 sends an hour), tick "I agree to sign this electronically", type the full name, draw the signature with a finger, Sign. Built with textContent only.
- Evidence per signer: typed name, email, time (UTC), IP, browser name, consent time, first opened time, the SHA-256 the page showed (must match the stored one), whether the email code was checked, the signature image (JPEG in R2) and its hash.
- When the last person signs: the signed PDF is the original bytes untouched plus a certificate page (who, when, IP, device, code, hash, signature), added as a PDF update, kept in R2 under sign/, never in git. Both sides download it: founders from Contracts, each signer from their link for 30 days after it is complete.
- Security: rate limit on wrong tokens (shared with approval links), x-uns header and same origin on every write, size limits, one signature per person even with requests at the same moment, ids from another agreement are 404, HTML in names and titles stays text.
- Limits: PDFs saved with a compressed index or a password are refused with a plain reason (Chrome's Save as PDF works; all six agreement templates and Katarzyna's draft were checked and pass). The signature sits on the certificate page, not drawn on the agreement's own signature lines.
- Decisions, confirmed by Tabish on 4 Dec 2026: founders (Tabish, Ali, Mehak) can all create links; the email code is a per agreement switch, on by default; links last 7 days; download after signing lasts 30 days; the signature sits on the certificate page.
- Migration 0032_sign (adds sign_docs, sign_signers, sign_old_links). Not applied anywhere yet.
