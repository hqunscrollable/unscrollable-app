# Guide for test agents: the local UNS environment

You are testing a copy of the Unscrollable (UNS) app that runs on this computer with fake data. Your job is to find what breaks. Do not fix code. Report.

## Hard rules
- **Local only.** Only ever talk to `http://localhost:8860`, `http://127.0.0.1:8861` (fake LinkedIn), `http://127.0.0.1:8862` (fake Google) and `http://127.0.0.1:8864` (catcher for emails and Discord alerts). Never the live site `unscrollable.studio`, never any other address.
- **Do not edit any file in the repo** (`D:\Unscrollable\unscrollable-app\.claude\worktrees\local-env`). Only write your own scripts and notes under `E:\uns-local-env\agents\<your name>\`.
- **No deploying, no pushing, no git, no secrets.** Everything here is fake; the password for every local account is `test-pass-123456`.
- **Do not kill processes or restart the servers.** If the app stops answering, say so in your report and stop.
- **The PC has little memory (about 1 GB free).** Prefer API checks with Node (`fetch`). Open a browser only when the screen itself is the point, one page at a time, close it when done. Never keep more than one browser open.
- **Share the data politely.** Four other agents use the same database at the same time. Make your own records for anything destructive, start their titles and names with your tag (for example `[A3]`). Leave the seeded records alone except to read them or do harmless actions. Do not lock the seeded accounts: use the user `lockme` for lockout tests, and create new users for anything else. Send a different fake address per agent in a `cf-connecting-ip` header (for example `10.<your number>.0.<n>`) so you do not trip each other's rate limits.

## What is here
Read `E:\uns-local-env\LOCAL_ENV.md` first: the links, the private door link, the approval link, the setup link, the Save to UNS key, the ids of the seeded posts. Seed report: `E:\uns-local-env\seed-report.json`. The app's own notes: `D:\Unscrollable\unscrollable-app\.claude\worktrees\local-env\STATUS.json` (the feature list) and `src\worker.js` (the routes; read it to understand what a call should do).

Seeded people (password `test-pass-123456`): founders `tabish` (dev), `ali`, `mehak`; contractor `contractor1`; lock test `lockme`; client sign-ins `cam` (set up) and `bea` (setup link). Client A (Alex Sample) has a private door link, posts in every state, a comment plan and an image. Client C (Cam Demo) has LinkedIn connected, one approved post ready to Publish now, and one due for the automatic publish.

## How to call the API
The app answers at `http://localhost:8860/app/api/...`. Use the repo's helper: `import { login, call, ok, B, PW } from 'file:///D:/Unscrollable/unscrollable-app/.claude/worktrees/local-env/test/helpers.mjs'` with `UNS_BASE=http://localhost:8860`. `await login('tabish')` gives `{cookie}`. `await call(cookie, 'POST', '/posts', {...}, extraHeaders)`. Every write needs the header `x-uns: 1` (the helper adds it). Look at the files in `test\integration\` for examples of every area, and at `test\fake-linkedin.mjs` and `test\fake-google.mjs` for what the fakes can do.
Already done for you: `node local-env/api-sweep.mjs` calls every route as each kind of visitor with bad bodies. Its results are in `E:\uns-local-env\sweep1.txt`. Do not repeat it; go deeper where it cannot (meaning, order of steps, other people's data, real screens).
The scheduler (automatic publish, comment reminders) runs when you open `GET http://localhost:8860/cdn-cgi/handler/scheduled`.
Browser tests: Playwright is in `D:\Hired Abroad\HB_MASTER_HANDOFF\tools\survey-agents` (`createRequire('D:/Hired Abroad/HB_MASTER_HANDOFF/tools/survey-agents/package.json')('playwright')`). Phone width 390x844, desktop 1280x800.

## What to look for
Things that crash (500), wrong data shown, someone seeing what they must not see (a client seeing another client or a secret draft; a contractor doing founder things), something that works twice when it should work once, text that breaks the screen (very long, HTML, emoji, empty), buttons that do nothing, a screen stuck loading, a wrong date or time zone, a number that does not add up, a message that is wrong or unclear, steps in the wrong order that corrupt a record, anything that is slow (more than 2 seconds for a normal action).

## Your report
Write it to `E:\uns-local-env\findings\<your name>.md` and return a short version at the end. For each finding: a number, a severity (critical = data leak or takeover, high = broken feature or a 500, medium = wrong behaviour, low = polish), the area, what you did, what happened, what should happen, and the exact steps or request to reproduce (a request with its response is best). Add a short list of what you checked and found fine, so we know the coverage. Be honest: do not report something you could not reproduce, and mark anything uncertain as "unconfirmed". Keep the report to the real findings, no padding.
Stop after about 150 tool calls or when you have covered your area, whichever comes first.
