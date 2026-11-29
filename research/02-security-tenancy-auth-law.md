# 02 - Security, tenancy, auth, abuse and Indian law

Review date: 2026-11-29. Scope: multi-tenancy, access control, guest auth, abuse, Indian law, payments, secrets. We are not lawyers; legal points are an engineer's reading of primary texts and are flagged for counsel. Source numbers [n] refer to the Sources list.

## Summary

- **Isolation must live in Postgres, not app code.** Put `wedding_id` on every row, use composite foreign keys so a photo cannot point at another wedding's function, enable RLS on every table (CI fails if one is missing), and keep the service-role key out of all request paths. Test with pgTAP as "guest of wedding A" against wedding B [1][2].
- **Media access is our server's decision, not R2's.** Private bucket, random UUID keys, short-lived presigned URLs minted only after an RLS-checked lookup. Presigned URLs are bearer tokens, cannot use a custom domain, and cannot cap upload size, so uploads need a quarantine-and-verify step [3][4].
- **SMS OTP in India needs TRAI DLT registration first** (entity, header, template; roughly 1-2 weeks end to end per a vendor guide). Do not depend on OTP at the venue: log guests in days before, keep long sessions, and give the host a desk fallback. WhatsApp authentication templates are the second channel [5][6][7][8].
- **DPDP Rules were notified 13 Nov 2025 (G.S.R. 846(E)); the core duties (notice, security, breach reporting, children, erasure) start 18 months later, around 13-14 May 2027** [9][10]. We will likely launch into or just before that date, so build for it now. Children's photos and face-match are the two hardest legal problems.
- **Stack verdict: keep it, with changes.** Supabase in the Mumbai region with RLS as the security boundary, R2 for media behind our own presign/verify service, SMS through Supabase's Send SMS hook to an Indian DLT-registered provider (not the built-in Twilio), Razorpay with server-side verification only. Defer face-match until counsel signs off.

## 1. Tenancy model and isolation

**Tables (all UUID primary keys, all carry `wedding_id`):**

| Table | Key columns |
|---|---|
| `weddings` | id, owner_user_id, pack_id, status, gallery_expires_at |
| `functions` | id, wedding_id, name, starts_at; `unique (wedding_id, id)` |
| `albums` | id, wedding_id, function_id; FK `(wedding_id, function_id) -> functions(wedding_id, id)` |
| `media` | id, wedding_id, function_id, album_id, uploader_id, r2_key, status (`pending/live/hidden/deleted`), bytes, sha256; same composite FK |
| `memberships` | wedding_id, user_id, role (`host/co_host/guest/vendor`), status (`invited/pending/active/revoked`) |
| `guest_list` | wedding_id, phone_e164, display_name, invite_token_hash, membership_id |
| `function_access` | wedding_id, function_id, membership_id (or via `guest_groups` -> `group_functions`) |
| `audit_log` | actor, action, wedding_id, target, at, ip (append-only) |

The composite FK is the important trick: even if app code mixes up IDs, Postgres rejects a `media` row whose `function_id` belongs to a different `wedding_id`.

**RLS pattern.** One `security definer` helper per question, `search_path = ''`, in a non-exposed schema, as Supabase advises [1]:

```sql
create function private.can_see_function(fid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.function_access fa
    join public.memberships m on m.id = fa.membership_id
    where fa.function_id = fid and m.user_id = (select auth.uid()) and m.status = 'active')
  or exists (select 1 from public.functions f join public.memberships m on m.wedding_id = f.wedding_id
    where f.id = fid and m.user_id = (select auth.uid()) and m.role in ('host','co_host') and m.status = 'active');
$$;
create policy media_read on public.media for select to authenticated
  using (status = 'live' and private.can_see_function(function_id));
```

Writes use `WITH CHECK` (insert only into a function you can see, `uploader_id = auth.uid()`) [1]. Wrap `auth.uid()` in `select` and index every column the policies filter on, which Supabase recommends for performance [1]. Check membership from the table on every query rather than from JWT claims, so revoking a guest works on their next request, not when their token expires.

