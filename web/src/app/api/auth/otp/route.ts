import { z } from "zod";
import { sendOtp } from "@/lib/server/auth";
import { body, handle } from "@/lib/server/http";

const Schema = z.union([
  z.object({ email: z.string().trim().toLowerCase().email().max(254) }),
  z.object({ phone: z.string().regex(/^\+[1-9][0-9]{6,14}$/) }),
]);

/** Send a one-time sign-in code to a host's email or phone. */
export const POST = handle(async (req) => {
  const target = await body(req, Schema);
  const origin = new URL(req.url).origin;
  return { ok: true, ...(await sendOtp(target, `${origin}/auth/callback`)) };
});
