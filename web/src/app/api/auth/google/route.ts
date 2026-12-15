import { backend, env } from "@/lib/server/env";

/**
 * Starts "Continue with Google": sends the browser to Supabase Auth, which
 * hands it to Google and then back to /auth/callback with the sign-in tokens
 * (the same landing page the email link uses).
 */
export async function GET(req: Request) {
  if (backend() !== "supabase") return Response.json({ error: "not_found" }, { status: 404 });
  const origin = new URL(req.url).origin;
  const url = new URL(`${env.supabaseUrl()}/auth/v1/authorize`);
  url.searchParams.set("provider", "google");
  url.searchParams.set("redirect_to", `${origin}/auth/callback`);
  return Response.redirect(url, 302);
}
