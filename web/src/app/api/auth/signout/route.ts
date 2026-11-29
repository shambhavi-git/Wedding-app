import { signOut } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";

export const POST = handle(async () => {
  await signOut();
  return { ok: true };
});
