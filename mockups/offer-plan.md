# UNS menu v4: offer structure, catalog and upsells (plan)

Status: plan for a mockup only. No app or site code. Prices are samples until Tabish confirms.
Built from: what UNS already made for a real client (growth deck, profile audit, guide makeover, motion infographics, banner, booking and domain plan, guides library, audit funnel, voice notes) and the competitor read of linkontrack.com. Our names, prices and look are our own. Never copy theirs.
Client features stay neutral: no client name anywhere on the page.

## 1. The idea in one line
Every item on the menu is something we have already delivered once. The app is how all of it reaches the client.

## 2. Offer structure (the psychology, honest version)
| Lever | How we use it | Honesty rule |
|---|---|---|
| Free first step | "Free profile audit" (already live as the audit intake link). Ends with a paid next step. | The audit is real, not a lead trap. |
| Low entry offer | "Voice DNA profile" $149. The full price is credited if they buy any plan within 30 days. | Credit is real and shows on the first invoice. |
| Three plans, middle one marked | Get found, Get booked, Full growth. Middle tagged "Our pick". Full growth shown first on desktop as the anchor. | Say "Our pick", never "Most popular" until we have data. |
| Bundle saving | Each plan shows "Bought one by one: $X" crossed out next to the plan price. | The sum must be the real sum of the menu prices. |
| Order bump | One tick box above "Get my quote link": "Add a banner and photo, $149". | One bump only. |
| Upsell after yes | On the quote link, after "Yes, start my plan": one card offering the next logical item (website if they have none, outreach if they have posts). | Skippable with one tap, shown once. |
| Down-sell | "Need just one thing?" list of single items. | Same prices as in plans. |
| Commitment discount | Monthly items: "Pay 3 months up front, save 10%". | Shown as a toggle, not default. |
| Risk reversal | "If you do not approve your first 3 posts, we rewrite them free." | No promise of leads, followers or jobs. |
| Honest scarcity | "We take 2 new founders a month." | True to the pilot plan. Remove when no longer true. |
| Founding price | "Founding client price, in return for a case study" line on plans. | Only while the pilot runs. |

## 3. The catalog (plain names, sample USD prices)
Group by what the client wants, not by how we make it. Each group has an app icon from core.js.

### Profile (icon: person)
| Item | What they get | Price | Type |
|---|---|---|---|
| Free profile audit | A score, 3 fixes, as a PDF | Free | once |
| Voice DNA profile | How you write and speak: words you use, words you avoid, tone, 3 sample posts. Every post we write follows it. | $149 (credited) | once |
| Profile rebuild | Headline, About, Featured, experience rewritten for your buyer | $399 | once |
| Banner and photo | Banner 1584 x 396 and a matching profile photo crop | $149 | once |

### Posts (icon: file)
| Posts | Written in your voice, with visuals, you approve each one | 8 / 12 / 16 a month: $590 / $790 / $990 | monthly |
| Motion infographic | One animated post (MP4, GIF, PNG) | $199 | once |
| Lead magnet guide | Your guide or checklist rebuilt as a branded PDF | $249 | once |
| Comment plan | Daily comments on the right people's posts | $290 | monthly |

### Outreach (icon: target)
| Outreach | A list of the right people, connection notes and DMs sent by hand, weekly report | $900 | monthly |
| DM scripts | Your DM path from first comment to booked call, in your voice | $190 | once |

### Website (icon: globe)
| Booking page | One page with qualifying questions before someone books you | $490 | once |
| Personal website | Up to 5 pages, your brand, mobile first | $990 | once |
| Domain and email | Your domain, DNS and a name@yourdomain email set up | $90 | once |
| Guides library | Email-gated downloads: sign-ups, downloads and leads counted in your app | $590 + $49/month | once + monthly |
| Audit tool for your audience | A free check your visitors take (CV, profile, readiness), emails them a score, invites them to book | $790 | once |
| Checkout links | Take payment for calls or products | $190 | once |
| Website care | Updates, fixes, uptime watch | $90 | monthly |

### Strategy (icon: book)
| Growth plan | A short deck: your goal, the gap, offer and pricing options, the funnel, who does what | $490 | once |

## 4. Plans (sample)
| Plan | Contents | Bought one by one | Plan price |
|---|---|---|---|
| Get found | Voice DNA, Profile rebuild, Banner and photo | $697 | $549 once |
| Get booked (Our pick) | Get found + Posts 12 + Booking page | $1,187 once + $790/mo | $990 once + $790/mo |
| Full growth | Get booked + Outreach + Personal website + Domain and email + Guides library | $2,857 once + $1,739/mo | $2,290 once + $1,590/mo |
Sonnet must recompute every "bought one by one" figure from the catalog in code and print it, never hard-code it.