**Common RLS mistakes to block:**
- Service-role key in a client or a `NEXT_PUBLIC_` variable. It bypasses RLS [1], and `NEXT_PUBLIC_` values are inlined into the browser bundle [11]. Request handlers use the user's JWT; service role only in webhooks and background jobs.
- Views. They bypass RLS by default; use `security_invoker = true` (Postgres 15+) [1].
- New tables without RLS. Supabase says enable RLS on every table in an exposed schema and points to event triggers to do it automatically [1]. Add a CI check that fails if any `public` table has `rowsecurity = false` or no policies.
- `security definer` functions in exposed schemas or without `search_path = ''` [1].
- Missing `WITH CHECK` on update, which lets a user move a row into another wedding.

**Testing RLS.** Supabase recommends pgTAP via `supabase test db` in CI, with each test in a transaction that rolls back, setting `role authenticated` and `request.jwt.claims` to impersonate a user [2]. Build a fixed matrix: two weddings, each with host, co-host, guest-in-all-functions, guest-in-one-function, vendor, revoked guest, and a non-member. Assert every role x table x operation. Also run the same matrix end to end through the supabase-js client [2]. Any new table must be added to the matrix before merge.

**Storage layout and authorisation.**
- One private bucket. R2 buckets are private by default; never enable `r2.dev` or public custom-domain access for originals [4].
- Key: `w/{wedding_uuid}/f/{function_uuid}/{media_uuid}/{orig|1600|400}.{ext}`. All parts generated server-side; never take a path from the client.
- Upload: client asks our API -> API inserts a `pending` media row under RLS -> returns a presigned PUT for exactly that key, `Content-Type` signed in (R2 rejects a mismatch) [3], expiry about 5 minutes.
- Download/view: API selects `live` media under RLS, then signs GETs of 10-15 minutes. Max R2 expiry is 7 days [3]; do not use long ones.
- R2 limits to design around [3]: presigned URLs are bearer tokens ("anyone with the URL can perform the specified operation until it expires"), work only on the `r2.cloudflarestorage.com` S3 domain (no custom domain, so no CDN caching on that path), and browser POST policies are not supported, so size cannot be enforced at upload. If thumbnail caching matters at 600 guests, put a Cloudflare Worker on our domain that checks a short HMAC token we issue and reads R2 directly.
- Alternative considered: Supabase Storage applies RLS on `storage.objects` for every operation, but signed URLs also skip the policy once issued [12]. The security model is about the same; R2's free egress [13] wins for a download-heavy gallery.

## 2. Guest auth

**Supabase phone providers.** Built in: Twilio, MessageBird, Vonage, TextLocal (community). WhatsApp only through Twilio/Twilio Verify. Default limit one OTP per 60 s per user; Supabase warns SMS costs grow and recommends CAPTCHA and tighter rate limits, and names India's TRAI DLT rules [5]. The **Send SMS hook** lets us route OTPs to any provider (it names Msg91 for India), add WhatsApp, and fail over between providers [6].

**Cost per OTP.** Twilio to India: USD 0.0832 per segment (about INR 7) [14]. MSG91: INR 0.25 down to 0.16 per SMS by volume, plus 18% GST [15]. For a 600-guest wedding with about 1.5 OTPs each: around INR 230 on MSG91 versus about INR 6,300 on Twilio. Use an Indian provider via the hook.

**TRAI DLT.** All bulk senders, OTP and transactional included, must register as a Principal Entity with a telecom operator, get a header (up to 11 characters) and register content templates, then send PE ID, header and template ID with every message; skip a step and messages are not delivered [16]. A vendor guide lists PAN, Certificate of Incorporation, GST certificate, authorisation letter and address proof, approval times of 3-7 business days (entity), 1-3 (header) and 1-3 (template), and a one-time fee of about INR 5,000-10,000 [7]. Start this early: allow 2-3 weeks including rework. If the product is not yet run through a company, check eligibility with the operator (unverified for sole proprietors).

