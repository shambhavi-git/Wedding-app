import { z } from "zod";
import { adoptTokens } from "@/lib/server/auth";
import { asUser } from "@/lib/server/db";
import { body, handle } from "@/lib/server/http";

const Schema = z.object({
  access_token: z.string().min(20).max(4000),
  refresh_token: z.string().min(5).max(4000),
  profile: z
    .object({
      fullName: z.string().trim().min(1).max(100),
      email: z.string().trim().toLowerCase().email().max(254).optional().or(z.literal("")),
      phone: z.string().regex(/^\+[1-9][0-9]{6,14}$/).optional().or(z.literal("")),
    })
    .optional(),
});

/** Finishes an email-link sign-in: verifies the tokens, starts the session, saves the profile. */
export const POST = handle(async (req) => {
  const b = await body(req, Schema);
  const session = await adoptTokens(b.access_token, b.refresh_token);
  // Signed in with Google (no form filled): make the host profile from their Google name.
  const profile = b.profile ?? (session.name && session.email ? { fullName: session.name.slice(0, 100), email: session.email, phone: "" } : undefined);
  if (profile && !session.is_anonymous) {
    await asUser(session, (tx) =>
      tx.query(
        `insert into public.host_profiles (user_id, full_name, email, phone)
         values (auth.uid(), $1, nullif($2, ''), nullif($3, ''))
         on conflict (user_id) do update set full_name = excluded.full_name,
           email = coalesce(excluded.email, host_profiles.email),
           phone = coalesce(excluded.phone, host_profiles.phone), updated_at = now()`,
        [profile.fullName, profile.email || session.email || "", profile.phone || ""],
      ),
    );
  }
  return { ok: true };
});
