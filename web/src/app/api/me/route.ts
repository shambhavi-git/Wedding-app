import { getSession } from "@/lib/server/auth";
import { asUser } from "@/lib/server/db";
import { handle } from "@/lib/server/http";

/** Who is signed in, their host profile, and the weddings they belong to. */
export const GET = handle(async () => {
  const s = await getSession();
  if (!s) return { user: null, weddings: [] };
  return asUser(s, async (tx) => {
    const [profile] = await tx.query("select full_name, email, phone from public.host_profiles where user_id = auth.uid()");
    const weddings = await tx.query(
      `select w.id, w.title, w.couple_one, w.couple_two, w.status, w.pack_id, w.starts_on::text, w.city,
              m.role, m.display_name
       from public.memberships m join public.weddings w on w.id = m.wedding_id
       where m.user_id = auth.uid() and m.status = 'active'
       order by (m.role in ('owner', 'co_host')) desc, w.created_at desc`,
    );
    return {
      user: { id: s.sub, isAnonymous: s.is_anonymous, email: s.email ?? null, phone: s.phone ?? null, profile: profile ?? null },
      weddings,
    };
  });
});
