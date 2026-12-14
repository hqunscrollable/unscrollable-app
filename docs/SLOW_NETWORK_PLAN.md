# Slow network plan (draft, 13 Dec 2026)

Status: draft for Tabish's yes. Nothing in the app has been changed. UNS 1.9.33 is still on hold and not deployed.

## The problem

On slow internet and mobile data the app does not work. Seen on Tabish's phone (13 to 50 KB/s, 4.5G): the Clients screen shows grey placeholders under a "Slow connection" banner, then "Could not load clients. No connection."

## What is wrong (read from the code, 13 Dec)

1. **One big download.** The app needs 34 files, 765 KB raw, about 228 KB compressed, before anything shows. `boot.js` loads all 27 screen scripts and starts only when the last one is in. Every screen's code loads up front, even if you only open Clients.
2. **Every release throws the saved copy away.** `sw.js` names its cache after the version (`uns-shell-1.9.33`) and deletes all others. The first open after each release is a full cold download.
3. **Repeat opens still download everything.** App files use "saved copy now, refresh from the network for next time". The refresh fetches every file again each time, even if nothing changed. That uses the same thin connection the data needs.
4. **Only two data calls are saved.** `sw.js` keeps `/app/api/me` and `/app/api/data`. Every other call (clients, calendar, contracts, delivery, intake, inspire, pillars, live, analytics) goes straight to the internet.
5. **Each screen has its own loader.** At least nine screens carry their own copy of the same fetch code: no time limit, no retry, no saved data, the same "No connection" error.
6. **Edits made offline are lost.** Saving needs a live connection. Only the delivery editor retries its auto-save.
7. **Not measured yet:** the size of `/app/api/data` and of each screen's call. That needs a signed-in session.

## Baseline (speed test, 13 Dec 2026)

`node test/speed/speed.mjs bad` (50 KB/s, 400 ms per request) and `awful` (13 KB/s, 800 ms):

| | bad | awful | proposed target |
|---|---|---|---|
| First open, app files | 228 KB, 6.9 s | 228 KB, 16.8 s | 90 KB or less |
| Repeat open, nothing changed | 228 KB again | 228 KB again | 5 KB or less, usable in 3 s |
| Open after a release | 228 KB, 7.8 s | 228 KB, 17.8 s | 25 KB or less |

Every row fails on size today (the repeat-open speed check passes only because the saved copy shows first), which is the point of a baseline. The targets are proposals, Tabish decides them.

## Decisions (Tabish, 13 Dec 2026)
- Targets OK'd as proposed: first open 90 KB, repeat open 5 KB, after a release 25 KB.
- Order: Stage 1, then Stage 3, then Stage 2, then Stage 4 (the phone is mostly on mobile data, so edits that survive a bad signal come before the shared data layer).
- Queued on the WIP board (NOW.md, Queue 4). Not started. UNS 1.9.33 stays on hold.

## Plan, in stages (each stage ships on its own and the test must not get worse)

**Stage 1. Start fast and stop wasting data. BUILT 13 Dec, local only, not deployed.**
- The app opens on 10 small files (the first batch). The other 18 (screens, release notes) load right after it is on screen, in their old order. Until they arrive, those screens show a loading card, and the menu does not call them Demo. A load that fails says so with Try again. Nothing is forgotten, offline still works (the page tells the service worker to keep them).
- Files are kept on the phone by content hash. `scripts/build-assets.mjs` writes the hash of every app file into `sw.js` (`npm run deploy` runs it first, a test fails if they are stale). A file with an unchanged hash is never downloaded again, on a repeat open or after a release. Hashes are kept in `sw.js` rather than in file names, so no URL changes and nothing else needs to know.
- The update check read the 22 KB release notes every 20 seconds. It now reads `version.js`, a file of about 30 bytes.
- Security: the service worker keeps only paths named in the build, only a real answer (not a sign-in page, not a redirect), and only when the bytes match the hash. Signing out clears the saved data and the saved files, and the sign-in page clears the saved data too, so a shared phone never shows the last person's data.
- Speed test result (profile bad, 50 KB/s, 400 ms): first open 228 to 90 KB (6.9 to 3.2 s), repeat open 228 to 3 KB, open after a release 228 to 3 KB (a release that also changes live.js, the biggest first-file: 31 KB). Profile awful: first open 16.8 to 8.3 s. All rows PASS. Sizes are gzip, the real site sends brotli, so a real phone gets about 78 KB for the first open.
- Not covered yet: data calls (Stage 2 and 4), edits waiting to send (Stage 3), a real phone and the live site.

