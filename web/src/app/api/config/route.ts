import { backend, env, quickSignIn, razorpayEnabled } from "@/lib/server/env";
import { handle } from "@/lib/server/http";

/** What the client needs to know about this deployment. No secrets. */
export const GET = handle(async () => ({
  backend: backend(),
  payments: razorpayEnabled() ? "razorpay" : env.demoPayments() ? "demo" : "none",
  localCodeHint: backend() === "local",
  /** Test mode: hosts may switch packs freely to try every feature (no payment). */
  testMode: env.demoPayments() && !env.platformUpiId(),
  /** Testing: any 6-digit code signs in (no email sent). */
  quickSignIn: quickSignIn(),
}));
