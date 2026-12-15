"use client";

import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { packById } from "@/lib/packs";
import { RowLink } from "@/components/ui/kit";
import { IconGames } from "@/components/games/shared";
import { IconActivity, IconChat, IconChevronRight, IconCrown, IconEdit, IconEye, IconGift, IconHash, IconImage, IconLetter, IconLock, IconLogout, IconRupee, IconShare, IconToggle, IconCard } from "@/components/motifs/Icons";

export default function More() {
  const b = useBundle();
  const router = useRouter();
  const base = `/w/${b.wedding.id}/admin`;
  const chev = <IconChevronRight className="h-5 w-5 text-gold" />;
  const pack = packById(b.wedding.pack_id);
  const has = (f: string) => Boolean(b.features.find((x) => x.feature_id === f)?.included);
  const lockFor = (f: string) => {
    const p = packById(b.features.find((x) => x.feature_id === f)?.cheapest_pack ?? null);
    return <span className="flex items-center gap-1 text-xs text-ink-soft"><IconLock className="h-3.5 w-3.5" /> {p?.name ?? "Upgrade"}</span>;
  };
  return (
    <main className="page space-y-4 px-4 pt-4">
      <div>
        <p className="kicker">Your cockpit</p>
        <h1 className="title text-[32px]">More</h1>
      </div>
      <div className="card divide-y divide-line-soft overflow-hidden">
        <RowLink href={`${base}/details`} icon={<IconEdit className="h-5 w-5" />} title="Wedding details" subtitle="Couple's names, dates, welcome note" right={chev} />
        <RowLink href={`${base}/touch`} icon={<IconHash className="h-5 w-5" />} title="Your wedding's touch" subtitle="Hashtag, a line of your own, designed initials" right={chev} />
        <RowLink href={`${base}/story`} icon={<IconImage className="h-5 w-5" />} title="Our story" subtitle="The couple's photos, animated for guests" right={has("couple_story") ? chev : lockFor("couple_story")} />
        {b.me.role === "owner" && (
          <RowLink href={`${base}/blessings`} icon={<IconLetter className="h-5 w-5" />} title="Blessings" subtitle="Notes from guests - only you read them" right={!has("blessings") ? lockFor("blessings") : b.blessingsUnread ? <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-gold-light">{b.blessingsUnread} new</span> : chev} />
        )}
        <RowLink href={has("chat") ? `/w/${b.wedding.id}/chat` : `${base}/billing`} icon={<IconChat className="h-5 w-5" />} title="Chat" subtitle="Announcements, admins and groups" right={has("chat") ? chev : lockFor("chat")} />
        <RowLink href={`${base}/games`} icon={<IconGames className="h-5 w-5" />} title="Couple quiz & games" subtitle="Who is more kharcheela? Fun questions for guests" right={has("games") ? chev : lockFor("games")} />
        <RowLink href={`${base}/sections`} icon={<IconToggle className="h-5 w-5" />} title="App sections" subtitle="Choose what guests see" right={chev} />
        <RowLink href={`${base}/shagun`} icon={<IconGift className="h-5 w-5" />} title="Shagun" subtitle="UPI ID and the couple's dreams" right={chev} />
        <RowLink href={`${base}/invite`} icon={<IconCard className="h-5 w-5" />} title="Read my invite" subtitle="Fill the itinerary from your card" right={chev} />
      </div>
      <div className="card divide-y divide-line-soft overflow-hidden">
        <RowLink href={`${base}/share`} icon={<IconShare className="h-5 w-5" />} title="Share & QR" subtitle="Wedding link, venue QR, private links" right={chev} />
        <RowLink href={`${base}/team`} icon={<IconCrown className="h-5 w-5" />} title="Co-owners" subtitle={`Up to ${b.wedding.co_host_cap} family members to help`} right={chev} />
        <RowLink href={`${base}/billing`} icon={<IconRupee className="h-5 w-5" />} title="Pack & payments" subtitle={b.wedding.status === "draft" ? "Not live yet" : `${pack?.name ?? ""} · ${b.wedding.guest_cap === null ? "unlimited guests" : `up to ${b.wedding.guest_cap} guests`}`} right={chev} />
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
