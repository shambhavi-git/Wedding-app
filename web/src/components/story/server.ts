import "server-only";
import { z } from "zod";
import { HttpError } from "@/lib/server/http";
import type { Tx } from "@/lib/server/db";
import { parseVideoLink } from "./video";

/** The wedding's pack must include the story (Utsav, Shahi); the database checks the rest. */
export async function requireStoryPack(tx: Tx, weddingId: string) {
  const [row] = await tx.query<{ allowed: boolean }>(
    `select exists (select 1 from public.pack_features pf join public.weddings w on w.pack_id = pf.pack_id
                    where w.id = $1 and pf.feature_id = 'couple_story') as allowed`,
    [weddingId],
  );
  if (!row?.allowed) throw new HttpError(403, "feature_locked");
}

/** Optional text: trimmed, empty means "none". */
const text = (max: number) =>
  z
    .string()
    .max(max * 2)
    .transform((v) => v.trim().replace(/\r\n/g, "\n"))
    .pipe(z.string().max(max))
    .transform((v) => (v ? v : null))
    .nullable()
    .optional();

export const ICONS = ["heart", "coffee", "ring", "travel", "camera", "home", "star", "music"] as const;

export const ChapterFields = z.object({
  title: z.string().max(200).transform((v) => v.trim()).pipe(z.string().min(1, "title_required").max(80)).optional(),
  whenLabel: text(40),
  place: text(60),
  body: text(3000),
  icon: z.enum(ICONS).optional(),
  hidden: z.boolean().optional(),
  /** A pasted link, or null / "" to remove the video. */
  video: z.string().max(600).nullable().optional(),
});
export type ChapterInput = z.infer<typeof ChapterFields>;

/** Column values for an insert or update; undefined means "leave as is". */
export function chapterColumns(b: ChapterInput): Record<string, unknown> {
  let video: { kind: string | null; ref: string | null } | undefined;
  if (b.video !== undefined) {
    if (b.video === null || !b.video.trim()) video = { kind: null, ref: null };
    else {
      const v = parseVideoLink(b.video);
      if (!v) throw new HttpError(400, "invalid_video_link");
      video = { kind: v.kind, ref: v.ref };
    }
  }
  return {
    title: b.title,
    when_label: b.whenLabel,
    place: b.place,
    body: b.body,
    icon: b.icon,
    hidden: b.hidden,
    video_kind: video?.kind,
    video_ref: video?.ref,
  };
}
