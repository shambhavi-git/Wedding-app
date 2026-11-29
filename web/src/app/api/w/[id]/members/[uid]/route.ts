import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { body, handle, requireSession, uuid } from "@/lib/server/http";

const PERMS = ["setup", "guests", "photos", "sections", "shagun", "billing"] as const;

const Schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("remove") }),
  z.object({ action: z.literal("restore") }),
  z.object({ action: z.literal("role"), role: z.enum(["co_host", "photographer", "guest"]) }),
  z.object({ action: z.literal("permissions"), permissions: z.array(z.enum(PERMS)).max(6) }),
  z.object({ action: z.literal("make_admin") }),
  z.object({ action: z.literal("cancel_admin") }),
  z.object({
    action: z.literal("stay"),
    place: z.string().trim().max(80).default(""),
    room: z.string().trim().max(30).default(""),
    note: z.string().trim().max(200).default(""),
  }),
]);

/** Remove / restore a member, change their role, or set a co-owner's controls. */
export const POST = handle<{ id: string; uid: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const uid = uuid.parse(p.uid);
  const s = await requireSession();
  const b = await body(req, Schema);
  const result = await asUser(s, async (tx) => {
    if (b.action === "make_admin") {
      const [r] = await tx.query<{ r: string }>("select public.invite_admin($1, $2) as r", [id, uid]);
      return r.r;
    }
    if (b.action === "stay") await tx.query("select public.set_member_stay($1, $2, $3, $4, $5)", [id, uid, b.place, b.room, b.note]);
    if (b.action === "cancel_admin") await tx.query("select public.cancel_admin_invite($1, $2)", [id, uid]);
    if (b.action === "remove") await tx.query("select public.remove_member($1, $2)", [id, uid]);
    if (b.action === "restore") await tx.query("select public.restore_member($1, $2)", [id, uid]);
    if (b.action === "role") await tx.query("select public.set_member_role($1, $2, $3)", [id, uid, b.role]);
    if (b.action === "permissions")
      await tx.query("select public.set_admin_permissions($1, $2, $3::text[])", [id, uid, b.permissions]);
    return "ok";
  });
  return { ok: true, result };
});
