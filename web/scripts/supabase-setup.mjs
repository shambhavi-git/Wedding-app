// Sets up the hosted Supabase project: applies migrations (tracked in
// supabase_migrations.schema_migrations, the same table the Supabase CLI uses),
// creates the private "media" storage bucket, and verifies the result.
// Reads credentials from web/.env.supabase (git-ignored).
// Usage: node scripts/supabase-setup.mjs
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const here = dirname(fileURLToPath(import.meta.url));
const env = Object.fromEntries(
  readFileSync(join(here, "..", ".env.supabase"), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")];
    }),
);

const url = (env.POSTGRES_URL_NON_POOLING ?? env.POSTGRES_URL).split("?")[0];
const sql = postgres(url, { ssl: "require", max: 1, onnotice: () => {} });
const dir = join(here, "..", "..", "supabase", "migrations");

await sql`create schema if not exists supabase_migrations`;
await sql`create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text)`;
const done = new Set((await sql`select version from supabase_migrations.schema_migrations`).map((r) => r.version));

for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
  const version = file.split("_")[0];
  if (done.has(version)) {
    console.log(`already applied  ${file}`);
    continue;
  }
  const text = readFileSync(join(dir, file), "utf8");
  await sql.begin(async (tx) => {
    await tx.unsafe(text);
    await tx`insert into supabase_migrations.schema_migrations (version, statements, name)
             values (${version}, ${[text]}, ${file.replace(/^\d+_|\.sql$/g, "")})`;
  });
  console.log(`applied          ${file}`);
}

// Checks
const noRls = await sql`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`;
console.log(noRls.length ? `WARNING tables without RLS: ${noRls.map((r) => r.relname)}` : "check            every public table has RLS");
const feats = await sql`select count(*)::int as n from public.features`;
console.log(`check            ${feats[0].n} features in catalogue`);
const anon = await sql`select count(*)::int as n from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public'`;
console.log(anon[0].n ? `WARNING anon has ${anon[0].n} table grants` : "check            anon has no table access");
await sql.end();

// Storage bucket
const base = env.SUPABASE_URL.replace(/\/$/, "");
const headers = { authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, apikey: env.SUPABASE_SERVICE_ROLE_KEY, "content-type": "application/json" };
let res = await fetch(`${base}/storage/v1/bucket/media`, { headers });
if (res.status === 200) {
  console.log("storage          bucket 'media' exists");
} else {
  res = await fetch(`${base}/storage/v1/bucket`, {
    method: "POST",
    headers,
    body: JSON.stringify({ id: "media", name: "media", public: false, file_size_limit: 26214400 }),
  });
  console.log(res.ok ? "storage          created private bucket 'media'" : `storage          FAILED ${res.status} ${await res.text()}`);
}
const b = await (await fetch(`${base}/storage/v1/bucket/media`, { headers })).json();
console.log(`check            bucket public=${b.public}`);

// Auth settings the app needs (read-only check via the public settings endpoint)
const s = await (await fetch(`${base}/auth/v1/settings`, { headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY } })).json();
console.log(`auth             email=${s.external?.email} anonymous=${s.external?.anonymous_users ?? "unknown"} phone=${s.external?.phone}`);
