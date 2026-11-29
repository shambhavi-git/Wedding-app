# Wedding App - Product Brief (v0.1)

Working name: TBD. Status: ideation. Owner: Shambhavi (product); Claude (engineering).
Separate side project. Nothing here is Codon Labs business.

## 1. The idea in one paragraph

A per-wedding app for Indian weddings. The couple (or their planner) signs up, uploads their
wedding invite and pre-wedding material, and AI reads it to set up the wedding: functions,
dates, venues, timings. They choose features from a list, pick a pack, and pay. Guests join by
link or QR code and get one place for the itinerary, the menu for every meal, venue info, and a
shared live gallery per function. Guests take photos with the in-app camera and everyone can
scroll and download them instantly, without waiting for anyone to forward photos.

## 2. Who uses it

| Role | What they do |
|---|---|
| Couple / host family (buyer) | Sign up, upload invite, edit the AI-built setup, choose features, pay, manage guests |
| Planner / photographer (later: reseller) | Same as host, across many weddings; white-label later |
| Guest | Opens link/QR, logs in by phone OTP, sees itinerary/menus, uses camera, browses and downloads gallery |
| Platform admin (us) | Sees all weddings, payments, storage, errors; supports customers on the day |

## 3. Core features (pick-list)

Must-have for launch (must never break):
1. AI invite parsing: upload image/PDF -> functions, dates, times, venues -> host reviews and edits
2. Itinerary per function (with venue, map link, dress code, timing)
3. Menu card per meal (breakfast, lunch, high tea, dinner, etc.) per function
4. Guest list: import, invite by link/QR/WhatsApp, phone OTP login
5. In-app camera + upload from phone gallery
6. Shared live gallery, separated per wedding and per function; everyone in the wedding can browse and download
7. Packs and payment; features unlock after payment

Later (not at launch): face-match "find my photos", RSVP, seating, travel/stay per guest, live stream
link, gift registry, announcements/push notifications, planner/white-label accounts, video.

## 4. Pricing (draft)

Range INR 7,000 - 15,000 per wedding. Packs vary by:
- number of guests (e.g. up to 100 / 300 / 600)
- features included
- photo/video allowance and how long the gallery stays live

Exact packs to be set after cost analysis.

## 5. Non-negotiables (from Shambhavi)

- It is a paid product. It must not fail during a function. No errors mid-event; the host cannot be
  expected to call us during their function.
- Many guests use it at once (50 - 600 per wedding), and many weddings run at the same time.
- Each wedding's data, and each function's gallery, is strictly separate. Nothing ever mixes.
- Fully built, not half-done. Better fewer features that always work than many that sometimes work.

## 5a. Form factor: mobile app only

- The product is a mobile app experience everywhere. There is no desktop/web layout.
- On a phone: full-screen, installable (Add to Home Screen), no browser look.
- On a laptop/tablet: the same mobile app renders inside a phone-sized frame centred on a
  decorative wedding backdrop, with a QR code "Open on your phone" (camera and upload are
  phone features). No wide layouts are ever designed or built.
- Host setup (invite upload, editing, guest list, payment) is also mobile-first.

## 5b. Look and feel: wedding-like, royal, simple

- Must not look like a generic tech/SaaS app: no default component-library look, no plain
  white cards with grey sans-serif text, no purple/blue tech gradients, no emoji as icons.
- Royal Indian wedding aesthetic: rich palette (e.g. maroon, deep red, ivory, antique gold,
  emerald), serif and script display type with Devanagari support, ornamental borders,
  arches (jharokha/mehrab), mandala and floral motifs, subtle paper/silk textures.
- Motion is graceful and slow, never bouncy: petals or diyas on load, gold-line reveals,
  curtain/door-opening intro, smooth page transitions. Respect "reduce motion" settings
  and stay smooth on low-end Android phones.
- Simple to use: large tap targets and readable type for elderly guests; one main action
  per screen.
- Themes per wedding (host picks one; colours adapt): e.g. Royal Rajputana, Pastel Mehendi,
  South Indian Temple, Modern Minimal-Royal. Exact set to be decided.
- All artwork must be original or properly licensed for commercial use.

## 6. Decisions so far

- Guest side is a web app (PWA) opened by link/QR; guests do not install from a store.
- One product with switchable modules, not a custom build per wedding.
- Store (Play/App Store) wrappers later, after the web app is proven.
- Payment taken on our website (India: UPI/cards).
- First 3-5 weddings run free or discounted as pilots, with us present.
- Open join: hosts share the wedding link/QR in advance or display it AT the function;
  anyone who scans joins instantly with no approval. Hosts can reset the link and remove people.
- Mobile-app-only experience; desktop shows the phone frame + QR (section 5a).
- Launch themes: Royal Rajputana (default, designed first) and Pastel Mehendi. Built on a
  theme-token system so both share one codebase and more themes can be added later.
- Artwork: original SVG motifs drawn in code, recolourable per theme. Can be upgraded with a
  commissioned illustrator later.

## 7. Open questions for Shambhavi

See `docs/03-open-questions.md` (filled in after the complexity review).
