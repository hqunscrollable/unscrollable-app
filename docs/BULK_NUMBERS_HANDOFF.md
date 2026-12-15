# Bulk numbers button (1.9.37), work in progress, handed to UNS delivery

Goal: one press on LinkedIn's Post performance page (linkedin.com/analytics/post-performance/) fills numbers for many posts already in UNS (Ali pulled 167).
Tabish's decision: the button presses "Load more" itself until the table stops growing.

## Done (committed locally, not pushed, not deployed)
- `src/linumbers.js`: `readLiTable(head, rows)`, `TABLE_ROWS_MAX` (50). Columns matched by header name. Dash or empty cell is no number.
- `src/worker.js`: `POST /app/api/save/numbers-bulk` (`saveNumbersBulk`). Finds each post by link, never makes posts, skips posts not live, one D1 batch, each saving is a reading.
- `extension/extract.js`: `pageKind` returns `performance` for the page; `isLoadMore(text)`.
- Tests written first: unit tests in `test/unit/linumbers.test.mjs` and `test/unit/extract.test.mjs` (pass, except the zip test until repack); `test/integration/bulk-numbers-api.mjs` (new).

## Not done
1. Run `node test/run.mjs bulk-numbers`. Last run before I stopped: 3 checks were failing, 2 of them my test bugs (already fixed in the file), result of the re-run unknown.
2. `extension/content.js`: add `performanceBar` (kind `performance`): press Load more (find a button with `X.isLoadMore(text)`, wait about 1.2 s, stop after 3 presses with no new rows or 60 presses), read the `table`: head = `th` texts, rows = `{ url: X.analyticsPostUrl(row link href), cells: each td innerText clipped to 40 chars }`, send in chunks of 25 as message `bulknumbers`.
3. `extension/background.js`: handle `bulknumbers` -> `call(s,'POST','/save/numbers-bulk',{head,rows})`; sum the counts.
4. Extension 1.2.3 in manifest, update the version assertion in `test/unit/extract.test.mjs`, repack both zips (`node scripts/pack-extension.mjs` and `--store`).
5. Release note in `public/app/js/releases.js` (1.9.37), `node scripts/build-assets.mjs`, sw.js V label to 1.9.37, full `node test/run.mjs`, security pass.
6. Deploy only after Tabish says yes (backup first, no migration needed).
Unverified: how many rows the real page holds after Load more; not tried on Ali's account.

Version number: Billing (branch billing-136) also wants 1.9.37 at merge. Whichever merges second takes the next number; check STATUS.json on main first.

## 15 Dec 2026 update [delivery]
DONE and LIVE: 1.9.37 (version 4ca34950, merged ff into main, pushed, deployed, no migration). Contains Save all numbers to UNS (extension 1.2.3) and post format detection (src/postformat.js: picture = static, 2+ pictures or PDF = carousel, GIF never guessed, hand-set formats never overwritten; the button reports video, document and article hints). npm test 2992 passed.
Live data fixed with backups on E:\_private-backups\uns-db-backups: 34 formats (scripts/fix-formats.mjs, dry run by default, --apply writes) and 223 funnel stages. Left: 20 posts (wide picture or GIF) for Tabish to set by hand, 6 posts with no stage.
Chrome Web Store: item "Save to UNS" 1.2.3 submitted Private, Pending review (ID hkecilapbfgbjpbjdgoaamdjbmjpjnni). Files in docs/web-store.
NOT VERIFIED: the button on the real LinkedIn Post performance page (row count, post link per row, video/document/article selectors). Tabish to try it, then fix what it shows.
NOT PUSHED: local edits to docs/web-store/LISTING.md, PASTE-THIS.txt, STATUS.json and this note; commit and push only with Tabish's yes. Billing (billing-136) still wants 1.9.37: it must renumber to 1.9.38.
