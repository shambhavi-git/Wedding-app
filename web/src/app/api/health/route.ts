import { asService } from "@/lib/server/db";

/**
 * Health check that really touches the database. A free Supabase project is
 * paused after about a week without database activity; a scheduled call to
 * this keeps it awake (see .github/workflows/keepalive.yml).
 */
export async function GET() {
  try {
    await asService((tx) => tx.query("select 1"));
    return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
