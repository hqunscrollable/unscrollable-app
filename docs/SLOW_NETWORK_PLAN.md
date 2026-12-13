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

**Stage 2. One shared data layer.**
- One `U.api` for every screen: a time limit, retry with growing waits, no copies of the error text.
- Each response is saved on the phone. Screens draw saved data at once, show "saved 5 min ago", and update when fresh data arrives.
- The service worker saves every data call, not just two. Signing out clears it.
- Test: with the connection cut after one visit, every screen still opens with its saved data.

**Stage 3. Edits that survive a bad connection.**
- Saves go into a queue on the phone, send when the signal returns, and show "waiting to send" in the meantime.
- Each save carries a unique id so a retry can never save twice. This needs a small server change, so it gets its own migration check.
- Test: change a client offline, reconnect, see it saved exactly once.

**Stage 4. Send less data.**
- Measure `/app/api/data` and each screen call first.
- Then send only what the open screen needs, in pages, and only changes since the last visit.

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
