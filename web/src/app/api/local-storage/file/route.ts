import { backend } from "@/lib/server/env";
import { localPath, localVerify } from "@/lib/server/storage";

const TYPES: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", png: "image/png", heic: "image/heic", heif: "image/heif", pdf: "application/pdf",
};

/** Local mode only: stands in for the storage service's signed download URL. */
export async function GET(req: Request) {
  if (backend() !== "local") return new Response("Not found", { status: 404 });
  const u = new URL(req.url);
  const key = u.searchParams.get("key") ?? "";
  if (!localVerify("get", key, u.searchParams.get("exp") ?? "", u.searchParams.get("sig") ?? "")) {
    return new Response("Forbidden", { status: 403 });
  }
  const fs = await import("node:fs/promises");
  try {
    const buf = await fs.readFile(await localPath(key));
    const ext = key.split(".").pop() ?? "";
    const headers: Record<string, string> = {
      "content-type": TYPES[ext] ?? "application/octet-stream",
      "cache-control": "private, max-age=3600",
    };
    const dl = u.searchParams.get("download");
    if (dl) headers["content-disposition"] = `attachment; filename="${dl.replace(/"/g, "")}"`;
    return new Response(new Uint8Array(buf), { headers });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
