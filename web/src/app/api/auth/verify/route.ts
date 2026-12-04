import { z } from "zod";
import { quickSignInWithEmail, verifyOtp } from "@/lib/server/auth";
import { quickSignIn } from "@/lib/server/env";
import { asService } from "@/lib/server/db";
import { HttpError } from "@/lib/server/http";
import { asUser } from "@/lib/server/db";
import { body, handle } from "@/lib/server/http";

const Schema = z.object({
  email: z.string().trim().toLowerCase().email().max(254).optional(),
  phone: z.string().regex(/^\+[1-9][0-9]{6,14}$/).optional(),
  code: z.string().trim().regex(/^\d{6}$/),
  profile: z
    .object({
      fullName: z.string().trim().min(1).max(100),
      email: z.string().trim().toLowerCase().email().max(254).optional().or(z.literal("")),
      phone: z.string().regex(/^\+[1-9][0-9]{6,14}$/).optional().or(z.literal("")),
    })
    .optional(),
});

/** Check the code, start the session, and save the host's profile. */
export const POST = handle(async (req) => {
  const b = await body(req, Schema);
  const target = b.email ? { email: b.email } : b.phone ? { phone: b.phone } : null;
  if (!target) return Response.json({ error: "invalid_input" }, { status: 400 });
  let session;
  if (quickSignIn() && b.email) {
    // Founder accounts always need a real code.
    const [founder] = await asService((tx) =>
      tx.query("select 1 from public.platform_admins p join auth.users u on u.id = p.user_id where lower(u.email) = lower($1)", [b.email]),
    ).catch(() => [] as unknown[]);
    if (founder) throw new HttpError(403, "founder_needs_real_code");
    session = await quickSignInWithEmail(b.email);
  } else {
    session = await verifyOtp(target, b.code);
  }
  const profile = b.profile;
  if (profile) {
    await asUser(session, (tx) =>
      tx.query(
        `insert into public.host_profiles (user_id, full_name, email, phone)
         values (auth.uid(), $1, nullif($2, ''), nullif($3, ''))
         on conflict (user_id) do update set full_name = excluded.full_name,
           email = coalesce(excluded.email, host_profiles.email),
           phone = coalesce(excluded.phone, host_profiles.phone), updated_at = now()`,
        [profile.fullName, profile.email || b.email || "", profile.phone || b.phone || ""],
      ),
    );
  }
  return { ok: true, userId: session.sub };
});
