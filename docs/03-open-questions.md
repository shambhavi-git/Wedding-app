# Open Questions

## For the product owner
1. **Name.** Working name "Jharokha" (palace window: the app is a window into the wedding).
   Change in one place: `web/src/lib/brand.ts`. Check domain and trademark before deciding.
2. **Packs.** Research proposes Shagun Rs 7,499 / Utsav Rs 10,999 / Shahi Rs 14,999 (incl. GST);
   see `research/03-market-competitors-packs.md`. Confirm or adjust.
3. **First buyer.** Planners first (resellers), couples second? Affects Phase 3 (multi-wedding host accounts).
4. **Languages at launch.** English + Hindi recommended.
5. **Who can see which function.** Default: all guests see all functions unless the host restricts. OK?
6. **Business entity.** Needed for DLT SMS registration, Razorpay and GST. Sole proprietor or company?

## For a lawyer (India)
- Are we the Data Fiduciary for guest data, alone or jointly with the host/planner?
- Do guests' photos of children need verifiable parental consent under the DPDP Rules?
- Is face-match lawful in a shared gallery at all; what consent would it need?
- Retention of photos after the gallery closes (Rule 8(3)).
- Are we an intermediary under the IT Rules (takedown duties)?
- CERT-In "logs in India" requirement with Vercel/Cloudflare.
- Exact start date of DPDP core duties (13 vs 14 May 2027).

## For an accountant
- GST rate and classification (is it OIDAR?), registration below the Rs 20 lakh threshold for
  inter-state sales, reverse charge on foreign software subscriptions, invoice format.

## Still unverified (to check before relying on them)
- Kwikpic / Kululu / GuestPix prices; WhatsApp OTP price in India; WhatsApp template approval
  time; whether photos taken via the web camera also save to the camera roll on iOS (device test).
