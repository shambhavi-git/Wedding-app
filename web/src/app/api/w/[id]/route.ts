import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { HttpError, body, handle, requireSession, uuid } from "@/lib/server/http";
import { signedUrls } from "@/lib/server/storage";

/**
 * Everything the app needs to render one wedding for the current person.
 * The database decides what each person may see (functions visible to their
 * groups, sections switched on, admin-only data), so the same call serves the
 * guest app and the admin cockpit. The client caches it for offline use.
 */
export const GET = handle<{ id: string }>(async (_req, { id }) => {
  uuid.parse(id);
  const s = await requireSession();
  return asUser(s, async (tx) => {
    const [me] = await tx.query(
      "select role, display_name, scope, admin_permissions, status, (admin_invited_at is not null) as admin_invited, stay_place, stay_room, stay_note from public.memberships where wedding_id = $1 and user_id = auth.uid() and status = 'active'",
      [id],
    );
    if (!me) throw new HttpError(404, "not_member");
    const [wedding] = await tx.query(
      `select id, title, theme, couple_one, couple_two, city, starts_on::text, ends_on::text, status, pack_id,
              guest_cap, photo_cap, function_cap, co_host_cap, purge_after::text, welcome_note, family_line, hashtag, tagline, monogram_key,
              (select count(*)::int from public.memberships mm where mm.wedding_id = weddings.id and mm.role = 'guest' and mm.status = 'active') as guests_joined,
              (select count(*)::int from public.media md
                where md.wedding_id = weddings.id and md.status not in ('deleted', 'rejected')) as photos_used
       from public.weddings where id = $1`,
      [id],
    );
    const features = await tx.query("select * from public.get_wedding_features($1)", [id]);
    const functions = await tx.query(
      `select id, name, starts_at, ends_at, venue_id, dress_code, visibility, sort, notes
       from public.functions where wedding_id = $1 order by starts_at nulls last, sort, name`,
      [id],
    );
    const venues = await tx.query(
      "select id, name, address, map_url, notes from public.venues where wedding_id = $1 order by name",
      [id],
    );
    const menus = await tx.query(
      "select id, function_id, meal, items, sort from public.menus where wedding_id = $1 order by sort, meal",
      [id],
    );
    const [shagun] = await tx.query(
      "select upi_id, payee_name, note, show_progress from public.shagun_settings where wedding_id = $1",
      [id],
    );
    const goals = await tx.query(
      `select id, title, description, icon, target_paise::float8 as target_paise,
              array(select x::float8 from unnest(suggested_paise) x) as suggested_paise, sort
       from public.shagun_goals where wedding_id = $1 order by sort, created_at`,
      [id],
    );
    // "Raised so far" per goal (empty unless the couple shows it, or you manage shagun).
    const shagunTotals = shagun ? await tx.query("select goal_id, total_paise, givers from public.shagun_totals($1)", [id]) : [];
    // Paid tools the pack includes (e.g. "download_all"), for everyone's UI.
    const tools = (
      await tx.query<{ feature_id: string }>(
        `select pf.feature_id from public.pack_features pf join public.features f on f.id = pf.feature_id
         where f.kind = 'tool' and pf.pack_id = (select pack_id from public.weddings where id = $1)`,
        [id],
      )
    ).map((r) => r.feature_id);
    // Our story: finished couple photos (admins also see their order), with signed links.
    const cp = await tx.query<{ id: string; storage_key: string; width: number | null; height: number | null; sort: number }>(
      "select id, storage_key, width, height, sort from public.couple_photos where wedding_id = $1 and status = 'live' order by sort, created_at",
      [id],
    );
    const signKeys = [...cp.map((r) => r.storage_key), ...(wedding.monogram_key ? [wedding.monogram_key as string] : [])];
    const cpUrls = signKeys.length ? await signedUrls(signKeys, 12 * 3600) : {};
    wedding.monogram_url = wedding.monogram_key ? cpUrls[wedding.monogram_key as string] ?? null : null;
    delete wedding.monogram_key;
    const couplePhotos = cp
      .filter((r) => cpUrls[r.storage_key])
      .map((r) => ({ id: r.id, url: cpUrls[r.storage_key], width: r.width, height: r.height, sort: r.sort }));
    // Our story: published chapters (for the guest home tile).
    const [sc] = await tx.query<{ n: number }>("select count(*)::int as n from public.story_chapters where wedding_id = $1 and not hidden", [id]);
    // Only the main owner reads blessings.
    const blessingsUnread =
      me.role === "owner"
        ? (await tx.query<{ n: number }>("select count(*)::int as n from public.blessings where wedding_id = $1 and read_at is null", [id]))[0].n
        : 0;
    return {
      wedding, me, features, tools, functions, venues, menus, shagun: shagun ?? null, goals, shagunTotals,
      couplePhotos, storyChapters: sc?.n ?? 0, blessingsUnread, fetchedAt: new Date().toISOString(),
    };
  });
});

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional();
const Patch = z.object({
  coupleOne: z.string().trim().min(1).max(60).optional(),
  coupleTwo: z.string().trim().min(1).max(60).optional(),
  city: z.string().trim().max(80).nullable().optional(),
  startsOn: date,
  endsOn: date,
  welcomeNote: z.string().trim().max(600).nullable().optional(),
  familyLine: z.string().trim().max(160).nullable().optional(),
  tagline: z.string().trim().max(120).nullable().optional(),
  theme: z.enum(["rajputana", "blossom"]).optional(),
  hashtag: z
    .string()
    .trim()
    .transform((v) => (v ? "#" + v.replace(/^#+/, "").replace(/\s+/g, "") : v))
    .pipe(z.string().regex(/^(#[A-Za-z0-9_]{2,60})?$/, "invalid_hashtag"))
    .nullable()
    .optional(),
});

/** Edit the wedding's details (needs the "setup" control). */
export const PATCH = handle<{ id: string }>(async (req, { id }) => {
  uuid.parse(id);
  const s = await requireSession();
  const b = await body(req, Patch);
  const cols: Record<string, unknown> = {
    couple_one: b.coupleOne,
    couple_two: b.coupleTwo,
    city: b.city,
    starts_on: b.startsOn,
    ends_on: b.endsOn,
    welcome_note: b.welcomeNote,
    family_line: b.familyLine,
    hashtag: b.hashtag,
    tagline: b.tagline,
    theme: b.theme,
  };
  const sets: string[] = [];
  const vals: unknown[] = [id];
  for (const [k, v] of Object.entries(cols)) {
    if (v === undefined) continue;
    vals.push(v === "" ? null : v);
    sets.push(`${k} = $${vals.length}`);
  }
  if (!sets.length) return { ok: true };
  const n = await asUser(s, async (tx) => {
    const rows = await tx.query(`update public.weddings set ${sets.join(", ")} where id = $1 returning id`, vals);
    if (rows.length && (b.coupleOne || b.coupleTwo)) {
      await tx.query(
        "update public.weddings set title = coalesce(couple_one, '') || ' & ' || coalesce(couple_two, '') where id = $1",
        [id],
      );
    }
    return rows.length;
  });
  if (!n) throw new HttpError(403, "not_allowed");
  return { ok: true };
});
