# [main] Handover 1.9.20 Download the creative (written 2026-12-01 late)

Worktree: D:\Unscrollable\unscrollable-app\.claude\worktrees\download-creative, branch download-creative, commit 37e3fbf on top of main 76ff936 (1.9.19 live).
State: BUILT, NOT deployed, NOT merged to main, NOT pushed. No migration.

What it does: a Download button for each image and PDF. Founders: post editor, Visual block. Clients: under the preview on the approval link (review.js) and in their space (door.js, fetched with the door header and saved from memory). Server: ?download=1 on /posts/:id/files/:fid, /review/:tok/files/:fid, /door/files/:fid gives Content-Disposition attachment with a cleaned name that keeps its real ending (src/files.js downloadName, contentDisposition). Same access rules as viewing.

Tests (written first, seen failing, then passing): test/unit/download.test.mjs (8), test/integration/download-api.mjs (19 checks incl. security: signed out, contractor, other post, other client, founder session on door, wrong link, header injection in names). Unit 312 pass. `node test/run.mjs download` passes.
Full npm test: was running on ports 8951-8958 when the limit hit. Re-run it ALONE: UNS_TEST_PORT=8951 UNS_TEST_LI_PORT=8956 UNS_TEST_SITE_PORT=8957 UNS_TEST_G_PORT=8958 npm test

Preview: Tabish got two screenshots (editor, approval link on phone). Waiting for his OK.
Local preview server may still run on port 8961 (scratch db in %TEMP%\uns-pv-1920). Stop it when done.

Deploy (only after green AND Tabish says go; another session, the launch page fork, may be moving main, so agree the order first):
1. merge download-creative into main (fast-forward if main has not moved, else merge and re-run tests)
2. backup: node scripts/backup-db.mjs E:\_private-backups\uns-db-backups
3. $env:XDG_CONFIG_HOME = "E:\_wrangler-unscrollable"; no migration; node scripts/hq-sync.mjs; npm run deploy
4. check live sw.js says uns-shell-1.9.20, mark STATUS live, add a [main] line to D:\Projects\_hq\SYNC_REPORT.md, redeploy, push.

Found: CLAUDE.md gives ONE port range per account (main 8931-8938), but several main-account sessions run tests at once. The launch page session used 8931 at the same time as me, so my test hit its server. Suggest: one range per session, or run.mjs picking free ports itself.
