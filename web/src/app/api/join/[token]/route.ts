import { z } from "zod";
import { getSession, sessionOrAnonymous } from "@/lib/server/auth";
import { asUser } from "@/lib/server/db";
import { HttpError, body, handle } from "@/lib/server/http";

const token = z.string().min(32).max(200).regex(/^[A-Za-z0-9_-]+$/);

/**
 * What the join screen shows before joining: the couple's names and whether
 * this person is already in (so returning guests go straight to the app).
 */
export const GET = handle<{ token: string }>(async (_req, p) => {
  const t = token.parse(p.token);
  const s = await sessionOrAnonymous();
  return asUser(s, async (tx) => {
    const [preview] = await tx.query(
      `select wedding_id, couple_one, couple_two, title, city, starts_on::text as starts_on, ends_on::text as ends_on,
              link_role, function_name, is_open, status, theme
       from public.preview_join_link($1)`,
      [t],
    );
    if (!preview) throw new HttpError(404, "invalid_link");
    const [mem] = await tx.query<{ display_name: string; role: string }>(
      "select display_name, role from public.memberships where wedding_id = $1 and user_id = auth.uid() and status = 'active'",
      [(preview as { wedding_id: string }).wedding_id],
    );
    return { preview, member: mem ?? null, signedInAsHost: !s.is_anonymous };
  });
});

const Join = z.object({
  name: z.string().trim().min(1).max(80),
  phone: z.string().regex(/^\+[1-9][0-9]{6,14}$/).optional().or(z.literal("")),
});

/** Join with a name. Co-owner invites need a host (phone/email verified) session. */
export const POST = handle<{ token: string }>(async (req, p) => {
  const t = token.parse(p.token);
  const b = await body(req, Join);
  const s = (await getSession()) ?? (await sessionOrAnonymous());
  const weddingId = await asUser(s, async (tx) => {
    const [r] = await tx.query<{ id: string }>("select public.join_wedding($1, $2, nullif($3, '')) as id", [t, b.name, b.phone ?? ""]);
    return r.id;
  });
  return { weddingId };
});
