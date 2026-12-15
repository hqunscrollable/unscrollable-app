# Save to UNS: Chrome Web Store package

Status: DRAFT, not submitted. Nothing here is live. Tabish creates the developer account and pays the one-time fee himself.

## The file to upload

`docs\web-store\save-to-uns-store.zip` (version 1.2.3; rebuild any time with `node scripts/pack-extension.mjs --store`).
It is the same extension as the download in the app, with two differences the store wants: `manifest.json` sits at the top of the zip, and the dev-only `http://localhost/*` permission is removed.

Every new version: raise `version` in `extension\manifest.json`, run `node scripts/pack-extension.mjs` (app download) and `node scripts/pack-extension.mjs --store` (store), upload the store zip in the dashboard, Publish. Testers get it automatically within hours to a day.

## Account steps (Tabish)

1. Go to the Chrome Web Store developer dashboard, sign in with the Google account that should own it (use the hq.unscrollable account, not a personal one), accept the terms and pay the one-time registration fee ($5).
2. Add your contact email and verify it (the dashboard asks for this before publishing).
3. New item, upload the zip.
4. Store listing tab: paste the text below.
5. Distribution tab: Visibility = Private. Add Ali's, Mehak's and your Google account emails as trusted testers (a Gmail address is fine). Do NOT choose Public.
6. Submit for review. Review usually takes a few days. Check the dashboard for questions from the reviewer.

## Listing text

**Name:** Save to UNS

**Summary (132 characters max):**
Save a LinkedIn post, its text and images to your Unscrollable app in one click. Private to the Unscrollable team.

**Category:** Productivity

**Language:** English

**Description:**
Save to UNS is the Unscrollable team's tool for keeping LinkedIn posts in the Unscrollable app.

Under every post on LinkedIn it adds two small buttons:
- Save to UNS: saves the post as one of ours or a client's, with its text and images.
- Inspiration: saves a post we like, from anyone, to the Inspiration board.

On a post's analytics page it can save that post's numbers. On the Post performance page it can save the numbers of every post in the list with one press, and on a profile's Activity page it can save every post you can see.

It only acts when you press a button. It never posts, likes, comments or sends anything on LinkedIn, and it does not read your messages. It sends what you chose to save only to your own Unscrollable app, using a personal button key made in the app (My account, Save to UNS button).

This extension is private. It works only with an Unscrollable account.

## Single purpose

Save a LinkedIn post (text, author, link, images, or its analytics numbers) that the user chooses to the user's own Unscrollable app account.

## Permission justifications (the dashboard asks for each)

- **storage:** keeps the user's personal button key and the app address on the user's own computer, so they do not retype them.
- **https://www.linkedin.com/\*:** the extension adds its buttons to LinkedIn pages and reads the one post the user presses a button on (text, author, link, images). It reads nothing until a button is pressed.
- **https://media.licdn.com/\*:** downloads the images of a post the user chose to save, so the app keeps its own copy.
- **https://unscrollable.studio/\*:** sends the saved post to the user's Unscrollable app account.
- **Remote code:** none. All code is in the package. Nothing is loaded or run from the internet.
- **Host permission reason in one line (if a single box):** adds the Save buttons on LinkedIn and sends the chosen post to the user's own Unscrollable account.

## Privacy practices tab

- **Does the extension collect user data?** Yes, only what the user chooses to save.
- **Data types:** Website content (the post's text, images, author name and link, and analytics numbers the user saves); Authentication information (the personal button key, stored on the user's computer and sent only to the Unscrollable app).
- **Certify:** not sold to third parties; not used or transferred for purposes unrelated to the single purpose; not used for creditworthiness or lending.
- **Privacy policy URL:** https://unscrollable.studio/privacy (has a section on this extension; needs the 1.9.35 privacy page change deployed first, see below).

## Things to do before submitting

1. DONE: the privacy page section is live at https://unscrollable.studio/privacy (deployed with 1.9.36, checked 15 Dec 2026).
2. Screenshots: DONE, in `docs\web-store\screenshots\` (1280x800): `1-settings`, `2-buttons`, `3-privacy`. Built to the UNS brand rules (Plus Jakarta Sans ExtraBold and Inter, periwinkle, ink and wash grounds, flat cards, the UNS mark) from `docs\web-store\creatives\`; rebuild with `node docs/web-store/creatives/render.mjs`. They show the extension's own buttons and settings box, never LinkedIn or other people's posts. Optional: one real screenshot of the buttons under one of Tabish's own posts.
3. Small promo tile: DONE, `promo-tile-440x280.png` in the same folder (optional for a private listing).
4. Test the store build once: unzip `save-to-uns-store.zip`, in Chrome open chrome://extensions, turn on Developer mode, Load unpacked, pick the folder. Confirm the buttons show on LinkedIn and Save works.

## Risks to know

- LinkedIn's terms restrict automated scraping. This tool acts only on a post the user presses a button on, which is the safest shape, but Google or LinkedIn could still question it. Private visibility keeps it low profile.
- Review can reject a version. Keep the previous zip (the app download) as the fallback.
- If the owner account is lost the listing is hard to move. Use the shared hq.unscrollable account and note it in the accounts map.
