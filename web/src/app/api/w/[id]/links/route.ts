import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { body, handle, requireSession, uuid } from "@/lib/server/http";

/** Active share links (admins only - the database hides tokens from guests). */
export const GET = handle<{ id: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const links = await asUser(s, (tx) =>
    tx.query(
      `select l.id, l.role, l.function_id, fn.name as function_name, l.token, l.valid_from, l.valid_until, l.created_at,
              (select count(*)::int from public.memberships m where m.wedding_id = l.wedding_id and m.joined_via_link_id = l.id) as joined
       from public.join_links l
       left join public.functions fn on fn.wedding_id = l.wedding_id and fn.id = l.function_id
       where l.wedding_id = $1 and l.revoked_at is null
       order by l.role, l.function_id nulls first, l.created_at`,
      [id],
    ),
  );
  return { links };
});

const Create = z.object({ functionId: uuid.nullable().optional() });

/** Create the wedding link or a function-only link. */
export const POST = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const b = await body(req, Create);
  const [r] = await asUser(s, (tx) =>
    tx.query("select * from public.create_join_link($1, $2::uuid)", [id, b.functionId ?? null]),
  );
  return r;
});
