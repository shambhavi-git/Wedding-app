"use client";

import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { packById } from "@/lib/packs";
import { RowLink } from "@/components/ui/kit";
import { IconActivity, IconChevronRight, IconCrown, IconEdit, IconEye, IconGift, IconLogout, IconRupee, IconShare, IconToggle, IconCard } from "@/components/motifs/Icons";

export default function More() {
  const b = useBundle();
  const router = useRouter();
  const base = `/w/${b.wedding.id}/admin`;
  const chev = <IconChevronRight className="h-5 w-5 text-gold" />;
  const pack = packById(b.wedding.pack_id);
  return (
    <main className="page space-y-4 px-4 pt-4">
      <div>
        <p className="kicker">Your cockpit</p>
        <h1 className="title text-[32px]">More</h1>
      </div>
      <div className="card divide-y divide-line-soft overflow-hidden">
        <RowLink href={`${base}/details`} icon={<IconEdit className="h-5 w-5" />} title="Wedding details" subtitle="Names, dates, welcome note" right={chev} />
        <RowLink href={`${base}/sections`} icon={<IconToggle className="h-5 w-5" />} title="App sections" subtitle="Choose what guests see" right={chev} />
        <RowLink href={`${base}/shagun`} icon={<IconGift className="h-5 w-5" />} title="Shagun" subtitle="UPI ID, wishlist and blessings" right={chev} />
        <RowLink href={`${base}/invite`} icon={<IconCard className="h-5 w-5" />} title="Read my invite" subtitle="Fill the itinerary from your card" right={chev} />
      </div>
      <div className="card divide-y divide-line-soft overflow-hidden">
        <RowLink href={`${base}/share`} icon={<IconShare className="h-5 w-5" />} title="Share & QR" subtitle="Wedding link, venue QR, private links" right={chev} />
        <RowLink href={`${base}/team`} icon={<IconCrown className="h-5 w-5" />} title="Co-owners" subtitle="Up to 10 family members to help" right={chev} />
        <RowLink href={`${base}/billing`} icon={<IconRupee className="h-5 w-5" />} title="Pack & payments" subtitle={b.wedding.status === "draft" ? "Not live yet" : `${pack?.name ?? ""} · up to ${b.wedding.guest_cap} guests`} right={chev} />
        <RowLink href={`${base}/activity`} icon={<IconActivity className="h-5 w-5" />} title="Activity" subtitle="Who changed what" right={chev} />
      </div>
      <div className="card divide-y divide-line-soft overflow-hidden">
        <RowLink href={`/w/${b.wedding.id}`} icon={<IconEye className="h-5 w-5" />} title="See as a guest" subtitle="Exactly what guests see" right={chev} />
        <RowLink
          onClick={async () => {
            await api("/api/auth/signout", { method: "POST" }).catch(() => {});
            try {
              localStorage.clear();
            } catch {}
            router.replace("/");
          }}
          icon={<IconLogout className="h-5 w-5" />}
          title="Sign out"
        />
      </div>
    </main>
  );
}
