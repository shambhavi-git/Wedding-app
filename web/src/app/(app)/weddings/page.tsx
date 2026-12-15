"use client";

import Link from "next/link";
import { useLoad } from "@/lib/client/useLoad";
import { weddingDates } from "@/lib/client/format";
import { packById } from "@/lib/packs";
import { Empty, FullScreenLoader, Monogram, SectionTitle } from "@/components/ui/kit";
import { MarigoldToran } from "@/components/motifs/Ornaments";
import { IconChevronRight, IconCrown, IconPlus } from "@/components/motifs/Icons";
import { greetingName } from "@/lib/client/names";

type Me = { user: { profile: { full_name: string } | null } | null; weddings: { id: string; couple_one: string | null; couple_two: string | null; status: string; pack_id: string | null; starts_on: string | null; city: string | null; role: string }[] };

/** Every wedding this person belongs to (planners and families with several). */
export default function MyWeddings() {
  const { data, loading } = useLoad<Me>("/api/me");
  if (loading) return <FullScreenLoader />;
  const ws = data?.weddings ?? [];
  return (
    <main className="page relative min-h-dvh pb-10 sm:min-h-full">
      {/* In the page flow (not laid over it), so the greeting always starts below the garland. */}
      <MarigoldToran className="pointer-events-none block aspect-[13/2] w-full" />
      <div className="px-4">
      <SectionTitle kicker={data?.user?.profile?.full_name ? `Namaste, ${greetingName(data.user.profile.full_name)}` : "Namaste"} title="Your weddings" />
      <div className="mt-6 space-y-3">
        {!ws.length ? (
          <Empty icon={<IconCrown className="h-8 w-8" />} title="No weddings yet" action={<Link href="/start" className="btn btn-primary">Begin a wedding</Link>} />
        ) : (
          ws.map((w) => {
            const admin = w.role === "owner" || w.role === "co_host";
            return (
              <Link key={w.id} href={admin ? `/w/${w.id}/admin` : `/w/${w.id}`} className="card-royal flex items-center gap-4 p-4">
                <Monogram a={w.couple_one} b={w.couple_two} className="h-16 w-16 flex-none" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-xl font-semibold text-primary">{w.couple_one} &amp; {w.couple_two}</p>
                  <p className="truncate text-sm text-ink-soft">{[weddingDates(w.starts_on, null), w.city].filter(Boolean).join(" · ")}</p>
                  <p className="mt-0.5 text-xs text-gold-deep">{admin ? (w.role === "owner" ? "Owner" : "Co-owner") : "Guest"} · {w.status === "draft" ? "not live yet" : packById(w.pack_id)?.name}</p>
                </div>
                <IconChevronRight className="h-5 w-5 text-gold" />
              </Link>
            );
          })
        )}
        <Link href="/start" className="card flex items-center justify-center gap-2 p-4 text-primary"><IconPlus className="h-5 w-5" /> Begin another wedding</Link>
      </div>
      </div>
    </main>
  );
}
