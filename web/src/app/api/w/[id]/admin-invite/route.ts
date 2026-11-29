import { z } from "zod";
import { startEmailUpgrade, verifyEmailUpgrade } from "@/lib/server/auth";
import { asUser } from "@/lib/server/db";
import { HttpError, body, handle, requireSession, uuid } from "@/lib/server/http";

const email = z.string().trim().toLowerCase().email().max(254);
const Schema = z.discriminatedUnion("step", [
  z.object({ step: z.literal("email"), email }),
  z.object({ step: z.literal("code"), email, code: z.string().trim().regex(/^\d{6,8}$/) }),
  z.object({ step: z.literal("accept") }),
]);

/**
 * A guest the owner chose as an admin: confirm an email (code or link), then
 * accept. The account stays the same, so their name and photos carry over.
 */
export const POST = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  let s = await requireSession();
  const b = await body(req, Schema);

  const [m] = await asUser(s, (tx) =>
    tx.query<{ invited: boolean; display_name: string }>(
      "select (admin_invited_at is not null) as invited, display_name from public.memberships where wedding_id = $1 and user_id = auth.uid() and status = 'active'",
      [id],
    ),
  );
  if (!m?.invited) throw new HttpError(400, "no_admin_invite");

  if (b.step === "email") {
    if (!s.is_anonymous) throw new HttpError(400, "already_verified");
    const origin = new URL(req.url).origin;
    return { ok: true, ...(await startEmailUpgrade(b.email, `${origin}/auth/callback`)) };
  }
  if (b.step === "code") {
    if (s.is_anonymous) s = await verifyEmailUpgrade(s, b.email, b.code);
  }
  if (s.is_anonymous) throw new HttpError(401, "host_sign_in_required");
  await asUser(s, async (tx) => {
    await tx.query("select public.accept_admin_invite($1)", [id]);
    await tx.query(
      `insert into public.host_profiles (user_id, full_name, email) values (auth.uid(), $1, $2)
       on conflict (user_id) do update set email = coalesce(host_profiles.email, excluded.email), updated_at = now()`,
      [m.display_name.replace(/^(Mr|Ms|Mrs|Dr)\.?\s+/i, "") || m.display_name, s.email ?? null],
    );
  });
  return { ok: true };
});
