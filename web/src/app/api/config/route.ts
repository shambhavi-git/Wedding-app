import { backend, env, quickSignIn, razorpayEnabled } from "@/lib/server/env";
import { handle } from "@/lib/server/http";

/** Is "Continue with Google" switched on in Supabase? (public setting, cached for 5 minutes) */
let googleCache: { at: number; on: boolean } | null = null;
async function googleOn() {
  if (backend() !== "supabase") return false;
  if (googleCache && Date.now() - googleCache.at < 300_000) return googleCache.on;
  let on = false;
  try {
    const res = await fetch(`${env.supabaseUrl()}/auth/v1/settings`, { headers: { apikey: env.supabaseAnonKey() }, cache: "no-store" });
    on = res.ok && Boolean(((await res.json()) as { external?: { google?: boolean } }).external?.google);
  } catch {
    on = false;
  }
  googleCache = { at: Date.now(), on };
  return on;
}

/** What the client needs to know about this deployment. No secrets. */
export const GET = handle(async () => ({
  backend: backend(),
  payments: razorpayEnabled() ? "razorpay" : env.demoPayments() ? "demo" : "none",
  localCodeHint: backend() === "local",
  /** Test mode: hosts may switch packs freely to try every feature (no payment). */
  testMode: env.demoPayments() && !env.platformUpiId(),
  /** Testing: any 6-digit code signs in (no email sent). */
  quickSignIn: quickSignIn(),
  /** Show the "Continue with Google" button. */
  google: await googleOn(),
}));
