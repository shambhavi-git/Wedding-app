import "server-only";
import { z } from "zod";
import { AuthError, getSession, type Session } from "./auth";
import { ServiceUnavailable, asService } from "./db";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Ctx<P> = { params: Promise<P> };

/**
 * Wraps a Route Handler: JSON in/out, and maps database refusals to clear
 * HTTP errors. Error "codes" are the short messages raised by the database
 * (e.g. "guest_cap_reached"); the app turns them into friendly text.
 */
export function handle<P = Record<string, string>>(fn: (req: Request, params: P) => Promise<unknown>) {
  return async (req: Request, ctx: Ctx<P>) => {
    try {
      const params = (await ctx?.params) ?? ({} as P);
      await refuseIfUnpaid(req);
      const out = await fn(req, params);
      if (out instanceof Response) return out;
      return Response.json(out ?? { ok: true }, { headers: { "cache-control": "no-store" } });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

/** Parts of a wedding that still work before payment: the couple's own details, and paying. */
const OPEN_BEFORE_PAYMENT = new Set(["", "checkout", "orders", "test-pack", "me"]);

/**
 * A wedding that has not been paid for can be looked around but not set up or used:
 * every change under /api/w/<id>/... is refused with 402 until a pack is active.
 * One check here covers every route, so no page can forget it.
 */
async function refuseIfUnpaid(req: Request) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return;
  const m = new URL(req.url).pathname.match(/^\/api\/w\/([0-9a-f-]{36})(?:\/([^/]+))?/i);
  if (!m || OPEN_BEFORE_PAYMENT.has(m[2] ?? "")) return;
  const rows = await asService((tx) => tx.query<{ status: string }>("select status from public.weddings where id = $1", [m[1]]));
  if (rows[0]?.status === "draft") throw new HttpError(402, "pay_to_unlock");
}

export function errorResponse(e: unknown) {
  const body = (status: number, error: string, detail?: string) =>
    Response.json({ error, detail }, { status, headers: { "cache-control": "no-store" } });
  if (e instanceof HttpError) return body(e.status, e.message);
  if (e instanceof ServiceUnavailable) return body(503, "service_not_configured");
  if (e instanceof AuthError) {
    if (e.message === "email_in_use") return body(409, "email_in_use");
    return body(e.status === 429 ? 429 : 400, "auth_failed", e.message);
  }
  if (e instanceof z.ZodError) return body(400, "invalid_input", e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  const err = e as { code?: string; message?: string };
  if (err && typeof err.code === "string" && /^[0-9A-Z]{5}$/.test(err.code)) {
    const msg = err.message ?? "database_error";
    const short = /^[a-z_]+$/.test(msg) ? msg : undefined;
    switch (err.code) {
      case "42501": return body(403, short ?? "not_allowed");
      case "22023": return body(400, short ?? "invalid_input");
      case "23514": return body(400, short ?? "invalid_value", msg);
      case "23505": return body(409, short ?? "already_exists");
      case "23503": return body(400, short ?? "not_found");
      case "53400": return body(409, short ?? "limit_reached");
      case "P0001": return body(400, short ?? "invalid_input");
    }
  }
  console.error("Unhandled API error", e);
  return body(500, "server_error");
}

export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) throw new HttpError(401, "not_signed_in");
  return s;
}

export async function requireHost(): Promise<Session> {
  const s = await requireSession();
  if (s.is_anonymous) throw new HttpError(401, "host_sign_in_required");
  return s;
}

export async function body<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new HttpError(400, "invalid_json");
  }
  return schema.parse(json);
}

export const uuid = z.string().uuid();
