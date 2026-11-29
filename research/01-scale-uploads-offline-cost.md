# 01 - Scale, uploads, offline, media and cost review

Scope: load model, upload pipeline, offline PWA behaviour, gallery delivery, video, storage/bandwidth cost, stack verdict.
Date: 2026-11-29. Exchange rate used: USD 1 = INR 94 (November 2026 reports put it at 93.3-94.5; [hdfcsky](https://hdfcsky.com/news/rupee-rises-24-paise-to-93-27-against-us-dollar-in-early-trade-november-18-2026), [hdfcsky](https://hdfcsky.com/news/rupee-falls-8-paise-to-close-at-94-20-against-us-dollar)). Seen only in search results; treat as approximate.
Vendor claims carry the URL of the page opened in this session. "Unverified" means I did not confirm it from a primary page.

## Summary

- **The bottleneck is the venue's mobile uplink, not the servers.** 200 guests uploading at the pheras is about 5 photos/s per wedding, which is trivial for R2 and Postgres. On one congested cell sector, though, a 4 MB original takes minutes to upload. Compressing on the phone (to about 2048 px, roughly 500 KB) is the most important design decision. A durable on-device queue comes second.
- **Live updates through Supabase Realtime would fail first.** On Pro with the spend cap on (the default), the limit is 500 concurrent connections and 500 messages/s ([limits](https://supabase.com/docs/guides/realtime/limits)). One 500-guest wedding uses up all 500 connections. Pushing every new photo to every viewer means 100 photos/s × 500 viewers = 50,000 messages/s. Instead, apps should poll a "latest photo" cursor cached at the edge every 15-30 s.
- **iOS cannot upload in the background.** Safari iOS supports neither Background Sync ([caniuse](https://caniuse.com/background-sync)) nor Background Fetch ([caniuse](https://caniuse.com/mdn-api_backgroundfetchmanager)). Uploads only move while the page is open and in the foreground. The fix: take photos with the phone's own camera (they land safely in the camera roll), queue them in IndexedDB, and resume on every app open. The app should never be the only copy of a photo.
- **Media cost is negligible if bytes never touch Vercel or Supabase.** R2 egress is free and storage costs $0.015/GB-month ([R2 pricing](https://developers.cloudflare.com/r2/pricing/)). A 600-guest wedding kept for 1 year costs about INR 130 in storage. Serving the same downloads through Vercel ($0.15/GB after 1 TB, [Vercel pricing](https://vercel.com/pricing)) or Supabase egress ($0.09/GB after 250 GB, [Supabase pricing](https://supabase.com/pricing)) would cost far more.
- **Stack verdict: keep it, with five changes.** (1) Put Cloudflare in front of R2: a Worker plus a custom domain handles upload signing and cached, access-checked media delivery. (2) No Realtime fan-out. (3) Vercel Pro, not Hobby. (4) Supabase Pro with the spend cap off, Small compute, and the transaction pooler. (5) No video at launch.

## 1. Peak load model

**Assumptions** (peak season): 50 concurrent weddings × 500 guests = 25,000 guests online. Auspicious muhurat dates cluster, so assume 20 weddings hit their peak moment in the same 10 minutes.

| Flow | Per wedding at peak | Platform (20 weddings peaking) | Comment |
|---|---|---|---|
| Upload burst | 200 guests × 3 photos / 120 s = **5 photos/s** | **100 photos/s** | Each photo = 1 sign call + 2 PUTs (display + thumb) + 1 commit |
| API requests (sign + commit) | 10 req/s | 200 req/s | Trivial for Workers/Vercel |
| DB writes | 5 inserts/s | 100 inserts/s (+ counters) | Trivial for Postgres with the pooler |
| Ingress bytes | 5 × 550 KB = 2.75 MB/s | 55 MB/s | Fine for R2. **Not fine for one cell tower** |
| Gallery browsing | 300 viewers × ~2 thumbs/s = 600 req/s | ~25,000 req/s across 50 weddings | Must be served from CDN cache; uncached presigned GETs would hit R2 directly |
| "New photo" updates | 500 subscribers | 25,000 subscribers | Exceeds Supabase Realtime limits (see below) |

**Where it breaks, in order:**
1. **Venue uplink.** iPhone originals are about 2-5 MB; HEIC is smaller (unverified sizes). With 200 phones on one congested sector, each may get only a few hundred kbit/s (unverified; varies by venue). At 0.5 Mbit/s, a 4 MB original takes about 64 s. A 500 KB compressed photo takes about 8 s. Recommend venue Wi-Fi for large weddings and a "guest uploads" network the planner can arrange.
2. **Realtime.** Supabase Realtime limits are 500 concurrent connections on Pro, 10,000 on Pro with no spend cap, and 2,500 messages/s ([limits](https://supabase.com/docs/guides/realtime/limits)). The pricing page shows 500 connections included, then $10 per 1,000, plus 5M messages, then $2.50 per million. It also says "Spend caps are on by default on the Pro Plan" ([pricing](https://supabase.com/pricing)). Even 10,000 connections is below the 25,000 modelled.
3. **Login storm.** 500 OTP logins at the gate on poor signal. Get guests logged in before the event (WhatsApp invite link) and use long-lived sessions. SMS cost and throughput belong to the auth review (unverified here).
4. **DB connections.** Pooler max clients are 200 on Micro, 400 on Small and 600 on Medium; direct connections are 60/90/120 ([compute](https://supabase.com/docs/guides/platform/compute-and-disk)). Use transaction mode for serverless ([connecting](https://supabase.com/docs/guides/database/connecting-to-postgres)). At 200 req/s and about 10 ms per query, roughly 2-5 connections are in use, so the load is fine once pooled.

## 2. Upload design

**Path:** client → our API (auth check, quota check, sign) → **direct PUT to R2** → client calls commit → DB row. Never send bytes through Vercel. Function request bodies are capped at 4.5 MB by default ([Vercel limits](https://vercel.com/docs/functions/limitations)).

- **Presigned URLs (R2):** these support GET, HEAD, PUT and DELETE. Expiry ranges from 1 s to 7 days. "`POST` (multipart form uploads via HTML forms) is not currently supported". Presigned URLs "cannot be used with custom domains", and browser use needs bucket CORS ([R2 presigned](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)). Without POST policies, R2 cannot cap the upload size. The commit step must HEAD the object, then reject and delete it if it is oversize or has the wrong type. Use short expiry (5 min), with one URL per object key.
- **Compression on the phone (mandatory):** decode with `createImageBitmap`, resize to a 2048 px long edge as JPEG q≈0.8 (about 400-700 KB, unverified typical), and produce a 400 px thumbnail (about 30-50 KB). Upload both. Server-side image processing then costs nothing. WebP is supported on Safari iOS 14+ ([caniuse](https://caniuse.com/webp)), but whether canvas *encodes* WebP on iOS is unverified. Emit JPEG: it is universally decodable and safe to download.
- **HEIC:** Safari iOS 17+ can decode HEIC; Chrome Android cannot ([caniuse](https://caniuse.com/heif)). Most iOS gallery picks are likely handed to the web as JPEG (unverified). Fallback: if client decode fails, upload the original (size limit about 25 MB) and convert it server-side. Cloudflare Images accepts HEIC input ([changelog](https://developers.cloudflare.com/changelog/post/heic-support), [limits](https://developers.cloudflare.com/images/get-started/limits/)): up to 100 MB remote, 100 MP area, 12,000 px dimension.
- **EXIF / GPS:** re-encoding through canvas drops all metadata, including GPS. Read `DateTimeOriginal` on the phone first and send it as a field, so the gallery can sort by capture time. Browsers applying EXIF orientation on decode: unverified, so test on devices. Fallback originals must never be served. Serve only re-encoded derivatives, which carry no GPS.
- **Resumable/chunked:** not needed for photos of about 500 KB. Retry the whole PUT with exponential backoff and jitter. Multipart (up to 10,000 parts, 5 GiB per part; [R2 limits](https://developers.cloudflare.com/r2/platform/limits/)) only matters for video. Presigned UploadPart support is unverified.
- **Duplicate protection:** the client creates a UUID per capture and a SHA-256 of the derivative. Object key = `w/{wedding}/f/{function}/{sha256}.jpg`. Commit = `INSERT … ON CONFLICT (function_id, sha256) DO NOTHING`. R2 allows one concurrent write to the same key per second and returns HTTP 429 beyond that ([R2 limits](https://developers.cloudflare.com/r2/platform/limits/)). That is harmless here, because a duplicate PUT carries identical content. Treat 429 as success-or-retry.
- **Queue:** store each item in IndexedDB (blob + metadata + state: `pending/uploading/uploaded/committed`). Drain on app open, on `visibilitychange`, on `online`, and on a timer while open. On Android Chrome, Background Sync can also drain the queue after the tab is closed ([caniuse](https://caniuse.com/background-sync)). On iOS nothing runs once the page is backgrounded. Show a clear pending counter with the message "Keep the app open to finish uploading".
- **Size limits:** derivative ≤ 3 MB, fallback original ≤ 25 MB, plus a per-guest and per-function quota enforced at sign time (pack-dependent).

## 3. Offline PWA: what really works

| Capability | Android Chrome | iOS Safari |
|---|---|---|
| Cache app shell, itinerary, menus, venue maps (service worker) | Yes | Yes |
| Queue photos in IndexedDB while offline | Yes | Yes. If **not** on the home screen, script-writable storage is evicted after 7 days of Safari use without interaction with the site; the rule does not apply to home-screen apps ([web.dev](https://web.dev/articles/storage-for-the-web)) |
| Persistent storage | Requestable | Granted "based on heuristics like whether the website is opened as a Home Screen Web App" ([WebKit](https://webkit.org/blog/14403/updates-to-storage-policy/)) |
| Upload after tab closed / phone locked | Background Sync ([caniuse](https://caniuse.com/background-sync)) | **No.** No Background Sync, no Background Fetch ([caniuse](https://caniuse.com/mdn-api_backgroundfetchmanager)) |
| Camera via `<input type=file capture>` | Yes ([caniuse](https://caniuse.com/html-media-capture)) | Yes, iOS 6+ ([caniuse](https://caniuse.com/html-media-capture)) |
| Camera via `getUserMedia` | Yes | Yes, iOS 11+ ([caniuse](https://caniuse.com/mdn-api_mediadevices_getusermedia)). Behaviour in home-screen mode and repeated permission prompts: unverified, so test |

**Recommendation on the camera:** make the main button open the native camera (`<input type=file accept="image/*" capture="environment">`). Add a second button for multi-select from the gallery. A custom `getUserMedia` viewfinder looks nicer, but it loses the phone's own photo processing (unverified), uses more battery, and above all **the photo exists only inside the web app until upload finishes**. On iOS that means it can be lost if the guest leaves. Whether photos taken via `capture` are also saved to the camera roll is unverified; test it on devices. If they are not, the "take with your camera, then add from gallery" flow becomes the safe default for poor-signal venues. With it, no photo is ever lost: worst case, the guest uploads it later from home, as long as the gallery is still live.

Plan for iOS storage eviction: anything queued but not committed after 24 h should prompt "re-add from your gallery", not fail silently.

## 4. Gallery delivery

- **Derivatives:** made on the phone (display plus thumbnail). Server conversion only for fallback originals. Cloudflare Images transformations cost $0.50 per 1,000 unique transformations after 5,000 free ([Images pricing](https://developers.cloudflare.com/images/pricing/)). That is acceptable for the HEIC fallback but wasteful as the default.
- **Signed URLs vs CDN:** R2 presigned URLs do not work on custom domains ([R2 presigned](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)), so they would not be edge-cached. 25,000 req/s would all go to R2 Class B ops ($0.36/M, [R2 pricing](https://developers.cloudflare.com/r2/pricing/)) at higher latency. Instead, use a **Cloudflare Worker on a custom media domain**. It checks a short-lived HMAC token scoped to the wedding (set at login, valid for the event day), serves from the Cloudflare cache, and falls back to the R2 binding. Workers include 10M requests, then $0.30 per million ([Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)). Object keys contain the wedding and function IDs, and the Worker rejects a token for wedding A requesting wedding B. This enforces "nothing ever mixes" at the edge as well as through RLS in the database.
- **Pagination at 10,000+ photos:** keyset pagination on index `(function_id, captured_at DESC, id)`, 60 per page, never OFFSET. Thumbnails are about 40 KB, so 10,000 of them is 400 MB; virtualise the grid and keep about 300 thumbnails in the service worker LRU.
- **New-photo updates:** an endpoint `GET /f/{function}/head` returns the newest cursor and count, cached at the edge for 5 s. Clients poll every 20 s while the tab is visible. At peak: 25,000 / 20 = 1,250 req/s at the edge, a few per second reach the origin. This copes with flaky signal better than websockets.
- **Download all:** do not zip in a Vercel function: the response limit is 4.5 MB and the maximum duration is 300-800 s ([Vercel limits](https://vercel.com/docs/functions/limitations)). Build store-only (no recompression) zips asynchronously after each function ends, split into parts of about 500 MB, write them to R2, and give the host the links. Egress is free. Guests get "download selected" (up to 50 photos) and single-photo download. A 6,000-photo function is about 3.3 GB, which phones should not be asked to download.

## 5. Video

**Exclude video at launch.** A 30 s phone clip is tens of MB (unverified typical), which is unuploadable on a venue uplink at peak. Video needs transcoding for playback across phones, multipart upload, and posters. If added later, use Cloudflare Stream: $5 per 1,000 minutes stored per month, $1 per 1,000 minutes delivered, free ingest and encoding ([Stream pricing](https://developers.cloudflare.com/stream/pricing/)). Example for a large wedding: 300 clips × 0.5 min = 150 min stored, about $0.75/month. Delivery of 150 min × 200 viewers = 30,000 min = **$30, about INR 2,800**. Delivery dominates. Offer it as a paid add-on with a 30 s cap and upload over Wi-Fi only.

## 6. Cost model (INR)

**Assumptions:** about 20 photos per guest across all functions. Stored per photo: 2048 px display (~600 KB) + thumbnail (~40 KB) = 0.65 MB. No originals kept. R2 Standard: $0.015/GB-month, Class A $4.50/M, Class B $0.36/M, egress free ([R2 pricing](https://developers.cloudflare.com/r2/pricing/)). Class B is the worst case, with no cache: each guest opens 30% of thumbnails and 200 full-size photos.

| Wedding | Photos | Stored | Storage 3 mo | Storage 1 yr | R2 ops | Worker reqs | Total media (3 mo / 1 yr) | If Cloudflare Images did derivatives |
|---|---|---|---|---|---|---|---|---|
| Small 100 | 2,000 | 1.3 GB | ₹6 | ₹22 | ₹6 | ₹4 | **≈ ₹16 / ₹32** | +₹190 |
| Medium 300 | 6,000 | 3.9 GB | ₹17 | ₹66 | ₹30 | ₹20 | **≈ ₹67 / ₹116** | +₹565 |
| Large 600 | 12,000 | 7.8 GB | ₹33 | ₹132 | ₹90 | ₹60 | **≈ ₹183 / ₹282** | +₹1,130 |

- Keeping originals too (about 3 MB each) multiplies storage by about 5. A large wedding for 1 year would then be about ₹610: still small, and worth offering as a premium "originals" add-on.
- Infrequent Access storage costs $0.01/GB, but it has no free tier, a $0.01/GB retrieval charge and a 30-day minimum ([R2 pricing](https://developers.cloudflare.com/r2/pricing/)). It is a good fit for archives older than 3 months.
- What the alternatives would cost: downloads of 300 guests × 1 GB = 300 GB per large wedding. That is free on R2, but would use up Supabase's 250 GB included egress and then cost $0.09/GB ([Supabase pricing](https://supabase.com/pricing)). On Vercel it is $0.15/GB once the 1 TB included is used up across all weddings ([Vercel pricing](https://vercel.com/pricing)).
- Realtime fan-out, if used: 12,000 photos × 300 online viewers = 3.6M messages per large wedding, against 5M per month included, then $2.50/M ([Supabase pricing](https://supabase.com/pricing)). Polling removes this cost.

**Fixed monthly platform (approximate):**

| Item | USD | Source |
|---|---|---|
| Supabase Pro (includes Micro compute credit) + upgrade to Small ($15) | 25 + ~15 | [pricing](https://supabase.com/pricing), [compute](https://supabase.com/docs/guides/platform/compute-and-disk) |
| Vercel Pro (1 seat) | 20 | [pricing](https://vercel.com/pricing) |
| Cloudflare Workers Paid | 5 | [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) |
| **Total** | **≈ $65 ≈ ₹6,100/month** | |

**Limits that could bite at peak:**
- Supabase Free projects "are paused after 1 week of inactivity" ([pricing](https://supabase.com/pricing)). Never use Free for production.
- Supabase Realtime limits, as above ([limits](https://supabase.com/docs/guides/realtime/limits)).
- Vercel Hobby users "cannot purchase additional usage" and are capped at 100 GB transfer and 1M invocations ([pricing](https://vercel.com/pricing)). Hobby is non-commercial only: unverified on the pages I opened, but Hobby is wrong for a paid product either way. Vercel's maximum duration is 300 s on Hobby and 800 s on Pro. Proxied requests time out at 120 s, and functions run in `iad1` (US East) by default ([limits](https://vercel.com/docs/limits), [function limits](https://vercel.com/docs/functions/limitations)). Set the function region close to India (exact region availability unverified). Otherwise every API call adds a transpacific round trip.
- The R2 `r2.dev` domain is "not intended for production usage" ([R2 limits](https://developers.cloudflare.com/r2/platform/limits/)). Always use a custom domain.

**Conclusion on cost:** media for a large wedding costs ₹200-300 against a ₹15,000 price, under 2%. The real variable costs are SMS OTP (outside my area; unverified) and on-the-day support. Bundle packs by retention and originals, not by photo count.

## Risks

| Risk | Severity | Mitigation |
|---|---|---|
| Venue uplink saturation makes uploads appear "stuck" mid-event | **High** | Compress on the phone to about 500 KB; durable queue with visible progress; planner-provided Wi-Fi for large weddings; "it will finish later" UX |
| Photo lost on iOS (tab killed, never reopened, storage evicted) | **High** | Native camera so photos stay in the camera roll; IndexedDB queue that resumes on open; prompt "add to home screen"; re-add from gallery after the event |
| Supabase Realtime connection/message limits hit with a single 500-guest wedding | **High** | No per-photo push. Edge-cached cursor polling. If Realtime is used for anything, run Pro with the spend cap off and Broadcast at one message per function every 10 s |
| Bytes routed through Vercel/Supabase (413 errors, timeouts, egress bills) | **High** | Direct-to-R2 PUT; Worker media domain; zips built offline in R2 |
| Cross-wedding data leak through guessable media URLs | **High** | Keys scoped by wedding and function; Worker validates a wedding-scoped HMAC token; RLS on all rows; automated isolation tests |
| Oversize or malicious uploads (R2 has no POST policy) | Med | Short-expiry, single-key signed PUTs; HEAD check at commit; per-guest quotas |
| HEIC from Android or older iOS can't be decoded on the phone | Med | Upload the original and convert with Cloudflare Images (HEIC input supported) |
| GPS or location leaks in served photos | Med | Serve only re-encoded derivatives; never expose originals publicly |
| OTP login storm at the venue gate | Med | Log in before the event; long sessions; link plus OTP fallback (auth review) |
| API latency from the default US region | Med | Pin Vercel functions and the Supabase project to the region nearest India; Worker for sign and commit |
| Zip of thousands of photos fails on phones | Low | Host-only zips built after each function, split into parts; guests download a selection |
| Muhurat-date clustering exceeds the load model | Low | Load test at 3× the model (300 photos/s, 75,000 polling clients) before the first season |

## Recommendations

1. **Media plane on Cloudflare:** R2 plus one Worker on a custom media domain handling sign, commit-verify and cached, token-checked delivery. Keep Next.js on Vercel **Pro** for the app shell and admin.
2. **Supabase Pro**, Small compute, transaction pooler, spend cap off (with billing alerts). Use it for DB, auth and RLS. Do **not** use Supabase Storage or Postgres Changes for the gallery.
3. **Do the image work on the phone** (2048 px JPEG plus 400 px thumbnail, EXIF stripped, capture time kept). Cloudflare Images is only the HEIC fallback.
4. **Native-camera capture plus an IndexedDB queue.** Background Sync where available (Android); foreground resume on iOS. Prompt "Add to Home Screen" at join to get better storage on iOS.
5. **Polling, not websockets**, for new-photo updates.
6. **No video at launch.** Later as a Stream add-on, with a 30 s cap and Wi-Fi-only upload.
7. **Real-device test matrix before the pilots:** iPhone on iOS 16/17/18+, both in Safari and from the home screen, plus a low-end Android. Cover HEIC, orientation, capture to camera roll, lock mid-upload, airplane mode, and 200 simulated uploaders on one throttled network.

## Sources (opened in this session)

- Cloudflare R2 pricing: https://developers.cloudflare.com/r2/pricing/
- R2 presigned URLs: https://developers.cloudflare.com/r2/api/s3/presigned-urls/
- R2 limits: https://developers.cloudflare.com/r2/platform/limits/
- Cloudflare Images pricing: https://developers.cloudflare.com/images/pricing/
- Cloudflare Images limits/formats: https://developers.cloudflare.com/images/get-started/limits/
- Cloudflare HEIC changelog: https://developers.cloudflare.com/changelog/post/heic-support
- Cloudflare Stream pricing: https://developers.cloudflare.com/stream/pricing/
- Cloudflare Workers pricing: https://developers.cloudflare.com/workers/platform/pricing/
- Supabase pricing: https://supabase.com/pricing
- Supabase Realtime limits: https://supabase.com/docs/guides/realtime/limits
- Supabase compute and connections: https://supabase.com/docs/guides/platform/compute-and-disk
- Supabase connecting / pooler: https://supabase.com/docs/guides/database/connecting-to-postgres
- Vercel pricing: https://vercel.com/pricing
- Vercel limits: https://vercel.com/docs/limits
- Vercel function limitations: https://vercel.com/docs/functions/limitations
- Vercel Hobby plan: https://vercel.com/docs/plans/hobby
- caniuse Background Sync: https://caniuse.com/background-sync
- caniuse Background Fetch: https://caniuse.com/mdn-api_backgroundfetchmanager
- caniuse HEIF: https://caniuse.com/heif
- caniuse WebP: https://caniuse.com/webp
- caniuse HTML media capture: https://caniuse.com/html-media-capture
- caniuse getUserMedia: https://caniuse.com/mdn-api_mediadevices_getusermedia
- MDN Background Sync: https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API
- MDN capture attribute: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/capture
- web.dev storage for the web: https://web.dev/articles/storage-for-the-web
- WebKit storage policy: https://webkit.org/blog/14403/updates-to-storage-policy/
