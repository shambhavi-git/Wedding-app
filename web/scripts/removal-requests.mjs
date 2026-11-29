// Platform tool: photo removal requests from wedding admins.
//   node scripts/removal-requests.mjs            list open requests
//   node scripts/removal-requests.mjs remove ID  remove that photo for good (files too)
//   node scripts/removal-requests.mjs keep ID    close the request, keep the photo hidden
// Reads web/.env.supabase (production credentials, git-ignored).
import { readFileSync } from "node:fs";
import postgres from "postgres";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.supabase", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]),
);
const sql = postgres(env.POSTGRES_URL_NON_POOLING.split("?")[0], { ssl: "require", max: 1, onnotice: () => {} });
const [cmd, id] = process.argv.slice(2);

try {
  if (!cmd) {
    const rows = await sql`
      select r.id, w.title, r.reason, r.created_at, m.display_name as by, md.uploader_name, md.r2_key
      from public.removal_requests r
      join public.weddings w on w.id = r.wedding_id
      join public.media md on md.wedding_id = r.wedding_id and md.id = r.media_id
      left join public.memberships m on m.wedding_id = r.wedding_id and m.user_id = r.requested_by
      where r.resolved_at is null order by r.created_at`;
    if (!rows.length) console.log("No open removal requests.");
    for (const r of rows) console.log(`${r.id}  ${r.title}  by ${r.by ?? "?"}  photo by ${r.uploader_name}  ${r.created_at.toISOString()}\n    reason: ${r.reason ?? "-"}\n    file: ${r.r2_key}`);
  } else if ((cmd === "remove" || cmd === "keep") && id) {
    const [r] = await sql`select wedding_id, media_id from public.removal_requests where id = ${id}`;
    if (!r) throw new Error("request not found");
    if (cmd === "remove") {
      const [m] = await sql`select r2_key, thumb_key, web_key from public.media where wedding_id = ${r.wedding_id} and id = ${r.media_id}`;
      const keys = [m.r2_key, m.thumb_key, m.web_key].filter(Boolean);
      const res = await fetch(`${env.SUPABASE_URL}/storage/v1/object/media`, {
        method: "DELETE",
        headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "content-type": "application/json" },
        body: JSON.stringify({ prefixes: keys }),
      });
      if (!res.ok) throw new Error(`storage delete failed ${res.status}`);
      await sql.begin(async (tx) => {
        await tx`select set_config('role', 'service_role', true)`;
        await tx`select public.delete_media(${r.wedding_id}, ${r.media_id})`;
      });
      console.log(`Removed photo and ${keys.length} file(s).`);
    } else {
      await sql`update public.removal_requests set resolved_at = now() where id = ${id}`;
      console.log("Request closed; the photo stays hidden from guests.");
    }
  } else {
    console.log("Usage: node scripts/removal-requests.mjs [remove|keep <request id>]");
  }
} finally {
  await sql.end();
}
