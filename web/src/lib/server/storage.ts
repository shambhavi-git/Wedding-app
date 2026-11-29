import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { backend, env } from "./env";

/**
 * Photo storage. Phones upload straight to storage with a short-lived signed
 * URL; the app server only hands out permissions after a database check (RLS).
 * Production: Supabase Storage, private bucket "media". Local: files on disk
 * behind HMAC-signed URLs. Keys look like w/<wedding>/m/<media>/orig.jpg
 * (gallery) and w/<wedding>/c/<photo>.jpg (couple story).
 */
const BUCKET = "media";

export type UploadTarget = { url: string; method: "PUT"; headers: Record<string, string> };

function sbHeaders(extra: Record<string, string> = {}) {
  return { authorization: `Bearer ${env.supabaseServiceKey()}`, apikey: env.supabaseServiceKey(), ...extra };
}

const encKey = (key: string) => key.split("/").map(encodeURIComponent).join("/");

// ---------------------------------------------------------------- local signing

function sign(parts: string) {
  return createHmac("sha256", env.localSecret()).update(parts).digest("base64url");
}

export function localVerify(op: "put" | "get", key: string, exp: string, sig: string) {
  if (!/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return false;
  const want = Buffer.from(sign(`${op}:${key}:${exp}`));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}

function localUrl(op: "put" | "get", key: string, seconds: number, download?: string) {
  const exp = String(Math.floor(Date.now() / 1000) + seconds);
  const q = new URLSearchParams({ key, exp, sig: sign(`${op}:${key}:${exp}`) });
  if (download) q.set("download", download);
  return `/api/local-storage/${op === "put" ? "upload" : "file"}?${q}`;
}

export async function localPath(key: string) {
  const path = await import("node:path");
  if (!/^w\/[0-9a-f-]{36}\/(m\/[0-9a-f-]{36}\/(orig|thumb|web)|invites\/[0-9a-f-]{36}|c\/[0-9a-f-]{36}|brand\/monogram)\.[a-z]{2,5}$/.test(key)) {
    throw new Error("bad_key");
  }
  return path.join(process.cwd(), ".data", "media", ...key.split("/"));
}

// ---------------------------------------------------------------- API

export async function createUploadTarget(key: string, contentType: string): Promise<UploadTarget> {
  if (backend() === "local") {
    return { url: localUrl("put", key, 3600), method: "PUT", headers: { "content-type": contentType } };
  }
  const res = await fetch(`${env.supabaseUrl()}/storage/v1/object/upload/sign/${BUCKET}/${encKey(key)}`, {
    method: "POST",
    // Upsert: a retried upload of the same pending photo may overwrite itself.
    headers: sbHeaders({ "content-type": "application/json", "x-upsert": "true" }),
    body: "{}",
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`storage_sign_upload_failed_${res.status}`);
  const { url } = (await res.json()) as { url: string };
  return {
    url: `${env.supabaseUrl()}/storage/v1${url}`,
    method: "PUT",
    headers: { "content-type": contentType, "x-upsert": "true" },
  };
}

/** Signed GET URLs for many keys at once (gallery pages). */
export async function signedUrls(keys: string[], seconds = 3600, download?: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  if (!keys.length) return out;
  if (backend() === "local") {
    for (const k of keys) out[k] = localUrl("get", k, seconds, download);
    return out;
  }
  const res = await fetch(`${env.supabaseUrl()}/storage/v1/object/sign/${BUCKET}`, {
    method: "POST",
    headers: sbHeaders({ "content-type": "application/json" }),
    body: JSON.stringify({ expiresIn: seconds, paths: keys }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`storage_sign_failed_${res.status}`);
  const rows = (await res.json()) as { path: string; signedURL?: string; error?: string }[];
  for (const r of rows) {
    if (r.signedURL) {
      const u = `${env.supabaseUrl()}/storage/v1${r.signedURL}`;
      out[r.path] = download ? `${u}&download=${encodeURIComponent(download)}` : u;
    }
  }
  return out;
}

/** Size of a stored object, or null if it does not exist. */
export async function objectSize(key: string): Promise<number | null> {
  if (backend() === "local") {
    const fs = await import("node:fs/promises");
    try {
      return (await fs.stat(await localPath(key))).size;
    } catch {
      return null;
    }
  }
  const res = await fetch(`${env.supabaseUrl()}/storage/v1/object/authenticated/${BUCKET}/${encKey(key)}`, {
    method: "HEAD",
    headers: sbHeaders(),
    cache: "no-store",
  });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`storage_head_failed_${res.status}`);
  return Number(res.headers.get("content-length") ?? "0");
}

/** Server-side upload (invite files go through the server). */
export async function putObject(key: string, body: Buffer, contentType: string) {
  if (backend() === "local") {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const p = await localPath(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, body);
    return;
  }
  const res = await fetch(`${env.supabaseUrl()}/storage/v1/object/${BUCKET}/${encKey(key)}`, {
    method: "POST",
    headers: sbHeaders({ "content-type": contentType, "x-upsert": "true" }),
    body: new Uint8Array(body),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`storage_put_failed_${res.status}`);
}

/** Create the private bucket if it is missing (run once by scripts/setup-supabase.mjs too). */
export async function ensureBucket() {
  if (backend() !== "supabase") return;
  await fetch(`${env.supabaseUrl()}/storage/v1/bucket`, {
    method: "POST",
    headers: sbHeaders({ "content-type": "application/json" }),
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false, file_size_limit: 26214400 }),
    cache: "no-store",
  });
}

/** Delete stored files (gallery closing). Missing files are ignored. */
export async function deleteObjects(keys: string[]) {
  if (!keys.length) return;
  if (backend() === "local") {
    const fs = await import("node:fs/promises");
    for (const k of keys) {
      try {
        await fs.rm(await localPath(k), { force: true });
      } catch {
        /* unknown key shape or already gone */
      }
    }
    return;
  }
  for (let i = 0; i < keys.length; i += 100) {
    const res = await fetch(`${env.supabaseUrl()}/storage/v1/object/${BUCKET}`, {
      method: "DELETE",
      headers: sbHeaders({ "content-type": "application/json" }),
      body: JSON.stringify({ prefixes: keys.slice(i, i + 100) }),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`storage_delete_failed_${res.status}`);
  }
}
