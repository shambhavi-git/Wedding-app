# Pending

What's left before launch, and who it's waiting on. Newest decisions at the top of each list.

## Waiting on Shambhavi

**Needs you first:**

| # | What | Why | How |
|---|------|-----|-----|
| 1 | **Brevo blocks Supabase's emails** | Brevo accepted the SMTP login (`c6aa7f001@smtp-brevo.com`) but replied "Unauthorized IP address". | In Brevo go to *Security -> Authorized IPs* and switch off blocking of unknown IP addresses. Then tell me, and I connect it and switch login emails to a 6-digit code. |

| # | What | Why it matters | How |
|---|------|----------------|-----|
| 1 | **Founder access** | Opens the founder console (`/founder`): all weddings, takings, photo removal requests, test resets. | Sign up on the site with your email, then from the `web` folder run `node scripts/make-founder.mjs <your email>` (or tell Claude to run it and approve). |
| 2 | **Brevo account (free) - SMTP key** | Sign-in codes currently reach only you. Anyone else signing up as a buyer, or confirming an email to become an admin, gets no code. Free plan: 300 emails a day. | Create the account at brevo.com, add a sender email, copy the SMTP key, send it to Claude. |
| 3 | **Mobile number sign-in (decision)** | You prefer phone OTP over email. Indian SMS needs a paid SMS sender (about ₹0.20 per code) and DLT registration with TRAI (needs a registered business, takes days). No free option exists. | Decide: keep email codes for now, or go ahead with an SMS sender once the business is registered. |
| 4 | **Razorpay keys** | Real payments. Until then checkout is a clearly marked test payment. | When the application is approved: Key ID, Key Secret, Webhook Secret. Test payments switch off automatically. |
| 5 | ~~Cloudflare account (free)~~ parked, see below | Photos: Supabase's free plan holds 1 GB (about 1,000 photos across all weddings). Cloudflare R2's free tier holds 10 GB, with no charge for viewing or downloading. | Create a free Cloudflare account; Claude moves photo storage over. |
| 6 | **Domain** | A proper address instead of wedding-app-plum-eight.vercel.app. | Buy the domain; Claude connects it. |
| 7 | **Name check** | "Jharokha" is a working name pending a trademark check. | Check before marketing. |

## Parked (decided 2026-12-15)

| What | Why parked | When to pick it up |
|------|------------|--------------------|
| **Cloudflare R2 photo storage** | Supabase's free 1 GB holds about 1,000 photos, enough until there are real clients. R2 also needs a card on file. | When the founder console's Photos total nears ~700 photos (or ~800 MB). Needs: Cloudflare Account ID, R2 Access Key ID, Secret, bucket name (steps in the chat history / ask Claude). |
| **UPI pack payments** | Fully built and tested but switched off; turning it on also switches off the free test sign-in and pack switcher. | After Brevo login codes work. Say "turn UPI on": Claude sets `PLATFORM_UPI_ID` on Vercel and grants founder access. |

## Claude is building

| # | What | Status |
|---|------|--------|
| 1 | Move photo storage to Cloudflare R2 | Once item 5 above is ready |
| 2 | Connect Brevo for sign-in emails | Once item 2 above is ready |
| 3 | Turn off test payments at launch | Automatic once Razorpay keys are added |

## Done recently

- Deployments were failing because the free Supabase project had paused after a week idle; resumed. A scheduled health check (`.github/workflows/keepalive.yml`, every 2 days, free) now keeps it awake. If Supabase ever pauses again: supabase.com/dashboard -> project -> Restore.
- Camera no longer freezes the phone (photos processed in a background worker); every lens selectable; Back closes sheets/camera/photo viewer.
- Website: Royal/Blossom first-visit popup, animated app tour, mobile header fixed. Our Story chapters (text, photos, video links), couple quiz & games (Shahi), QA bug fixes (14 items), cockpit conveniences.
- Hindi guest app: English / हिंदी switch on the guest home, join page and "You" page; Hindi dates, function names, meals; CI fails if a guest phrase has no Hindi.
- Speed: screens preload, visited screens stay ready, tap progress bar, quicker animations, no tap delay (2-7x faster taps on a mid-range phone).
- Laptop "open on your phone" QR now signs the phone in (one-time code, 3 minutes).
- A signed-out phone goes to sign-in and comes back to the wedding.
- Function editor: Save closes it and offers to add the menu; functions without a menu show a glowing "Add menu".
- "Have the invitation?" upload option inside "Add a function".
- App zoomed out 12% on phones and in the laptop frame.
- Unpaid weddings explain the 50 test photos instead of showing them as the pack's space.
- Chat, blessings, our story, rooms, hashtag and initials, make-admin, founder console (all live).
