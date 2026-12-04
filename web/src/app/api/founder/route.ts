import { asService } from "@/lib/server/db";
import { requireFounder } from "@/lib/server/founder";
import { handle } from "@/lib/server/http";
import { signedUrls } from "@/lib/server/storage";

/**
 * Founder console data: every wedding, takings (real and test payments kept
 * apart), and photo removal requests from wedding admins.
 */
export const GET = handle(async () => {
  await requireFounder();
  return asService(async (tx) => {
    const [totals] = await tx.query(
      `select
         (select count(*)::int from public.weddings) as weddings,
         (select count(*)::int from public.weddings where status = 'active') as active,
         (select count(*)::int from public.weddings where status = 'draft') as drafts,
         (select count(*)::int from public.memberships where role = 'guest' and status = 'active') as guests,
         (select count(*)::int from public.media where status not in ('deleted', 'rejected')) as photos,
         (select coalesce(sum(bytes), 0)::float8 from public.media where status not in ('deleted', 'rejected')) as photo_bytes,
         (select coalesce(sum(amount_paise), 0)::float8 from public.orders
           where status = 'paid' and coalesce(razorpay_payment_id, '') not like 'demo\\_%') as revenue_paise,
         (select coalesce(sum(amount_paise), 0)::float8 from public.orders
           where status = 'paid' and razorpay_payment_id like 'demo\\_%') as test_paise,
         (select count(*)::int from public.removal_requests where resolved_at is null) as open_removals,
         (select count(*)::int from public.orders where status = 'claimed') as open_claims`,
    );
    const weddings = await tx.query(
      `select w.id, w.title, w.status, w.pack_id, w.city, w.starts_on::text, w.created_at, w.purge_after::text,
              w.guest_cap, w.photo_cap,
              hp.full_name as owner_name, hp.email as owner_email, hp.phone as owner_phone,
              (select count(*)::int from public.memberships m where m.wedding_id = w.id and m.role = 'guest' and m.status = 'active') as guests,
              (select count(*)::int from public.memberships m where m.wedding_id = w.id and m.role = 'co_host' and m.status = 'active') as co_hosts,
              (select count(*)::int from public.media md where md.wedding_id = w.id and md.status not in ('deleted', 'rejected')) as photos,
              (select coalesce(sum(o.amount_paise), 0)::float8 from public.orders o where o.wedding_id = w.id and o.status = 'paid'
                 and coalesce(o.razorpay_payment_id, '') not like 'demo\\_%') as paid_paise,
              (select count(*)::int from public.orders o where o.wedding_id = w.id and o.status = 'paid'
                 and o.razorpay_payment_id like 'demo\\_%') as test_orders
       from public.weddings w
       left join public.host_profiles hp on hp.user_id = w.created_by
       order by w.created_at desc limit 500`,
    );
    const orders = await tx.query(
      `select o.id, o.wedding_id, w.title, o.pack_id, o.kind, o.amount_paise, o.status, o.created_at, o.paid_at,
              (o.razorpay_payment_id like 'demo\\_%') as test
       from public.orders o join public.weddings w on w.id = o.wedding_id
       order by o.created_at desc limit 100`,
    );
    // UPI payments buyers say they made, waiting for the founder to check the bank.
    const claims = await tx.query(
      `select o.id, o.wedding_id, w.title, o.pack_id, o.kind, o.amount_paise, o.reference, o.utr, o.claimed_at,
              hp.full_name as buyer_name, hp.email as buyer_email, hp.phone as buyer_phone
       from public.orders o join public.weddings w on w.id = o.wedding_id
       left join public.host_profiles hp on hp.user_id = o.created_by
       where o.status = 'claimed' order by o.claimed_at`,
    );
    const removals = await tx.query<{ id: string; title: string; reason: string | null; created_at: string; by: string | null; uploader_name: string; key: string }>(
      `select r.id, w.title, r.reason, r.created_at, m.display_name as by, md.uploader_name, coalesce(md.thumb_key, md.r2_key) as key
       from public.removal_requests r
       join public.weddings w on w.id = r.wedding_id
       join public.media md on md.wedding_id = r.wedding_id and md.id = r.media_id
       left join public.memberships m on m.wedding_id = r.wedding_id and m.user_id = r.requested_by
       where r.resolved_at is null order by r.created_at`,
    );
    const urls = await signedUrls(removals.map((r) => r.key), 3600);
    return {
      totals,
      claims,
      weddings,
      orders,
      removals: removals.map(({ key, ...r }) => ({ ...r, thumbUrl: urls[key] ?? null })),
    };
  });
});
