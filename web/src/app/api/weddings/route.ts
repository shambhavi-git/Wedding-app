import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { body, handle, requireHost } from "@/lib/server/http";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal(""));
const Schema = z.object({
  coupleOne: z.string().trim().min(1).max(60),
  coupleTwo: z.string().trim().min(1).max(60),
  displayName: z.string().trim().min(1).max(80),
  startsOn: date,
  endsOn: date,
  city: z.string().trim().max(80).optional(),
});

/** A signed-in host creates a wedding (a draft until a pack is bought). */
export const POST = handle(async (req) => {
  const s = await requireHost();
  const b = await body(req, Schema);
  const id = await asUser(s, async (tx) => {
    const [r] = await tx.query<{ id: string }>(
      "select public.create_wedding_v2($1, $2, $3, nullif($4, '')::date, nullif($5, '')::date, $6) as id",
      [b.coupleOne, b.coupleTwo, b.displayName, b.startsOn ?? "", b.endsOn ?? b.startsOn ?? "", b.city ?? null],
    );
    // A whole-wedding guest link exists from the start, ready to share once paid.
    await tx.query("select * from public.create_join_link($1)", [r.id]);
    return r.id;
  });
  return { id };
});
