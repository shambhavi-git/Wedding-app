import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { HttpError, body, handle, requireSession, uuid } from "@/lib/server/http";
import { ChapterFields, chapterColumns, requireStoryPack } from "@/components/story/server";

/** Ready-made chapters the couple can start from (saved as drafts guests don't see). */
const STARTERS = {
  met: { title: "How we met", icon: "heart" },
  date: { title: "Our first date", icon: "coffee" },
  proposal: { title: "The proposal", icon: "ring" },
  shoot: { title: "Pre-wedding shoot", icon: "camera" },
} as const;

const Create = z.union([
  z.object({ starters: z.array(z.enum(["met", "date", "proposal", "shoot"])).min(1).max(4) }),
  ChapterFields.extend({ title: ChapterFields.shape.title.unwrap() }),
]);

/**
 * Add a chapter (needs the "setup" control on Utsav or Shahi). New chapters
 * start as drafts unless "hidden: false" is sent; starters are always drafts.
 */
export const POST = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const b = await body(req, Create);
  const ids = await asUser(s, async (tx) => {
    await requireStoryPack(tx, id);
    const rows: { title: string; icon: string; hidden: boolean; cols: Record<string, unknown> }[] =
      "starters" in b
        ? [...new Set(b.starters)].map((k) => ({ title: STARTERS[k].title, icon: STARTERS[k].icon, hidden: true, cols: {} }))
        : [{ title: b.title, icon: b.icon ?? "heart", hidden: b.hidden ?? true, cols: chapterColumns(b) }];
    const out: string[] = [];
    for (const r of rows) {
      const c = r.cols;
      const [row] = await tx.query<{ id: string }>(
        `insert into public.story_chapters (wedding_id, sort, title, when_label, place, body, icon, video_kind, video_ref, hidden, created_by)
         values ($1, (select coalesce(max(sort), 0) + 1 from public.story_chapters where wedding_id = $1),
                 $2, $3, $4, $5, $6, $7, $8, $9, auth.uid())
         returning id`,
        [id, r.title, c.when_label ?? null, c.place ?? null, c.body ?? null, r.icon, c.video_kind ?? null, c.video_ref ?? null, r.hidden],
      );
      out.push(row.id);
    }
    return out;
  });
  return { ids, id: ids[0] };
});

const Order = z.object({ order: z.array(uuid).min(1).max(40) });

/** Put the chapters in a new order (every chapter id, first to last). */
export const PUT = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireSession();
  const b = await body(req, Order);
  if (new Set(b.order).size !== b.order.length) throw new HttpError(400, "invalid_input");
  await asUser(s, async (tx) => {
    await requireStoryPack(tx, id);
    const rows = await tx.query<{ id: string }>(
      `update public.story_chapters c set sort = o.n
       from unnest($2::uuid[]) with ordinality as o(cid, n)
       where c.wedding_id = $1 and c.id = o.cid
       returning c.id`,
      [id, b.order],
    );
    if (rows.length !== b.order.length) throw new HttpError(403, "not_allowed");
  });
  return { ok: true };
});
