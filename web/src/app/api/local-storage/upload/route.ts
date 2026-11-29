import { backend } from "@/lib/server/env";
import { localPath, localVerify } from "@/lib/server/storage";

/** Local mode only: stands in for the storage service's signed upload URL. */
export async function PUT(req: Request) {
  if (backend() !== "local") return new Response("Not found", { status: 404 });
  const u = new URL(req.url);
  const key = u.searchParams.get("key") ?? "";
  if (!localVerify("put", key, u.searchParams.get("exp") ?? "", u.searchParams.get("sig") ?? "")) {
    return new Response("Forbidden", { status: 403 });
  }
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length > 26214400) return new Response("Too large", { status: 413 });
  const p = await localPath(key);
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, buf);
  return new Response(null, { status: 200 });
}
