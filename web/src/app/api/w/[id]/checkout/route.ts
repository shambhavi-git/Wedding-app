import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { body, handle, requireHost, uuid } from "@/lib/server/http";
import { createOrder, quote } from "@/lib/server/payments";

const Schema = z.object({
  packId: z.enum(["shagun", "utsav", "shahi"]),
  extraGuestBlocks: z.number().int().min(0).max(50).default(0),
  extraPhotoBlocks: z.number().int().min(0).max(50).default(0),
});

/** Price check (GET ?pack=&extra=) without creating an order. */
export const GET = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireHost();
  const url = new URL(req.url);
  const b = Schema.parse({
    packId: url.searchParams.get("pack"),
    extraGuestBlocks: Number(url.searchParams.get("extra") ?? 0),
    extraPhotoBlocks: Number(url.searchParams.get("photos") ?? 0),
  });
  return asUser(s, (tx) => quote(tx, id, b.packId, b.extraGuestBlocks, b.extraPhotoBlocks));
});

/** Create an order; returns what the client needs to open the payment sheet. */
export const POST = handle<{ id: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const s = await requireHost();
  const b = await body(req, Schema);
  return createOrder(s, id, b.packId, b.extraGuestBlocks, b.extraPhotoBlocks);
});
