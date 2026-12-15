// The audit intake page for a lead, in real Chrome on a phone sized screen: one question per screen, taps, limits, Back, a saved draft,
// the send, and the Ladder auditor link. Every name is made up. Skips (does not fail) when no Chrome or playwright-core is on this computer.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { ok, done, login, call, sqlRows, B } from '../helpers.mjs';

let chromium;
try { chromium = createRequire('D:/Projects/brand/tools/render/package.json')('playwright-core').chromium; } catch { /* no playwright here */ }
const chrome = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'].find((p) => fs.existsSync(p));
if (!chromium || !chrome) { console.log('SKIP intake-page: no playwright-core or Chrome on this computer'); process.exit(0); }

const tab = (await login('tabish')).cookie;
const made = await call(tab, 'POST', '/audit-intakes', { name: 'Robin Example' });
const url = made.j.url, id = made.j.id;
const browser = await chromium.launch({ executablePath: chrome, headless: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
const page = await ctx.newPage(); const errs = [], posts = [];
page.on('pageerror', (e) => errs.push(String(e.message)));
page.on('dialog', (d) => { errs.push('dialog: ' + d.message()); d.dismiss(); });
page.on('request', (r) => { if (r.method() === 'POST') posts.push(r.url()); });
const h2 = async () => (await page.locator('h2').count()) ? (await page.locator('h2').first().innerText()) : '';
const next = () => page.locator('.foot .primary').last();
const pick = (label) => page.locator('.opt', { hasText: label }).first().click();
const SHOT = process.env.UNS_SHOTS || '';
const shot = async (n) => { if (SHOT) await page.screenshot({ path: SHOT + '/' + n + '.png' }); };

await page.goto(url, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('h1');
ok('the welcome screen greets by first name and counts the questions', /Hi Robin/.test(await page.locator('h1').innerText()) && /questions, mostly taps/.test(await page.locator('.sub').innerText()));
ok('the progress bar is there and starts at 0', (await page.locator('[role=progressbar]').getAttribute('aria-valuenow')) === '0');
ok('no horizontal scroll on a phone', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
await shot('1-welcome');
await page.locator('.btn.primary').click();

// 1 name: prefilled from the link, required
await page.waitForSelector('h2');
ok('question 1 is the name, already filled in, one question on the screen', /call you/i.test(await h2()) && (await page.locator('input').first().inputValue()) === 'Robin Example' && (await page.locator('h2').count()) === 1);
ok('the step counter says Question 1 of N', /^Question 1 of \d+$/.test(await page.locator('.step').innerText()));
await page.locator('input').first().fill(''); ok('an empty required name cannot go on', await next().isDisabled());
await page.locator('input').first().fill('Robin Example'); await next().click();

// 2 profile link: needs a LinkedIn link
await page.waitForSelector('input[type=url]');
ok('question 2 asks for the profile link', /LinkedIn profile link/.test(await h2()));
await page.locator('input[type=url]').fill('https://evil.example/in/robin');
ok('a link that is not LinkedIn is refused in words and cannot go on', (await next().isDisabled()) && /does not look like a LinkedIn link/.test(await page.locator('.fld small').innerText()));
await page.locator('input[type=url]').fill('https://www.linkedin.com/in/robin-example/'); ok('a LinkedIn link goes on', !(await next().isDisabled())); await next().click();

// 3 intent: multi, required, limit 3, the Ladder auditor is a choice
await page.waitForSelector('.opt');
ok('question 3 is what they are here for, with the Ladder auditor as a choice', /here for/i.test(await h2()) && (await page.locator('.opt', { hasText: 'Ladder auditor' }).count()) === 1);
ok('a required multi question cannot go on with nothing picked', await next().isDisabled());
await pick('free look'); await pick('Ladder auditor');
ok('two taps pick two, shown as pressed, count says 2 of 3', (await page.locator('.opt[aria-pressed=true]').count()) === 2 && /2 of 3 picked/.test(await page.locator('.count').innerText()));
ok('the Ladder auditor note appears', /Ladder auditor/.test(await page.locator('.say').innerText()));
await pick('learn how'); ok('at the limit the rest are switched off', (await page.locator('.opt:disabled').count()) === 2);
await pick('learn how'); ok('tapping a pick again takes it off', (await page.locator('.opt[aria-pressed=true]').count()) === 2 && (await page.locator('.opt:disabled').count()) === 0);
await shot('2-intent');
await next().click();

// 4 goal, then the milestone note
await page.waitForSelector('.opt'); ok('question 4 is the goal', /want LinkedIn to do/i.test(await h2()));
await pick('More inbound clients'); await pick('be known'); await next().click();
await page.waitForSelector('.display'); ok('a short note in our voice follows', /Thank you/.test(await page.locator('.display').innerText()));
await page.locator('.btn.ghost').click(); await page.waitForSelector('.opt'); ok('Back from the note returns to the goal with picks kept', /want LinkedIn to do/i.test(await h2()) && (await page.locator('.opt[aria-pressed=true]').count()) === 2);
await next().click(); await page.locator('.display').waitFor(); await page.locator('.foot .primary').click();

// 5 reach with Other write-in
await page.waitForSelector('.opt'); ok('question 5 is who they want to reach', /find you/i.test(await h2()));
await pick('Founders'); await pick('Someone else');
await page.locator('input.other').fill('Fintech CTOs'); ok('Other opens a write-in', (await page.locator('input.other').inputValue()) === 'Fintech CTOs'); await next().click();

// 6 offer: optional, can be skipped
await page.waitForSelector('.opt'); ok('question 6 is optional, so the button says Skip', /offer/i.test(await h2()) && /^Skip$/.test(await next().innerText()));
await next().click();

// 7 scale
await page.waitForSelector('.scale'); ok('question 7 is a 1 to 5 scale', /feel about your profile/i.test(await h2()) && (await page.locator('.num').count()) === 5);
await page.locator('.num', { hasText: '2' }).click(); ok('the scale picks one', (await page.locator('.num[aria-pressed=true]').count()) === 1 && /usually fixable/.test(await page.locator('.say').innerText())); await shot('3-scale'); await next().click();

// 8 tried, 9 stuck
await page.waitForSelector('.opt'); ok('question 8 is what they tried', /tried/i.test(await h2())); await pick('Posting'); await next().click();
await page.waitForSelector('.opt'); ok('question 9 is what is in the way', /getting in the way/i.test(await h2())); await pick('no time'.replace('no time', 'have the time')); await pick('no reach'.replace('no reach', 'get no reach')); await next().click();
await page.locator('.display').waitFor(); ok('the second note shows', /Almost there/.test(await page.locator('.display').innerText())); await page.locator('.foot .primary').click();

// 10 to 12 free text, then reload to prove the draft is kept
await page.waitForSelector('input.in'); ok('question 10 is the headline', /headline/i.test(await h2()));
await page.locator('input.in').fill('Head of Growth'); await next().click();
await page.waitForSelector('textarea'); await page.locator('textarea').fill('<img src=x onerror="window.__xss=1">A post I like'); await next().click();
await page.waitForSelector('input.in'); ok('the last question says Skip and send when empty', /Skip and send/.test(await next().innerText()));
await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForSelector('h2');
ok('after a reload the draft is back on the same question, answers kept', /reach you/i.test(await h2()));
await page.goBack(); await page.waitForSelector('h1');
ok('Back from there goes to the welcome screen, which offers to continue', /Continue where I left off/.test(await page.locator('.btn.primary').innerText()) && (await page.locator('.skip', { hasText: 'Start over' }).count()) === 1);
await page.locator('.btn.primary').click(); await page.waitForSelector('input.in');
ok('Continue lands on the last question again', /reach you/i.test(await h2()));
await page.locator('input.in').fill('robin@example.com'); await shot('4-last');
ok('the last button now says Send', /^Send$/.test(await next().innerText()));
await next().click();

// sent
await page.waitForSelector('.tool');
ok('the thank you screen shows the Ladder auditor as a plain link that opens safely', await page.evaluate(() => { const a = document.querySelector('.tool a'); return a && a.href === 'https://rungcheck.tabishhassan.com/' && a.target === '_blank' && /noopener/.test(a.rel) && !a.href.includes('?'); }));
ok('they asked for it, so the card says Here is the Ladder auditor', /Here is the Ladder auditor/.test(await page.locator('.tool b').innerText()));
await shot('5-thanks');
const row = sqlRows("SELECT answers, submitted_at FROM audit_intakes WHERE id = '" + id + "'")[0]; const A = JSON.parse(row.answers);
ok('the answers are saved as picked, in order', row.submitted_at && A.intent.join() === 'audit,auditor' && A.goal.join() === 'clients,known' && A.reach.join() === 'founders,other' && A.reach_other === 'Fintech CTOs' && A.feel === 2 && A.stuck.join() === 'time,reach' && !('offer' in A) && A.contact === 'robin@example.com', A);
ok('what was typed stays text: no script ran, no dialog', (await page.evaluate(() => window.__xss)) === undefined && errs.length === 0, errs);
ok('the draft on the phone is cleared once sent', (await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('uns-intake-')).length)) === 0);
ok('only one answer was sent', posts.filter((u) => u.includes('/intake-link/')).length === 1, posts);
await page.goBack().catch(() => {}); await page.waitForTimeout(200);
ok('Back does not leave the thank you screen', (await page.locator('.tool').count()) === 1 || (await page.locator('h2').count()) === 0);

// a second open of the same link says it was filled in
const p2 = await ctx.newPage(); await p2.goto(url, { waitUntil: 'domcontentloaded' }); await p2.waitForSelector('h2');
ok('opening the link again says it was already sent', /Already sent/.test(await p2.locator('h2').innerText()) && !(await p2.content()).includes('Fintech'));

// founders see it
const got = (await call(tab, 'GET', '/audit-intakes/' + id)).j;
ok('founders see the readable answers and the start of the audit form', got.view.some((v) => v.label === 'Here for' && /Ladder auditor/.test(v.text)) && got.doc.person.url.includes('linkedin.com/in/robin-example'));

// a broken link
const p3 = await ctx.newPage(); const r3 = await p3.goto(B + '/app/i/ii_' + '0'.repeat(48)); ok('a wrong link is 404', r3.status() === 404);
await browser.close();
done('intake page');