## 5. What Sonnet builds (mockup only)
File: `mockups/uns-landing-simple.html` in the billing-136 worktree. Keep everything already there (review bar, light and dark, desktop and phone, the app tour, feature grid with icons, sticky total bar, quote link view, 12 currencies with sample rates, PKR and INR round to 100).
1. Data first: one `CATALOG` array and one `PLANS` array in the script, driving every price on the page. Totals and savings are computed.
2. Menu section "Build your plan.":
   - Top: three plan cards (Get found, Get booked "Our pick", Full growth), each with crossed-out one-by-one price, plan price, 3 to 5 lines with icons, "Pick this plan". On phone they stack with Get booked first.
   - Below: "Or build your own" with the five groups as collapsible rows (Profile open by default). Each item: icon, name, one line, price, tick. Picking a plan ticks its items.
   - Free profile audit row links to "Start free audit" (dead link in mockup).
   - Monthly toggle "Pay 3 months up front, save 10%".
3. Sticky bar: Pay once, Pay monthly, a saving line when a plan applies ("You save $X"), the single order bump tick, "Get my quote link".
4. Quote link view: lines, totals, Voice DNA credit shown as a minus line when present, the risk reversal line, "Yes, start my plan", then the one upsell card, then "Ask a question first". Honest scarcity line in small type.
5. Hero line under the buttons: "Start with a free profile audit."
6. Style: same tokens, type sizes and spacing as now (the smaller set). Periwinkle accent only. No new colours, no gradients, no em dashes, no LinkedIn icon files, no hook logo, wordmark stays plain text.
7. Icons: only from `public/app/js/core.js` IC set (globe, book, person, file, target, layers, receipt, chart, cal, check, users, inbox, bell, lock). If one is missing, reuse the nearest, do not draw new ones.

## 6. Checks before sending
- Get booked selected: once $990, monthly $790, saving shown equals one-by-one minus plan.
- Order bump adds $149 once. 3-month toggle shows monthly x 3 x 0.9 as "up front".
- Voice DNA credit appears on the quote and totals do not go below zero.
- Light and dark, desktop and phone (390px): no sideways scroll, nothing cut off, all icons drawn.
- PKR totals round to 100.
- No em dashes in visible text (search for the long dash character).
- Screenshot desktop dark menu and phone light quote, send the file to Tabish with SendUserFile.

## 7. Questions for Tabish (do not block the mockup)
1. Real prices for each item, and the founding discount.
2. Is "Voice DNA profile" the name, and is $149 credited right?
3. Can we say "2 new founders a month"?
4. Website items: do we build on our Cloudflare or the client's own account?
5. After "Yes, start my plan": first invoice in Billing, or a booked call first?

## 8. New Year deal (added 15 Dec 2026)
Dates: soft launch stays 20 Dec 2026. Public launch moves to 10 Jan 2027. The deal runs through the soft launch window.
Idea: every item shows the typical market price crossed out, then our New Year price (the prices we charge now). The saving is computed, never typed.
Honesty rules:
- Label the crossed-out price "Typical agency price", never "Was". We have not charged it before.
- The market figure comes from published 2026 agency prices (internal source: a LinkedIn agency's public price list: profile $249, 12 posts designed $599, 16 posts written $699, designed plus written $1,399, outreach $1,499 a month, full profile management $2,999 a month, website $599, website care $100 a month). Do not name the source on the page.
- Show a crossed-out price only where the market figure is higher than ours. Where ours is higher (profile rebuild $399, personal website $990), show no anchor, and flag it to Tabish.
- The deal needs a real end date. Default shown: "Ends 10 Jan 2027, when we launch". Tabish to confirm. What happens after is his call: do not write "prices go up" until he confirms it is true.
- Plans: "Bought one by one" stays, plus the market column. Savings shown as "You save $X against typical agency prices".
Build: add `MARKET` (USD) to each CATALOG item and plan, a "New Year deal" chip on the menu header with the end date, crossed-out market price next to each price, a total "Typical agency price" line in the sticky bar and the quote link, and a Deal on/off toggle in the review bar so Tabish can see the page with and without it. Same tokens, no gradients, no countdown timers, no fake urgency.
