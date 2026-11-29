"use client";

import Link from "next/link";
import { useEffect } from "react";
import { api } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { useLoad } from "@/lib/client/useLoad";
import { relative } from "@/lib/client/format";
import { packById } from "@/lib/packs";
import { BackHeader, Empty, Spinner } from "@/components/ui/kit";
import { CornerFlourish } from "@/components/motifs/Ornaments";
import { IconLetter, IconLock } from "@/components/motifs/Icons";

type B = { id: string; sender_name: string; body: string; created_at: string; read_at: string | null };

/** The main owner's inbox of blessings from guests. Nobody else can read it. */
export default function Blessings() {
  const b = useBundle();
  const owner = b.me.role === "owner";
  const included = Boolean(b.features.find((f) => f.feature_id === "blessings")?.included);
  const { data, loading } = useLoad<{ blessings: B[] }>(owner && included ? `/api/w/${b.wedding.id}/blessings` : null);
  const unread = data?.blessings.filter((x) => !x.read_at).length ?? 0;

  useEffect(() => {
    if (!unread) return;
    const t = setTimeout(() => {
      void api(`/api/w/${b.wedding.id}/blessings`, { method: "PATCH" }).then(() => b.refresh()).catch(() => {});
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unread, b.wedding.id]);

  return (
    <main className="page pb-10">
      <BackHeader kicker="Only for you" title="Blessings" back={`/w/${b.wedding.id}/admin/more`} />
      <div className="px-4">
        {!owner ? (
          <p className="card p-5 text-ink-soft">Blessings are private to the main owner.</p>
        ) : !included ? (
          <div className="card-dark p-6 text-center">
            <IconLock className="mx-auto h-8 w-8 text-gold-light" />
            <p className="mt-3 font-display text-2xl font-semibold text-primary-ink">Part of {packById("utsav")?.name} and {packById("shahi")?.name}</p>
            <p className="mt-1 text-primary-ink/80">Guests write to the couple from their home screen; the notes land here, for your eyes only.</p>
            <Link href={`/w/${b.wedding.id}/admin/billing`} className="btn btn-gold btn-block mt-5">See upgrade</Link>
          </div>
        ) : loading ? (
          <div className="py-10"><Spinner /></div>
        ) : !data?.blessings.length ? (
          <Empty icon={<IconLetter className="h-8 w-8" />} title="No blessings yet" body="Guests see a 'Leave a blessing' card on their home screen. Their notes arrive here." />
        ) : (
          <>
            <p className="mb-3 text-sm text-ink-soft">{data.blessings.length} blessing{data.blessings.length > 1 ? "s" : ""}{unread ? ` · ${unread} new` : ""}</p>
            <ul className="space-y-3">
              {data.blessings.map((x, i) => (
                <li key={x.id} className="rise card-royal relative px-5 py-5" style={{ "--i": Math.min(i, 10) } as React.CSSProperties}>
                  <CornerFlourish className="absolute right-2 top-2 h-7 w-7 rotate-90 text-gold/40" />
                  {!x.read_at && <span className="absolute left-3 top-3 h-2 w-2 rounded-full bg-gold" aria-label="New" />}
                  <p className="whitespace-pre-line font-display text-[19px] italic leading-relaxed text-ink">&ldquo;{x.body}&rdquo;</p>
                  <p className="mt-3 text-right text-sm text-ink-soft">- <span className="font-semibold text-primary">{x.sender_name}</span>, {relative(x.created_at)}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </main>
  );
}
