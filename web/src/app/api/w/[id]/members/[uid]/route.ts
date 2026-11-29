import { z } from "zod";
import { asUser } from "@/lib/server/db";
import { body, handle, requireSession, uuid } from "@/lib/server/http";

const PERMS = ["setup", "guests", "photos", "sections", "shagun", "billing"] as const;

const Schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("remove") }),
  z.object({ action: z.literal("restore") }),
  z.object({ action: z.literal("role"), role: z.enum(["co_host", "photographer", "guest"]) }),
  z.object({ action: z.literal("permissions"), permissions: z.array(z.enum(PERMS)).max(6) }),
]);

/** Remove / restore a member, change their role, or set a co-owner's controls. */
export const POST = handle<{ id: string; uid: string }>(async (req, p) => {
  const id = uuid.parse(p.id);
  const uid = uuid.parse(p.uid);
  const s = await requireSession();
  const b = await body(req, Schema);
  await asUser(s, async (tx) => {
    if (b.action === "remove") await tx.query("select public.remove_member($1, $2)", [id, uid]);
    if (b.action === "restore") await tx.query("select public.restore_member($1, $2)", [id, uid]);
    if (b.action === "role") await tx.query("select public.set_member_role($1, $2, $3)", [id, uid, b.role]);
    if (b.action === "permissions")
      await tx.query("select public.set_admin_permissions($1, $2, $3::text[])", [id, uid, b.permissions]);
  });
  return { ok: true };
});