**WhatsApp OTP.** Authentication templates use fixed preset text ("<code> is your verification code"), with copy-code, one-tap autofill or zero-tap (Android) buttons and an expiry of 1-90 minutes [8]. Meta charges per delivered message; India has its own rate plus a higher "authentication-international" rate for businesses based outside India; Indian accounts must bill in INR by 31 Dec 2026 [17]. Third-party rate cards put India authentication at about INR 0.115 per message (unverified on Meta's page). Template approval timing: unverified.

**Venue signal fallbacks (in order):**
1. Log guests in **before** the event (WhatsApp invite 3-7 days ahead) and keep sessions long (refresh tokens for the gallery's life). At the venue nobody should need an OTP.
2. WhatsApp OTP works over venue Wi-Fi when SMS doesn't arrive; offer it on the same screen.
3. Host/desk fallback: a co-host opens "Admit guest" on their phone, finds the name on the guest list, and shows a one-time QR that the guest scans to get a session. Logged in `audit_log`.
4. Never block viewing the itinerary/menu on login; only the gallery and uploads need auth.

**Invite links and forwarding.** Use per-guest magic links (random 128-bit token, stored hashed, tied to one `guest_list` row) sent by WhatsApp. The link pre-fills the phone number; the guest still confirms by OTP once. If the verified phone matches the guest-list phone, the membership becomes `active` with that guest's function access. If it doesn't match (link was forwarded), or the guest came via the generic printed QR, the membership is `pending` until a host approves. Controls: host approval queue, auto-approve only on phone match, per-wedding cap on members (pack size), revoke button (takes effect at the next query via RLS; already-issued presigned URLs live until expiry, so keep them short), and "regenerate wedding QR" if a QR leaks to social media. Generic QR should never grant gallery access by itself.

## 3. Abuse and moderation

- **Delete/hide:** guests can soft-delete their own uploads; hosts/co-hosts can hide or delete any; hide is instant (status flip, RLS filters it). Hard-delete R2 objects by a job after a short grace period so a host can undo.
- **Report button** on every photo, routed to the host first and to us. We are probably an intermediary under the IT Act; IT Rules 2021 rule 3(2)(b) requires removing content showing an individual's private area, nudity, sexual acts or morphed impersonation within 24 hours of a complaint by that individual, and 3(2)(c) requires a complaint mechanism [18]. We need a named grievance contact and a 24-hour takedown path that does not depend on the host.
- **File validation (server-side, after upload, before `live`):** allow JPEG, HEIC, PNG, WebP (and video only when sold); check magic bytes, not the extension; reject over a size cap (e.g. 25 MB photo) via `HEAD`; reject images whose declared pixel count is too large before decoding (decompression bombs); re-encode to JPEG/WebP derivatives and **strip EXIF, especially GPS**; serve with `Content-Disposition` and `X-Content-Type-Options: nosniff`. Re-encoding neutralises most malicious payloads; originals are served for download only.
- **Rate limits and storage bombs:** per user (e.g. 60 uploads per 10 min), per wedding quota from the pack enforced in a DB function at `pending` insert, max concurrent pending uploads per user, and an alert when a wedding uses over half its quota in an hour. Dedupe by sha256 per wedding.
- **Optional:** an automated nudity classifier that only flags for host review (never auto-publishes or auto-deletes), given that haldi/bathing photos of children are normal at Indian weddings.

## 4. Indian law

**Status as of Nov 2026.** DPDP Rules, 2025 were notified as G.S.R. 846(E) dated 13 Nov 2025: Rules 1, 2 and 17-21 in force on publication; Rule 4 (Consent Managers) one year later; **Rules 3, 5-16, 22 and 23 eighteen months after publication** [9]. A law-firm alert maps the Act's sections to the same phases and dates the core duties (notice, consent, security, breach reporting, children, rights, SDFs, repeal of IT Act s.43A) to 14 May 2027 [10]; PIB says the Rules were notified on 14 Nov 2025 [19]. MeitY proposed shortening timelines in early 2026, but I found no notification doing so; a Removal of Difficulties Order (Oct 2026) made only textual edits [20]. One secondary source says ss.9-10 start 13 Mar 2027, which conflicts with the Rules (unverified). Until then, IT Act s.43A and the SPDI Rules 2011 apply.

**Who is the Data Fiduciary.** A fiduciary is whoever "determines the purpose and means" of processing [21, s.2(i)]. The Act does not apply to data processed "by an individual for any personal or domestic purpose" [21, s.3(c)(i)], so the couple may be outside the Act while we, a business choosing storage, retention, features and AI, look like the fiduciary (possibly joint with a planner). Plan to act as fiduciary for guest data. Every vendor (Supabase, Vercel, Cloudflare, Anthropic, Razorpay, SMS/WhatsApp) is our Data Processor and needs a valid contract [21, s.8(2)]; we stay responsible for them [21, s.8(1)].

**Notice and consent (Rule 3).** At first login show a standalone notice with an itemised description of the data (phone, name, photos/video of you, uploads), the purposes, a link to withdraw consent as easily as it was given, how to exercise rights, and how to complain to the Board [9]. Separate, unticked consent for: joining the gallery, and (later) face-match. Publish a contact for privacy questions (Rule 9) and answer grievances within 90 days (Rule 14) [9].

**Children: the hardest issue.** A child is anyone under 18 [21, s.2(f)]. A fiduciary must get verifiable parental consent before processing any child's personal data and must not do "tracking or behavioural monitoring of children" [21, s.9(1),(3)]. Rule 10 requires checking that the consenting parent is an identifiable adult, using identity/age details we already hold or a virtual token such as DigiLocker [9]. Two exposures:
1. *Teen guests logging in.* Simplest: guest accounts are 18+ by declaration; minors use a parent's account. A parental-consent flow is possible but heavy.
2. *Children appearing in photos uploaded by adults.* Whether every photo of a child at a wedding is "processing a child's personal data" needing parental consent is a question for counsel. Mitigations: per-wedding host attestation, a "remove photos of my child" request path, and no face recognition on anyone under 18.
Penalties under the Act: up to INR 200 crore for children's-obligation and breach-notice failures, up to INR 250 crore for security failures [19].

**Retention and deletion.** Erase when the purpose is served unless law requires retention [21, s.8(7)]. But Rule 8(3) requires keeping personal data, traffic data and processing logs for at least one year from processing, and Rule 6(1)(e) keeps logs for one year for security [9]. Whether this obliges us to keep the photos themselves a year after a gallery "expires" is unclear; ask counsel. Engineering answer: delete media at gallery expiry (with notice to the host), keep metadata and access logs for one year, then purge. The 48-hour pre-erasure notice in Rule 8(2) applies to Third Schedule classes (e-commerce, gaming, social media intermediaries) [9]; probably not us, but confirm.

**Breach notification (Rule 7).** Tell each affected guest "without delay" (what happened, likely consequences, what we did, what they can do, a contact), and the Board without delay with a detailed report within 72 hours [9]. Separately, CERT-In directions require reporting listed cyber incidents (including data breach and data leak) within **6 hours**, logs of all ICT systems kept for 180 days "within the Indian jurisdiction", and clocks synced to NIC/NPL NTP [22]. Prepare a breach runbook and templates before the first wedding.

**Biometrics / face-match.** Under SPDI Rules biometric information is sensitive personal data and needs prior consent in writing (letter, fax or email, which includes electronic means) [23]; this applies until s.43A is repealed in May 2027 [10]. Under DPDP, consent and security rules apply. The core issue: matching one guest's selfie means detecting and encoding every face in the gallery, including guests who never consented and children (possibly "tracking" under s.9(3)). Counsel must sign off before we build it. If built: opt-in only, 18+ only, match only between opted-in guests, delete embeddings at gallery expiry, no cross-wedding index ever.

**Data location.** Supabase offers Mumbai (`ap-south-1`) and the region cannot be changed later [24]. R2 has no India jurisdiction, only an `apac` location hint that is "best-effort" [25]. DPDP lets the government restrict transfers to notified countries [21, s.16(1)]; check with counsel whether R2's placement and Vercel's logs meet the CERT-In "Indian jurisdiction" log rule.

## 5. Payments (Razorpay)

- Create the order on our server; payments without an `order_id` are auto-refunded [26].
- Verify `razorpay_signature` server-side as HMAC-SHA256 of `order_id|payment_id` with `key_secret`, using **our stored order_id, not the one from Checkout**; confirm `captured` before unlocking [26].
- Webhooks: HMAC-SHA256 over the **raw** body with the webhook secret, compared to `X-Razorpay-Signature`; dedupe on `x-razorpay-event-id`; tolerate out-of-order events; keep the old secret during rotation [27].
- Entitlements live in a `payments`/`entitlements` table writable only by the webhook/server (service role), with `unique(payment_id)`. Pack limits are enforced in the database, never from client state.

## 6. Secrets, admin access, audit, backups

- Secrets only in Vercel server env vars, never `NEXT_PUBLIC_` [11]. Separate Supabase projects, R2 buckets and Razorpay keys for preview/staging/production; preview deploys never get production keys. Rotate on staff change. MFA and named accounts on every vendor console.
- Least privilege: R2 API token scoped to one bucket; service role used by about three server modules (webhook, media verifier, cron), grep-checked in CI.
- Platform admin: a separate `platform_admin` role with read access to metadata (weddings, payments, errors), **not photos by default**. Viewing a wedding's gallery for support is a break-glass action with a reason, logged to `audit_log`, and visible to the host.
- `audit_log` is append-only (no update/delete grants), written by triggers for membership changes, approvals, hides/deletes, exports and admin access. Keep it a year to match Rules 6 and 8 [9].
- Backups: Supabase PITR (Pro and up) gives a worst-case 2-minute RPO; 7 days costs about USD 100/month. **Database backups do not include storage objects** [28], and our photos are in R2 anyway. Photos are the product, so add a second copy (nightly replication to a second bucket or provider); whether R2 has native object versioning is unverified. Run a restore drill before the first paid wedding.

## 7. Stack verdict

Keep the stack, with these changes: (1) Supabase in **Mumbai**, with RLS as the only data boundary and a CI gate on it; (2) R2 private bucket behind our presign/verify service, plus a Worker on our domain if thumbnail caching is needed; (3) **Send SMS hook to an Indian DLT-registered SMS provider plus WhatsApp authentication**, not built-in Twilio (cost, DLT); (4) a media-verification step (quarantine -> validate -> re-encode -> live); (5) replicate media to a second store; (6) face-match deferred pending legal sign-off.

## Risks

| Risk | Severity | Mitigation |
|---|---|---|
| Cross-wedding/function leak from a missing or wrong RLS policy | High | Composite FKs, RLS on all tables with CI gate, pgTAP role matrix, no service role in request paths |
| Service-role/R2 keys leaked to the client | High | Server-only env vars, CI grep for secrets in client bundles, scoped tokens, rotation |
| Uninvited people join via forwarded link/QR | High | Per-guest tokens + phone match, host approval queue, revocation, regenerate QR |
| OTP not delivered at the venue, or DLT not ready at launch | High | Pre-event login, long sessions, WhatsApp channel, host desk admit-QR, start DLT now |
| Children's data without verifiable parental consent | High | 18+ accounts, host attestation, child-photo removal path, no face-match on minors; counsel |
| Face-match processes biometrics of non-consenting guests and children | High | Defer; opt-in-only design; counsel sign-off |
| Intimate/abusive image uploaded, not removed in 24 h | High | Report button, host hide, our 24-hour takedown path, grievance contact |
| Photo loss (no R2 backup, accidental delete) | High | Second-copy replication, soft delete with grace, restore drill |
| Presigned URL shared outside the wedding | Med | 10-15 min expiry, per-object URLs, Worker token if caching |
| Storage bomb / malware / decompression bomb | Med | Quota in DB, size and pixel limits, magic-byte check, re-encode |
| Payment spoofing or double unlock | Med | Server orders, signature checks, event-id dedupe, unique payment_id |
| Breach handled late (6 h CERT-In / 72 h Board) | Med | Runbook, templates, logging, on-call |
| Log/data location versus CERT-In "Indian jurisdiction" | Med | Mumbai DB, ask counsel on R2/Vercel |
| Admin snooping on private galleries | Med | Break-glass with reason, audit, host-visible |

## Recommendations (in order)

1. Start DLT registration and the WhatsApp Business account now; both have external lead times.
2. Write the schema with `wedding_id` everywhere and composite FKs; RLS and the pgTAP matrix come before any UI.
3. Build the media pipeline (pending -> verify -> re-encode/EXIF strip -> live) and second-copy replication before the gallery UI.
4. Make the per-guest link + phone match + host approval the only way into a gallery.
5. Write the guest notice/consent screens, grievance contact, takedown and breach runbooks before the first pilot.
6. Book one session with a DPDP lawyer using the list below, before charging money.

## What needs a lawyer

- Are we the Data Fiduciary, joint with the host or planner, or a processor? Effect of the s.3(c)(i) domestic-purpose exemption on hosts.
- Does a photo of a child uploaded by another guest need verifiable parental consent under s.9? Is a host attestation enough? Can teens hold accounts?
- Is face-match lawful at all for a group gallery; does it count as "tracking" of children; what consent form?
- Rule 8(3) one-year retention: does it cover the photos themselves after gallery expiry?
- Are we an intermediary under IT Rules 2021, and what are our grievance-officer duties?
- CERT-In 180-day logs "within Indian jurisdiction" with Vercel/Cloudflare; any cross-border limits.
- Exact DPDP commencement date (13 vs 14 May 2027; the claimed 13 Mar 2027 for ss.9-10).
- Guest terms, host terms (host warrants it has the right to invite and upload), and DPAs with each vendor.

## Sources

1. Supabase, Row Level Security - https://supabase.com/docs/guides/database/postgres/row-level-security
2. Supabase, Testing overview - https://supabase.com/docs/guides/local-development/testing/overview
3. Cloudflare R2, Presigned URLs - https://developers.cloudflare.com/r2/api/s3/presigned-urls/
4. Cloudflare R2, Public buckets - https://developers.cloudflare.com/r2/buckets/public-buckets/
5. Supabase, Phone login - https://supabase.com/docs/guides/auth/phone-login
6. Supabase, Send SMS hook - https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook
7. Exotel, DLT registration (vendor guide) - https://developer.exotel.com/docs/sms-support/dlt-registration
8. Meta, Authentication templates - https://developers.facebook.com/docs/whatsapp/business-management-api/authentication-templates
9. DPDP Rules 2025, G.S.R. 846(E), gazette copy - https://dpdpa.com/DPDP_Rules_2025_English_only.pdf
10. AZB & Partners, Enforcement of DPDP Act and Rules (alert, Nov 2025) - https://www.amsshardul.com/wp-content/uploads/2025/11/Regulatory-Alert-Enforcement-of-DPDP-Act-and-Notification-of-DPDP-Rules.pdf
11. Next.js, Environment variables - https://nextjs.org/docs/app/guides/environment-variables
12. Supabase, Storage access control - https://supabase.com/docs/guides/storage/security/access-control
13. Cloudflare R2, Pricing - https://developers.cloudflare.com/r2/pricing/
14. Twilio, SMS pricing India - https://www.twilio.com/en-us/sms/pricing/in
15. MSG91, Pricing India - https://msg91.com/in/pricing
16. TRAI, Advice to Senders - https://trai.gov.in/advice-to-senders
17. Meta, WhatsApp Business Platform pricing - https://developers.facebook.com/docs/whatsapp/pricing
18. MeitY SOP on NCII (quotes IT Rules 2021 r.3(2)(b),(c)) - https://sikkim.gov.in/uploads/QAnnouncement/SoP_NCII_20260320.pdf
19. PIB, DPDP Rules 2025 backgrounder - https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf
20. India Briefing, DPDP Removal of Difficulties Order 2026 - https://www.india-briefing.com/news/dpdp-removal-of-difficulties-order-2026-consent-data-audit-47274.html/ ; Legal500, 2026 milestones - https://www.legal500.com/intelligence/india/privacy/dpdp-act-and-rules-2025-the-2026-compliance-milestones-businesses-cant-afford-to-miss
21. DPDP Act 2023, gazette text hosted by TRAI - https://www.trai.gov.in/sites/default/files/2024-09/DPDT_11082024.pdf
22. CERT-In Directions under s.70B(6), 28 Apr 2022 - https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf
23. SPDI Rules 2011 (WIPO Lex) - https://www.wipo.int/wipolex/en/text/494931
24. Supabase, Regions - https://supabase.com/docs/guides/platform/regions
25. Cloudflare R2, Data location - https://developers.cloudflare.com/r2/reference/data-location/
26. Razorpay, Standard integration - https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/build-integration/
27. Razorpay, Validate webhooks - https://razorpay.com/docs/webhooks/validate-test/
28. Supabase, Backups - https://supabase.com/docs/guides/platform/backups
