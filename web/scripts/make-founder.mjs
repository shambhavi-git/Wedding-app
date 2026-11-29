// Give someone access to the founder console (/founder).
//   node scripts/make-founder.mjs someone@example.com      add (they must have signed up)
//   node scripts/make-founder.mjs --list                   who has access
//   node scripts/make-founder.mjs --remove someone@...     take access away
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
const args = process.argv.slice(2);

try {
  if (args[0] === "--list") {
    const rows = await sql`select u.email, p.created_at from public.platform_admins p join auth.users u on u.id = p.user_id order by p.created_at`;
    console.log(rows.length ? rows.map((r) => `${r.email}  (since ${r.created_at.toISOString().slice(0, 10)})`).join("\n") : "Nobody yet.");
  } else if (args[0] === "--remove" && args[1]) {
    const n = await sql`delete from public.platform_admins where user_id in (select id from auth.users where lower(email) = lower(${args[1]}))`;
    console.log(n.count ? "Removed." : "They did not have access.");
  } else if (args[0] && args[0].includes("@")) {
    const [u] = await sql`select id from auth.users where lower(email) = lower(${args[0]}) and not coalesce(is_anonymous, false)`;
    if (!u) throw new Error("No account with that email yet. Sign up on the website first, then run this again.");
    await sql`insert into public.platform_admins (user_id) values (${u.id}) on conflict do nothing`;
    console.log("Done. Open /founder on the website.");
  } else {
    console.log("Usage: node scripts/make-founder.mjs <email> | --list | --remove <email>");
  }
} finally {
  await sql.end();
}
