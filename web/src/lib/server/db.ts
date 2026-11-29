import "server-only";
import { backend, env } from "./env";

/**
 * The only way server code touches the database.
 *
 *   asUser(session, tx => ...)  runs as role "authenticated" with the user's
 *                               claims, so every row-level security policy applies.
 *   asService(tx => ...)        runs as "service_role" (bypasses RLS). Only for
 *                               payment activation, upload verification and other
 *                               server-decided steps - never with raw user input.
 *
 * Each call is one transaction. Production uses postgres.js against the Supabase
 * pooler; local mode uses PGlite running the same migrations.
 */
export interface Tx {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
}

export type Claims = { sub: string; is_anonymous: boolean; role?: string };

type Begin = <R>(fn: (tx: Tx) => Promise<R>) => Promise<R>;

const g = globalThis as unknown as { __jhBegin?: Promise<Begin> };

async function makePostgres(): Promise<Begin> {
  const postgres = (await import("postgres")).default;
  // Drop query options (sslmode, pooler hints) and set TLS explicitly.
  const url = env.databaseUrl().split("?")[0];
  const sql = postgres(url, {
    ssl: "require",
    prepare: false, // required by the Supabase transaction pooler
    max: 5,
    idle_timeout: 20,
    connect_timeout: 10,
    // int8 comes back as a string; queries cast counts and amounts explicitly.
  });
  return (fn) =>
    sql.begin(async (t) => {
      const tx: Tx = {
        query: async (text, params = []) =>
          (await t.unsafe(text, params as never[])) as unknown as never[],
      };
      return fn(tx);
    }) as never;
}

async function makeLocal(): Promise<Begin> {
  const { PGlite } = await import("@electric-sql/pglite");
  const fs = await import("node:fs");
  const path = await import("node:path");
  const root = path.resolve(process.cwd(), "..");
  const dataDir = path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(dataDir, { recursive: true });
  const db = await PGlite.create({ dataDir });

  const fresh = (await db.query<{ n: number }>(
    "select count(*)::int as n from pg_namespace where nspname = 'auth'",
  )).rows[0].n === 0;
  if (fresh) {
    await db.exec(fs.readFileSync(path.join(root, "tools/db-test/supabase-stub.sql"), "utf8"));
    await db.exec("create table if not exists public._local_migrations (name text primary key)");
    await db.exec("alter table public._local_migrations enable row level security");
  }
  const dir = path.join(root, "supabase/migrations");
  const applied = new Set(
    (await db.query<{ name: string }>("select name from public._local_migrations")).rows.map((r) => r.name),
  );
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
    if (applied.has(f)) continue;
    await db.exec(fs.readFileSync(path.join(dir, f), "utf8"));
    await db.query("insert into public._local_migrations (name) values ($1)", [f]);
  }

  return (fn) =>
    db.transaction(async (t) => {
      const tx: Tx = { query: async (text, params = []) => (await t.query(text, params)).rows as never[] };
      return fn(tx);
    }) as never;
}

function begin(): Promise<Begin> {
  if (!g.__jhBegin) {
    const b = backend();
    if (b === "unconfigured") throw new ServiceUnavailable();
    g.__jhBegin = b === "supabase" ? makePostgres() : makeLocal();
    g.__jhBegin.catch(() => (g.__jhBegin = undefined));
  }
  return g.__jhBegin;
}

export class ServiceUnavailable extends Error {
  constructor() {
    super("service_not_configured");
  }
}

export async function asUser<R>(claims: Claims, fn: (tx: Tx) => Promise<R>): Promise<R> {
  const b = await begin();
  return b(async (tx) => {
    await tx.query(
      "select set_config('role', 'authenticated', true), set_config('request.jwt.claims', $1, true)",
      [JSON.stringify({ sub: claims.sub, role: "authenticated", is_anonymous: claims.is_anonymous })],
    );
    return fn(tx);
  });
}

export async function asService<R>(fn: (tx: Tx) => Promise<R>): Promise<R> {
  const b = await begin();
  return b(async (tx) => {
    await tx.query("select set_config('role', 'service_role', true), set_config('request.jwt.claims', '', true)");
    return fn(tx);
  });
}

/** Local mode only: create the auth.users row that Supabase Auth would create. */
export async function localEnsureUser(id: string, fields: { email?: string; phone?: string; anonymous: boolean }) {
  const b = await begin();
  await b((tx) =>
    tx.query(
      `insert into auth.users (id, email, phone, is_anonymous) values ($1, $2, $3, $4)
       on conflict (id) do update set email = coalesce(excluded.email, auth.users.email),
         phone = coalesce(excluded.phone, auth.users.phone), is_anonymous = excluded.is_anonymous`,
      [id, fields.email ?? null, fields.phone ?? null, fields.anonymous],
    ),
  );
}

export async function localFindUser(by: { email?: string; phone?: string }): Promise<string | null> {
  const b = await begin();
  const rows = await b((tx) =>
    tx.query<{ id: string }>(
      "select id from auth.users where (email = $1 and $1 is not null) or (phone = $2 and $2 is not null) limit 1",
      [by.email ?? null, by.phone ?? null],
    ),
  );
  return rows[0]?.id ?? null;
}