**Stage 2. One shared data layer. BUILT 14 Dec, local only, not deployed.**
- One `U.api` (`public/app/js/api.js`, first batch, right after core.js) for every screen. The ten private copies in analytics, build, calendar, clients, contracts, delivery, inspire, intake, live and pillars are gone (they now call it), and so is the clients report upload copy. One time limit (25 s; a PDF upload gets 5 minutes), reads tried again twice after 1 s and 3 s (network failure, 502, 503, 504, never after a refusal), one copy of the "No connection" text, sign-out answers go to the sign-in page. Saves are never repeated here (the outbox owns that). An answer that is not JSON no longer crashes a screen.
- The service worker (`sw.js`) now saves the list calls of the daily screens, not only `/me` and `/data`: clients, calendar, delivery (posts), inspiration, intake, pillars and analytics, each under its exact address. Each copy carries the time it was saved (`x-uns-at`). On a slow line (3 s) or no line the saved copy is answered, marked `x-uns-saved`. Nothing that holds a link or a secret is in the list (share links, publish info, admin, sign-in, signing documents, file downloads, single posts, client items and reports).
- A saved answer is drawn at once. A grey button says "Showing the copy saved 5 min ago. Tap to refresh." A fresh read follows (waits of 4, 15 and 45 s, and at once when the line comes back or the button is tapped). When it arrives the page hears `uns-fresh` with the data on it, each screen swaps it in with no second request, and the button goes away. Posts are not redrawn under a post being edited.
- Security: a signed-out answer (401) erases every saved read, so another person on the same phone never sees the last one. Sign-out and the sign-in page already cleared it (Stage 1). Saved copies hold only what the signed-in person could already read.
- Tests: `test/unit/api.test.mjs` (21), `test/unit/sw-api.test.mjs` (13), and `test/integration/saved-data.mjs` (real Chrome with the real service worker: visit seven screens once, cut the connection, reload, every screen opens with its saved data and says so, the line comes back and fresh data replaces it, a signed-out answer erases the saved reads).
- First open is one file larger (api.js, about 2 KB gzip). Speed test numbers are in the notes below.
- Not covered: single post, client items and report views (they go to the network as before and show Try again); Contracts (signing links stay off the phone); a real phone and the live site. A saved copy can be a few minutes old and the button says so.

