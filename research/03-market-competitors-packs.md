# 03 - Market, competitors, packs and feature priority

Date: 2026-11-29. Input: `docs/00-product-brief.md`. Every competitor or market figure has the URL of the page it came from, and each page was opened on this date. "Unverified" marks figures I could not confirm on a primary page. USD figures are as listed; INR conversions are not given because I did not verify an exchange rate.

## Summary

- **Face-recognition photo delivery is crowded and cheap in India.** Kwikpic, Kamero, FotoOwl, Photomall and AccioPix already sell selfie-based "find my photos", mostly to photographers, starting from about ₹500 a month or ₹0.20 a photo. Face-match is a feature everyone else already has, not something that sets us apart, and it is right to leave it out of launch.
- **The closest Indian competitor on the host side is Weddingkart,** a WhatsApp-native guest-management tool. It costs ₹4,999 or ₹8,499 per wedding plus GST, is sold mainly to event managers, and covers invites in 11 scripts, RSVP, and travel and ID collection. It anchors the price at the low end of our range.
- **The gap is real but narrow.** No product I opened puts guest-facing itinerary, menus and venues together with a **per-function, access-scoped live gallery** for a multi-day Indian wedding behind one link. Every part of that exists somewhere. Our edge has to come from putting it together well for Indian weddings and from never failing on the day.
- **Sell to planners first, couples second.** Planners have the pain (guest questions, photo chaos), buy many times a year, and Weddingkart's traction is with them. Couples and families pay once, need to be found every time, and the decision often sits with the parents.
- **Launch timing.** The 2026 peak runs 21 Nov to 15 Dec, with about 52 lakh weddings. The 2024 pattern suggests a second window from mid-January to March. That window suits pilots. The product should be hardened for the Nov-Dec 2027 peak, when load comes in spikes on auspicious dates.

## Competitor table

### India

