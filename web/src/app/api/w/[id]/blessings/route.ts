import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { body, handle, requireSession, uuid } from "@/lib/server/http";

/** The owner's blessings inbox; a guest gets only what they sent. */
export const GET = handle<{ id: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const blessings = await asUser(s, (tx) =>
    tx.query(
      `select id, sender_name, body, created_at, read_at, (sender_id = auth.uid()) as mine
       from public.blessings where wedding_id = $1 order by created_at desc limit 1000`,
      [id],
    ),
  );
  return { blessings };
});

const Send = z.object({ body: z.string().trim().min(1).max(1000) });

/** A guest sends a blessing to the couple. */
export const POST = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const b = await body(req, Send);
  await asUser(s, (tx) =>
    tx.query("insert into public.blessings (wedding_id, sender_id, sender_name, body) values ($1, auth.uid(), '', $2)", [id, b.body]),
  );
  return { ok: true };
});

/** The owner marks everything read. */
export const PATCH = handle<{ id: string }>(async (_req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  await asUser(s, (tx) => tx.query("select public.mark_blessings_read($1)", [id]));
  return { ok: true };
});
