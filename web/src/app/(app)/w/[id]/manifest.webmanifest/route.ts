import { asService } from "@/lib/server/db";
import { APP_NAME } from "@/lib/brand";

/**
 * A home-screen app per wedding: opens straight into that wedding, named after
 * the couple. Only the couple's names are read (the id is unguessable).
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  let name = APP_NAME;
  let short = APP_NAME;
  if (/^[0-9a-f-]{36}$/.test(id)) {
    try {
      const [w] = await asService((tx) =>
        tx.query<{ couple_one: string | null; couple_two: string | null }>("select couple_one, couple_two from public.weddings where id = $1", [id]),
      );
      if (w?.couple_one && w.couple_two) {
        name = `${w.couple_one} & ${w.couple_two}`;
        short = `${w.couple_one[0]} & ${w.couple_two[0]}`.length <= 12 ? `${w.couple_one} & ${w.couple_two}`.slice(0, 24) : name;
      }
    } catch {
      /* fall back to the app name */
    }
  }
  return Response.json(
    {
      name,
      short_name: short,
      description: `The wedding of ${name}`,
      id: `/w/${id}`,
      start_url: `/w/${id}`,
      scope: "/",
      display: "standalone",
      orientation: "portrait",
      background_color: "#3f0a14",
      theme_color: "#3f0a14",
      icons: [
        { src: "/icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    { headers: { "content-type": "application/manifest+json", "cache-control": "public, max-age=3600" } },
  );
}
