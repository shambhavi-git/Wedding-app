import { z } from "zod";
import { signInAsHost } from "@/lib/server/auth";
import { asService } from "@/lib/server/db";
import { HttpError, body, handle, requireHost, uuid } from "@/lib/server/http";

const Create = z.object({ next: z.string().regex(/^\/[A-Za-z0-9/_?=&.-]*$/).max(300) });

/**
 * Laptop: a signed-in host asks for a one-time code to open the same page on
 * their phone (shown as a QR). Works once, for 3 minutes.
 */
export const POST = handle(async (req) => {
  const s = await requireHost();
  const b = await body(req, Create);
  const [row] = await asService((tx) =>
    tx.query<{ id: string; expires_at: string }>(
      "insert into public.handoffs (user_id, email, next_path) values ($1, $2, $3) returning id, expires_at",
      [s.sub, s.email ?? null, b.next],
    ),
  );
  return { url: `${new URL(req.url).origin}/h/${row.id}`, expiresAt: row.expires_at };
});

const Redeem = z.object({ code: uuid });

/** Phone: trade the code for a session, then go to the page it was made for. */
export const PUT = handle(async (req) => {
  const b = await body(req, Redeem);
  const [row] = await asService((tx) =>
    tx.query<{ user_id: string; next_path: string; email: string | null }>(
      `update public.handoffs set used_at = now()
       where id = $1 and used_at is null and expires_at > now()
       returning user_id, next_path, email`,
      [b.code],
    ),
  );
  if (!row) throw new HttpError(410, "handoff_expired");
  await signInAsHost(row.user_id, row.email);
  return { ok: true, next: row.next_path };
});