**Stage 3. Edits that survive a bad connection. BUILT 13 Dec, local only, not deployed.**
- Every save from the app now carries a random key (`x-uns-key`). The server (`withIdem` in `src/worker.js`, table `idem`, migration `0040_idem.sql`) does a keyed save once: a repeat gets the first answer back (`x-uns-replay: 1`) and changes nothing. Keys belong to one signed-in person, are refused if reused for a different request, and are removed after 3 days. Sign-in, sign-out, password, 2FA, admin, uploads and Claude tokens never use keys.
- `public/app/js/outbox.js` (first file of the later batch, so the first open stays at 90 KB) wraps `fetch` for `/app/api`. A small, repeatable update that cannot reach the server (no signal, 25 s with no answer, or a 502/503/504) is kept on the phone, answered to the screen as "saved" (202), shown as a black "N waiting to send" button, and sent in order when the phone is online, the app returns to the front, a later save works, or on a timer (5 s growing to 60 s). Two edits to the same thing are merged.
- What may wait: edits to a client, task, lead, pillar, calendar item, inspiration, template, watch item, radar, inbox item, intake form, a post (text, dates, never its status), post numbers/takeaway/comment plan, the LinkedIn headline, a client "touch" and a comment-plan tick. What never waits (it fails as before, "No connection"): creating anything, deleting, sending, publishing, approving, uploads, sign-in. Reason: those need an answer from the server (a new id, an email going out) or cannot be taken back.
- A refused edit (the server says no when it finally gets it) moves aside with its words and the button turns into "not sent, tap to copy it". Nothing is dropped silently. A full list (50) or full phone storage fails the save honestly.
- Security: a waiting edit is sent only by the person who made it (same user id). Signing out sends what is waiting if it can, then clears the list; the sign-in page clears it too, so a shared phone never sends the last person's edits. A changed list cannot send a publish, approval or anything outside the allowed list (checked again at send time).
- Tests: `test/unit/outbox.test.mjs` (19), `test/integration/idempotency-api.mjs`, `test/integration/outbox-offline.mjs` (real Chrome: edit with no connection, reconnect, saved once; a save the server did but the phone never heard about is done once; waiting edits survive closing the page; sign-out clears them).
- Not covered: a real phone and the live site; creating things with no signal (needs Stage 2's saved data layer so the new item can show before the server gives it an id); an edit that waits for hours can overwrite a newer change made on another device (the server has always kept the last save, as before). The migration `0040_idem.sql` must be applied before the Worker is deployed.

**Stage 4. Send less data. BUILT 14 Dec, local only, not deployed.**
- Measured first (`test/integration/payload-size.mjs`, a busy test account: 300 leads, 600 tasks, 40 clients, 150 posts; the test data repeats itself, so real gzip sizes will be larger): `/data` 462 KB raw (20 KB gzip), `/delivery` 261 KB raw (7 KB gzip), calendar month 46 KB raw, clients 25 KB raw, intake 15 KB raw, the rest under 4 KB. `/data` was downloaded in full on every open and again after every save.
- Built: a content tag (`ETag`, a hash of the answer) on the nine daily list reads (`/me`, `/data`, clients, delivery, calendar, pillars, inspiration, intake, analytics). The service worker keeps the tag with the saved copy and presents it on the next read. If nothing changed the server answers an empty 304, the saved copy is the fresh answer and its age starts over. A repeat open now costs a few hundred bytes for each list instead of the whole list. Only exact GET paths get a tag, never a save, an error, a file or a signed-out call; a tag only matches the same person's same content; the page still sends `no-store`, so the browser's own cache never keeps the data (the saved copy lives only in the service worker store that sign-out clears).
- Tests: `test/integration/etag-api.mjs` (tag on every list, 304 on match, new tag after a change, no 304 across people or signed out, no tag on saves or private paths), seven more in `test/unit/sw-api.test.mjs` (tag kept, presented, 304 treated as fresh, fresh read conditional, no condition without a tag, hung line still gives the saved copy, 401 still erases).
- Cost: the first open stays at 90 KB (the section dividers in live.js were removed to pay for it).
- Also built: `/data` no longer sends tasks finished more than 30 days ago (open tasks are never left out, a task finished with no date stays, a task opened again comes back). The answer carries `tasks_hidden`, and the Tasks screen says "N finished tasks older than 30 days not loaded" when Show done is on. This changes what the Done list shows, so it is the one behaviour change in Stage 4.
- Also built: saves in a row read `/data` once, plus once more for whatever was saved meanwhile (before, every save read the whole of `/data`). A fresh read asked for during a read is kept for the repeat.
- Tests: `test/integration/data-trim-api.mjs` (8), `test/integration/reload-once.mjs` (real Chrome: six reloads at once read at most twice, reloads in a row are each read, the Tasks note shows, the ancient task is not listed).
- Not built, on purpose: sending only the changed rows of a list that changed. The content tags already make an unchanged list cost almost nothing, and row-by-row changes need a change log on the server for every list, which is a larger and riskier change than the gain on a phone. Revisit only if the real-phone check shows lists changing often and being large.
- Still true: the first open stays at 90 KB (section divider comments were removed from live.js to pay for the tags and this).

Move the screens over one at a time, starting with Clients, Leads and Tasks (the ones used daily on the phone).

## Rules for the work

- Test driven: the speed test and the offline tests are written before each stage, then a security pass (the saved data is private client data, so signing out must clear it, and a shared phone must not show another account's data).
- Keep it boring: plain files, no new build tools until Stage 1 proves it needs one.
- Ask before anything outward: nothing is deployed or pushed without Tabish's yes. 1.9.33 stays on hold unless he says otherwise.
- The WIP board allows two active jobs and one build. This plan replaces something or waits in the queue.

## How to run the speed test

```
node test/speed/speed.mjs bad
node test/speed/speed.mjs awful
```

It starts its own slow local server from `public/` (limited speed, delay per request, gzip), uses real Chrome and the real `sw.js`, and needs no login. It measures the app files only. The data part needs a signed-in session on a local server and comes with Stage 2.
Needs Google Chrome and the `playwright-core` package in `D:\Projects\brand\tools\render`.
