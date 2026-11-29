import "server-only";
import { z } from "zod";
import { asUser } from "./db";
import { HttpError, body, handle, requireSession, uuid } from "./http";

/**
 * Create / update / delete for a wedding's setup tables. Row-level security
 * decides who may write (the "setup" admin control); a write that RLS refuses
 * changes zero rows and returns 403.
 */
type Spec<S extends z.ZodObject> = {
  table: "functions" | "venues" | "menus";
  schema: S;
  columns: Record<keyof z.infer<S> & string, string>;
  cast?: Partial<Record<string, string>>;
};

function toCols<S extends z.ZodObject>(spec: Spec<S>, data: Record<string, unknown>) {
  const cols: string[] = [];
  const vals: unknown[] = [];
  for (const [k, col] of Object.entries(spec.columns) as [string, string][]) {
    if (data[k] === undefined) continue;
    let v = data[k];
    if (v === "") v = null;
    if (col === "items") v = JSON.stringify(v);
    cols.push(col);
    vals.push(v);
  }
  return { cols, vals };
}

export function collection<S extends z.ZodObject>(spec: Spec<S>) {
  return handle<{ id: string }>(async (req, { id }) => {
    uuid.parse(id);
    const s = await requireSession();
    const data = (await body(req, spec.schema)) as Record<string, unknown>;
    const { cols, vals } = toCols(spec, data);
    const ph = cols.map((c, i) => `$${i + 2}${spec.cast?.[c] ?? ""}`);
    const [row] = await asUser(s, (tx) =>
      tx.query<{ id: string }>(
        `insert into public.${spec.table} (wedding_id${cols.map((c) => ", " + c).join("")})
         values ($1${ph.map((p) => ", " + p).join("")}) returning id`,
        [id, ...vals],
      ),
    );
    return { id: row.id };
  });
}

export function item<S extends z.ZodObject>(spec: Spec<S>, idParam: string) {
  const PATCH = handle<Record<string, string>>(async (req, p) => {
    const id = uuid.parse(p.id);
    const rid = uuid.parse(p[idParam]);
    const s = await requireSession();
    const data = (await body(req, spec.schema.partial())) as Record<string, unknown>;
    const { cols, vals } = toCols(spec, data);
    if (!cols.length) return { ok: true };
    const sets = cols.map((c, i) => `${c} = $${i + 3}${spec.cast?.[c] ?? ""}`);
    const rows = await asUser(s, (tx) =>
      tx.query(`update public.${spec.table} set ${sets.join(", ")} where wedding_id = $1 and id = $2 returning id`, [id, rid, ...vals]),
    );
    if (!rows.length) throw new HttpError(403, "not_allowed");
    return { ok: true };
  });
  const DELETE = handle<Record<string, string>>(async (_req, p) => {
    const id = uuid.parse(p.id);
    const rid = uuid.parse(p[idParam]);
    const s = await requireSession();
    const rows = await asUser(s, (tx) =>
      tx.query(`delete from public.${spec.table} where wedding_id = $1 and id = $2 returning id`, [id, rid]),
    );
    if (!rows.length) throw new HttpError(403, "not_allowed");
    return { ok: true };
  });
  return { PATCH, DELETE };
}

const iso = z.string().datetime({ offset: true }).nullable();

export const FunctionSpec = {
  table: "functions" as const,
  schema: z.object({
    name: z.string().trim().min(1).max(120),
    startsAt: iso.optional(),
    endsAt: iso.optional(),
    venueId: uuid.nullable().optional(),
    dressCode: z.string().trim().max(300).nullable().optional(),
    visibility: z.enum(["all", "groups", "link_only"]).optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    sort: z.number().int().min(0).max(1000).optional(),
  }),
  columns: {
    name: "name",
    startsAt: "starts_at",
    endsAt: "ends_at",
    venueId: "venue_id",
    dressCode: "dress_code",
    visibility: "visibility",
    notes: "notes",
    sort: "sort",
  },
  cast: { starts_at: "::timestamptz", ends_at: "::timestamptz", venue_id: "::uuid" },
};

export const VenueSpec = {
  table: "venues" as const,
  schema: z.object({
    name: z.string().trim().min(1).max(200),
    address: z.string().trim().max(500).nullable().optional(),
    mapUrl: z.string().trim().url().startsWith("https://").max(1000).nullable().optional().or(z.literal("")),
    notes: z.string().trim().max(1000).nullable().optional(),
  }),
  columns: { name: "name", address: "address", mapUrl: "map_url", notes: "notes" },
};

const MenuItem = z.object({
  name: z.string().trim().min(1).max(120),
  note: z.string().trim().max(200).optional(),
  tag: z.enum(["veg", "nonveg", "jain", "vegan", "sweet", "drink"]).optional(),
});

export const MenuSpec = {
  table: "menus" as const,
  schema: z.object({
    functionId: uuid,
    meal: z.string().trim().min(1).max(120),
    items: z.array(MenuItem).max(80),
    sort: z.number().int().min(0).max(1000).optional(),
  }),
  columns: { functionId: "function_id", meal: "meal", items: "items", sort: "sort" },
  cast: { function_id: "::uuid", items: "::jsonb" },
};