| Product | What it does | Price (as published) | Who buys | Strengths | Gaps vs us |
|---|---|---|---|---|---|
| **Weddingkart** ([startuptalky.com](https://startuptalky.com/weddingkart-success-story/)) | WhatsApp-native guest management: Excel guest import, WhatsApp broadcasts with one-tap RSVP, AI reading of tickets and IDs, guest chatbot, invites in 11 Indian scripts, voice-AI RSVP calls in 14 languages, multi-event | Basic ₹4,999, Standard ₹8,499 per wedding, + 18% GST; Enterprise custom for 10+ weddings/yr; message packs and voice calls extra; 100% refund up to 2 days before | Event managers first (300-2,000 guests), then DIY couples | Lives in WhatsApp, no app to install, strong pre-wedding logistics, Indian languages | No shared live gallery or per-meal menus found on the page; traction is company-reported (100+ weddings, 50,000+ guests) |
| **Kwikpic** ([kwikpic.in/solutions/kwikpic-for-weddings](https://www.kwikpic.in/solutions/kwikpic-for-weddings); [App Store](https://apps.apple.com/us/app/-/id1635944378)) | Face-recognition photo sharing; guests scan a QR, take a selfie and get their photos; guest uploads kept in a separate folder | "Free forever" with paid upgrades. App Store in-app items $14.99 / $29.99 / $49.99 / $79.99. INR price list not readable (JS page): unverified | Photographers (claims 16K+ registered) and hosts | Scale (claims 250M+ photos, 1M+ downloads), mature face-match | Photo only; no itinerary or menus; per-function groups not described; App Store rating 2.8/5 (25 ratings) |
| **Kamero** ([kamero.ai](https://kamero.ai/)) | AI photo sharing, selfie search (<3 s claimed), guest uploads can be switched on, custom branded apps | No INR prices on the page; first event free, "no guest limits"; sales contact for pricing | Photographers, event organisers, schools; based in Rajkot | Indian, wedding testimonials, white-label apps | Photo only |
| **FotoOwl** ([fotoowl.ai/pricing](https://fotoowl.ai/pricing)) | AI gallery and photo selection for photographers; AI face search on all plans; guest upload listed (plan unclear) | Free (1,000 images); ₹494, ₹916, ₹1,250, ₹2,083 per month billed yearly; custom WhatsApp is an add-on | Event photographers, organisers | Very cheap per event, WhatsApp add-on | Photographer tool, not a host or guest companion |
| **Photomall** ([photomall.in comparison](https://photomall.in/en/blogs/acciopix-photo-sharing-alternative)) | Face-recognition delivery by QR, live photo display, Full HD bulk download | ₹5,569/year flat for up to 1,00,000 photos (self-reported) | Photographers and studios | Flat pricing | Photo only |
| **AccioPix** (as described by Photomall, [same page](https://photomall.in/en/blogs/acciopix-photo-sharing-alternative)) | Guests send a selfie to a WhatsApp number and get their photos | ₹0.20/photo, per a competitor's page: unverified | Small events | WhatsApp delivery | WhatsApp compresses photos (per competitor) |
| **WeddingWire India website** ([weddingwire.in/wedding-website](https://www.weddingwire.in/wedding-website)) | Free wedding website: templates, RSVP synced to guest list, menu selections, accommodation, transport and venue page, guestbook, WedShoots album for guest photos | Free | Couples | Free, well known | Generic, no per-function access or live gallery; no itinerary feature named |
| **E-invite studios** ([lbb.in](https://lbb.in/delhi/websites-wedding-invitations-online), article date not shown) | Designed digital or video invites | Wedding Wishlist from ₹200 per design or ₹999 customisation; The Murphy Studio ₹3,000-25,000; Pink Whistle Man templates from about ₹1,200 | Couples, families | Families already pay for digital invites | Static; no guest companion |

Seen in search results but not opened, so unverified: SnapdMe (Capterra says from ₹999), Memzo, WeddingNama, Wedflix, VivaHIT, Invitima, Shaadi Saga, and a Hyderabad custom-wedding-website vendor (403 on fetch; search snippet said ₹10,000-15,000+ for a premium tier).

### Global

| Product | What it does | Price | Who buys | Notes |
|---|---|---|---|---|
| **Kululu** ([kululu.com/pricing](https://kululu.com/pricing)) | Guest photo and video sharing, no app (link/QR), live photo wall, digital album, moderation on Pro | Free / Plus (~100 guests, ~500 photos) / Pro (150+ guests, unlimited); prices not shown on the page; "50% off" banner; money-back if unused | Couples, party hosts | Closest global analogue for the gallery. No itinerary, menus or functions |
| **WaldoWed** ([waldophotos.com](https://waldophotos.com/weddings/waldowed-the-guest-photocircle/)) | QR guest uploads with no app, AI face-tagging (Gold), live slideshow, video guestbook, moderation | Basic free (10 GB); Gold $49.99 (50 GB) | Couples (US) | Face-match plus guest uploads in one consumer price |
| **GuestPix** ([guestpix.com/pricing](https://guestpix.com/pricing/)) | Guest uploads with no app; Medium adds 1 digital invite and RSVP; Large adds event albums | Prices not on the page; one-time payment; hosted 12 months from the event, renewal at a discount | Couples | Shows the market sells by retention window and number of events |
| **The Guest** ([kululu.com/the-guest-photo-sharing-alternative](https://kululu.com/the-guest-photo-sharing-alternative)) | Guest album app (needed an install) | Was free after The Knot bought it; new events stopped 12 Oct 2022 (competitor's claim) | - | Free guest-photo apps die, and requiring an install hurts |
| **Pixieset** ([pixieset.com/pricing](https://pixieset.com/pricing/)) | Photographer client galleries | $0 / $8 / $16 / $24 / $40 a month (annual) | Photographers | No face recognition or guest uploads on the pricing page |
| **Pic-Time** ([pic-time.com/pricing](https://www.pic-time.com/pricing)) | Photographer galleries; face recognition and selfie search on Advanced | $0 / $5.60 / $14.70 / $29.40 a month (annual) | Photographers | Guest pre-registration, no guest uploads |
| **Cliqora** ([cliqora.com/pricing](https://www.cliqora.com/pricing)) | Client galleries with selfie search | $0 / $89 / $228 / $468 a year | Photographers | Typical of global photographer tooling |

## The gap

**What is already owned:**
- Face-match delivery is owned by Indian photographer tools, which are cheap.
- Pre-wedding guest logistics (invites, RSVP, travel, IDs) are owned by Weddingkart and WhatsApp itself.
- Basic wedding websites are free from WeddingWire India.
- Guest-upload galleries are owned globally by Kululu, WaldoWed and GuestPix, which are not built for Indian weddings.

**What nobody I opened does well:** a during-the-wedding companion for a **multi-day, multi-function** Indian wedding. That means one link with:
1. the schedule, venue and dress code for each function a guest is invited to;
2. the menu for each meal;
3. a **live gallery per function that only that function's guests can see**, so a family-only haldi stays private while the sangeet is open to everyone;
4. everything usable by a 70-year-old on a cheap Android phone with weak signal at the venue.

**Honest size of the gap: small to moderate.** Each part is easy to copy, and Kwikpic or Weddingkart could add the missing parts. What can last:
- (a) the per-function access model and Indian defaults (functions, meals, sides of the family, languages);
- (b) reliability on the day as the brand promise;
- (c) planner relationships and white-label.

**Why a buyer would choose us:**
- **Planner:** "Your guests stop calling you for timings, menus and locations, and every function has its own photo room under your brand."
- **Family:** "Everyone gets the photos the same evening, without 40 WhatsApp groups, and grandparents can use it."

AI invite parsing makes a good demo and cuts setup time, but it will not decide a purchase.

## Buyer and wedge

| Buyer | Budget | Pain | Repeat? | Verdict |
|---|---|---|---|---|
| Couple | Medium; small next to total wedding spend (CAIT: ₹7.5 lakh crore across about 52 lakh weddings in the 2026 season, [newkerala](https://www.newkerala.com/news/a/indias-wedding-season-set-generate-rs-75-lakh-645.htm)) | Photos scattered, guests confused | No | Good for direct sales; expensive to acquire |
| Parents / host family | Hold the budget in many families (unverified, from experience) | Same as the couple, plus the elders | No | They need to be reached through the couple or the planner |
| **Planner / event manager** | Charges the client; resells | Guest questions, coordinating many functions | **Yes, many weddings a season** | **Wedge.** Weddingkart's core segment ([startuptalky](https://startuptalky.com/weddingkart-success-story/)) |
| Photographer | Already pays ₹500-2,000 a month for face-match tools ([FotoOwl](https://fotoowl.ai/pricing)) | Delivery speed | Yes | Competitor or channel, not the buyer. Offer "photographer upload" into our galleries |
| Venue / hotel | Destination-wedding hotels | Guest services | Yes | Later channel (white-label) |

**Recommended wedge:** wedding planners and hospitality managers running **multi-day weddings of 150-600 guests**, starting in one city. The planner either bundles us into their fee or passes us through to the family. Run Instagram and referral sales to couples in parallel, with guests at each wedding as the funnel ("Made with ..." footer). The pilot weddings with us present should be planner-run weddings, so a pilot turns into a reseller.

This means planner accounts (one login, many weddings, volume pricing) move from "later" to **v1.1**, straight after the pilots. White-label can wait.

## Proposed packs

Prices are per wedding and include GST. Weddingkart quotes plus GST; quoting all-in is easier for families to compare. All packs include itinerary, venues with maps, per-meal menus, guest list, QR and link invites, and a per-function gallery with downloads. Final numbers depend on the cost analysis, since video and retention drive storage cost.

| | **Shagun** ₹7,499 | **Utsav** ₹10,999 (lead pack) | **Shahi** ₹14,999 |
|---|---|---|---|
| Guests | up to 150 | up to 400 | up to 800 |
| Functions | up to 3 | up to 6 | unlimited |
| Guest groups per function | No (everyone sees everything) | Yes | Yes |
| Photos | up to 3,000 | up to 10,000 | up to 25,000 |
| Video | No | Clips ≤60 s, capped | Clips ≤2 min, larger cap |
| Languages (guest UI) | English + Hindi | + 1 regional | + 1 regional |
| Co-hosts (family admins) | 2 | 5 | 10 |
| Photographer bulk upload | No | Yes | Yes |
| Gallery live after the last function | 3 months | 6 months | 12 months |
| Full-resolution ZIP export | Yes | Yes | Yes |
| Branding / printed QR standee files | Basic | Custom theme | Custom theme + planner logo |
| Day-of support | Chat | Priority chat | Named contact on function days |
| Face-match "find my photos" | - | Add-on when shipped | Included when shipped |

**Add-ons:**
- +100 guests ₹1,499
- +6 months retention ₹1,499
- Extra function ₹999
- Video upgrade ₹1,999
- Printed QR standees, delivered (price at cost plus margin)
- Face-match ₹2,999, once shipped
- Planner volume pricing: 5 weddings at 20% off, 10+ at 30% off, as prepaid credits

**Sanity check:**
- Shagun sits slightly below Weddingkart Standard (₹8,499 + 18% GST ≈ ₹10,029, calculated). Utsav sits slightly above it.
- Global consumer guest-photo apps cost about $50 (WaldoWed Gold $49.99), well under our range.
- Photographer face-match tools cost a few hundred rupees per event.

So ₹7.5-15k is only defensible as a full guest experience plus reliability promise for a multi-function wedding, not as a photo app. If pilots show resistance, the fallback is a ₹4,999 "Gallery only" entry pack. Retention windows follow GuestPix's model ([guestpix.com](https://guestpix.com/pricing/)), and a refund-before-the-event promise matches Weddingkart's (100% up to 2 days before).

**Season timing and load:**
- 2026 peak: 21 Nov to 15 Dec, about 52 lakh weddings ([newkerala](https://www.newkerala.com/news/a/indias-wedding-season-set-generate-rs-75-lakh-645.htm)).
- 2024 peak: 12 Nov to 16 Dec, with 18 auspicious dates, then a pause of about a month and a second window from mid-January to March ([Telangana Today](https://telanganatoday.com/indias-wedding-season-biz-expected-to-surge-41-pc-to-rs-6-lakh-crore-cait)). The exact 2027 dates are unverified.

What this means:
1. The 2026 peak is already under way. Don't rush; pilot in the Jan-Mar 2027 window.
2. Be load-tested and feature-frozen by about Sept-Oct 2027 for the Nov-Dec 2027 peak.
3. Load is very spiky. Many weddings fall on the same auspicious evenings, and uploads surge at the same hours (pheras, sangeet, after dinner). Plan capacity for the busiest night, not the average.
4. Sales to planners happen 2-4 months before the season (unverified, a rule of thumb). Planner outreach should run Jul-Sep 2027.

## MVP vs later

**Keep in the MVP:**
- Itinerary per function, with venue, map link, dress code and timing
- Menus per meal. Cheap to build, unique, and families like them.
- Guest list and invites by link, QR or WhatsApp
- Per-function galleries with downloads
- Packs and payment

**Add to the MVP (missing from the brief):**
1. **Guest groups per function** (family-only haldi or mehendi; bride's side vs groom's side). This is the core of the gap.
2. **Several hosts and co-admins.** Weddings are run by several family members and the planner.
3. **A WhatsApp-first share flow.** Prefilled WhatsApp messages with the link and QR, and links that open cleanly in WhatsApp's in-app browser. Use the WhatsApp Business API only if needed, since message packs cost extra even at Weddingkart.
4. **A resilient upload queue.** Uploads queue offline and retry, compress on the phone with an original-quality option, and show clear "uploaded / waiting" states. Venue network is poor.
5. **A light, low-end-Android-first, large-text "simple mode"** for elders: view the itinerary and see photos, with no login wall to view.
6. **Hindi + English UI at launch.** Regional languages (for example Telugu, Tamil, Marathi, Gujarati, Bengali, Punjabi) follow based on pilot geography. Weddingkart already supports 11 scripts, which sets the expectation.
7. **Host moderation:** delete or hide any photo, guests delete their own, report a photo. Nothing goes on the public web or gets indexed.
8. **A simple announcements banner** ("Baraat delayed 30 min"). No push notifications needed. This is high value on the day.
9. **Photographer bulk upload** into a function gallery. Professionals' photos are what guests most want.
10. **Full-resolution ZIP export** per function, so the host owns the data.

**Risky as specified, so change it:**
- **AI invite parsing as "must never break".** Invites are decorative images in mixed scripts. Make it an assistant: it pre-fills a form the host always reviews, and manual setup must always work. It is a demo feature, not a reason people buy.
- **Phone OTP for every guest.** SMS OTP costs money per message, often arrives late at venues, and is hard for elders. India's SMS route also has sender-registration (DLT) rules: unverified, check them. Use a per-wedding link plus a light login (name and phone, or WhatsApp click-to-verify). Require OTP only to upload or download, or allow it to be postponed.
- **In-app camera.** A PWA camera is worse than the phone's own camera and drains the battery. Make "upload from camera or gallery" the main path, and the in-app camera a convenience. Do not market it as a headline feature.

**v1.1 (straight after pilots):** planner accounts and volume credits, RSVP per function (Weddingkart and WeddingWire both have it, and guests and planners expect it), and a second regional language.

**v2:**
- Face-match, as a paid add-on. Competitors have it cheaply, and it brings biometric consent obligations under India's DPDP Act; specifics unverified, legal review needed.
- Travel and stay per guest
- Seating
- White-label
- Live stream link
- Gift registry
- Store apps

## Customer failure modes

Things that would make a host angry or ask for a refund, as input to the reliability plan:

1. **Guests can't get in during the function:** OTP doesn't arrive, the link breaks inside WhatsApp's browser, a QR prints wrong, or the page is too slow on 2G/3G-quality venue signal.
2. **Uploads silently lost:** a guest thinks a photo uploaded, the network dropped, and it is gone. This is the worst failure because it can't be redone.
3. **Wrong people see photos:** a family-only function's photos are visible to everyone, or photos appear in another wedding. Both are trust-ending, and the second is a scandal.
4. **Inappropriate or unflattering photos with no quick way to remove them,** or a photo that reappears after deletion.
5. **The itinerary is wrong on the day:** the AI misread a time or venue and the host didn't notice, or a last-minute change doesn't reach guests.
6. **Slowdowns at peak:** the gallery stalls while many weddings upload on the same auspicious evening.
7. **Downloads that don't work:** a big ZIP fails, photos are compressed, or downloads are slow on mobile data.
8. **Elders can't use it,** so the family falls back to WhatsApp groups and the product looks pointless.
9. **The gallery expires or storage runs out** without clear warning, or the plan's photo cap is hit in the middle of the sangeet. Never block uploads mid-function; take the overage and bill it later.
10. **Payment or unlock problems:** paid by UPI but features stay locked on the eve of the wedding.
11. **No human to reach** when something goes wrong during the function. The brief says hosts can't be expected to call us, but they will expect someone to be watching.
12. **Wrong language or script mistakes** in names and menus, which are embarrassing in front of relatives.

## Sources

Opened in this session:

- https://startuptalky.com/weddingkart-success-story/
- https://www.kwikpic.in/solutions/kwikpic-for-weddings
- https://apps.apple.com/us/app/-/id1635944378
- https://9pic.ai/compare/kwikpic/ (competitor comparison; no Kwikpic prices given)
- https://kamero.ai/
- https://fotoowl.ai/pricing
- https://photomall.in/en/blogs/acciopix-photo-sharing-alternative
- https://www.weddingwire.in/wedding-website
- https://lbb.in/delhi/websites-wedding-invitations-online
- https://kululu.com/pricing
- https://kululu.com/the-guest-photo-sharing-alternative
- https://waldophotos.com/weddings/waldowed-the-guest-photocircle/
- https://guestpix.com/pricing/
- https://pixieset.com/pricing/
- https://www.pic-time.com/pricing
- https://www.cliqora.com/pricing
- https://www.newkerala.com/news/a/indias-wedding-season-set-generate-rs-75-lakh-645.htm
- https://telanganatoday.com/indias-wedding-season-biz-expected-to-surge-41-pc-to-rs-6-lakh-crore-cait

Tried but blocked or empty: kwikpic.in/pricing (JS only), weddingkart.com (placeholder), Capterra India listings (403), happiffie.com (403), wedmegood.com e-invites (429), theguestapp.com (domain not found), photifai pricing (404).
