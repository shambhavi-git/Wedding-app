import "server-only";

/**
 * Which backend the server talks to.
 *  - "supabase": production/preview. Needs SUPABASE_URL, SUPABASE_ANON_KEY,
 *    SUPABASE_SERVICE_ROLE_KEY and DATABASE_URL (Supabase pooler, transaction mode).
 *  - "local": a developer machine. An embedded Postgres (PGlite) runs the same
 *    migrations; sign-in codes are shown on screen; files are kept on disk.
 *  - "unconfigured": deployed without the Supabase settings. The website works;
 *    sign-in explains that the service is being set up.
 */
export type Backend = "supabase" | "local" | "unconfigured";

const first = (...keys: string[]) => {
  for (const k of keys) {
    const v = process.env[k]?.trim();
    if (v) return v;
  }
  return undefined;
};

// Accepts both our names and the names Vercel's Supabase integration sets.
const supabaseUrl = () => first("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL");
const anonKey = () => first("SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
const serviceKey = () => first("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEY");
const dbUrl = () => first("DATABASE_URL", "POSTGRES_URL");

export function backend(): Backend {
  if (process.env.JHAROKHA_BACKEND === "local") return "local";
  if (supabaseUrl() && anonKey() && serviceKey() && dbUrl()) return "supabase";
  if (!process.env.VERCEL && process.env.JHAROKHA_BACKEND !== "unconfigured") return "local";
  return "unconfigured";
}

export const env = {
  supabaseUrl: () => supabaseUrl()!.replace(/\/(rest\/v1\/?)?$/, ""),
  supabaseAnonKey: () => anonKey()!,
  supabaseServiceKey: () => serviceKey()!,
  supabaseJwtSecret: () => process.env.SUPABASE_JWT_SECRET,
  databaseUrl: () => dbUrl()!,
  razorpayKeyId: () => process.env.RAZORPAY_KEY_ID,
  razorpayKeySecret: () => process.env.RAZORPAY_KEY_SECRET,
  razorpayWebhookSecret: () => process.env.RAZORPAY_WEBHOOK_SECRET,
  /** The platform's UPI ID that pack payments go to (kept out of the code). */
  platformUpiId: () => process.env.PLATFORM_UPI_ID?.trim() || null,
  /** Secret for signing local-mode tokens and file URLs. */
  localSecret: () => process.env.LOCAL_SECRET ?? "local-dev-secret-not-for-production-0123456789",
  /**
   * Test-mode payments (clearly labelled in the UI) until Razorpay keys are
   * added; adding the keys switches to real payments. DEMO_PAYMENTS=0 turns
   * test mode off even without keys.
   */
  demoPayments: () =>
    !(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) && process.env.DEMO_PAYMENTS !== "0",
};

/**
 * Quick test sign-in (owner request, for testing only): any 6-digit code signs
 * in, no email sent. On only while test payments are on and UPI payments are
 * off; set TEST_SIGNIN=0 to turn it off on its own.
 */
export function quickSignIn() {
  return env.demoPayments() && !env.platformUpiId() && process.env.TEST_SIGNIN !== "0";
}

export function razorpayEnabled() {
  return Boolean(env.razorpayKeyId() && env.razorpayKeySecret());
}
