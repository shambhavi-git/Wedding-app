"use client";

import { useBundle } from "@/lib/client/wedding";
import { useLoad } from "@/lib/client/useLoad";
import { relative } from "@/lib/client/format";
import { packById } from "@/lib/packs";
import { BackHeader, Empty, Spinner } from "@/components/ui/kit";
import { IconActivity } from "@/components/motifs/Icons";

type Row = { action: string; target: Record<string, unknown>; at: string; actor: string };

const PERM_NAMES: Record<string, string> = { setup: "itinerary", guests: "guests", photos: "photos", sections: "sections", shagun: "shagun", billing: "payments" };

function describe(r: Row, names: Map<string, string>): string {
  const t = r.target ?? {};
  const who = (id: unknown) => names.get(String(id)) ?? "someone";
  const nm = (x: unknown) => (typeof x === "string" && x ? ` "${x}"` : "");
  switch (r.action) {
    case "wedding.create": return "created the wedding";
    case "link.create": return t.function_id ? "created a private function link" : "created the wedding link";
    case "link.reset": return "reset a share link";
    case "link.window": return "changed when a link works";
    case "link.co_host_invite": return "invited a co-owner";
    case "member.co_host_joined": return "joined as a co-owner";
    case "member.remove": return `removed ${who(t.user_id)}`;
    case "member.restore": return `restored ${who(t.user_id)}`;
    case "member.role": return `made ${who(t.user_id)} ${t.role === "co_host" ? "a co-owner" : `a ${t.role}`}`;
    case "member.permissions": return `changed ${who(t.user_id)}'s controls to: ${((t.permissions as string[]) ?? []).map((p) => PERM_NAMES[p] ?? p).join(", ") || "view only"}`;
    case "media.hide": return "hid a photo";
    case "media.unhide": return "unhid a photo";
    case "media.delete": return "deleted a photo";
    case "media.move": return "moved a photo to another function";
    case "report.resolve": return "resolved a photo report";
    case "feature.on": return `showed ${t.feature} to guests`;
    case "feature.off": return `hid ${t.feature} from guests`;
    case "shagun.upi": return `changed the shagun UPI ID${t.old ? ` from ${t.old}` : ""} to ${t.new}`;
    case "order.paid": return `payment confirmed - ${packById(String(t.pack_id))?.name ?? ""} pack`;
    case "parse.confirm": return "saved the itinerary from the invite";
    case "member.admin_invited": return `invited ${who(t.user_id)} to be an admin`;
    case "member.admin_accepted": return "confirmed their email and became an admin";
    case "media.removal_requested": return "asked for a photo to be removed";
    case "media.removed": return "photo removed by the Jharokha team";
    case "chat.group_created": return `made the chat group "${String(t.name ?? "")}"`;
    case "chat.posting": return t.posting === "everyone" ? "let everyone post in Announcements" : "made Announcements admin-only";
    case "chat.message_removed": return "removed a chat message";
    case "function.add": return `added the function${nm(t.name)}`;
    case "function.update": return `changed the function${nm(t.name)}`;
    case "function.delete": return `deleted the function${nm(t.name)}`;
    case "venue.add": return `added the venue${nm(t.name)}`;
    case "venue.update": return `changed the venue${nm(t.name)}`;
    case "venue.delete": return `deleted the venue${nm(t.name)}`;
    case "menu.add": return `added the menu${nm(t.name)}`;
    case "menu.update": return `changed the menu${nm(t.name)}`;
    case "menu.delete": return `deleted the menu${nm(t.name)}`;
    case "goal.add": return `added a shagun dream${nm(t.name)}`;
    case "goal.update": return `changed the shagun dream${nm(t.name)}`;
    case "goal.delete": return `removed the shagun dream${nm(t.name)}`;
    case "chapter.add": return `added a chapter to Our story${nm(t.name)}`;
    case "chapter.update": return `changed the Our story chapter${nm(t.name)}`;
    case "chapter.delete": return `deleted the Our story chapter${nm(t.name)}`;
    case "story.photos": return "changed the Our story photos";
    case "details.update": return "updated the wedding details";
    case "touch.update": return "updated the couple's touch (look, hashtag, tagline or monogram)";
    case "games.answers_cleared": return "cleared the guests' game answers";
    case "games.standard_restored": return "restored the standard game questions";
    case "order.claimed": return "told us a UPI payment was sent";
    case "order.not_received": return "payment not received - the Jharokha team is following up";
    case "test.pack": return `switched the test pack to ${packById(String(t.pack_id))?.name ?? String(t.pack_id ?? "")}`;
    case "test.reset": return "reset the test payments (back to unpaid)";
    case "gallery.closed": return "gallery closed at the end of the pack's time";
    default: return `made a change (${r.action.replace(/[._]/g, " ")})`;
  }
}

export default function Activity() {
  const b = useBundle();
  const { data, loading } = useLoad<{ activity: Row[] }>(`/api/w/${b.wedding.id}/audit`);
  const members = useLoad<{ members: { user_id: string; display_name: string }[] }>(`/api/w/${b.wedding.id}/guests`);
  const names = new Map((members.data?.members ?? []).map((m) => [m.user_id, m.display_name]));
  return (
    <main className="page pb-10">
      <BackHeader kicker="Every change, recorded" title="Activity" back={`/w/${b.wedding.id}/admin/more`} />
      <div className="px-4">
        {loading ? <div className="py-10"><Spinner /></div> : !data?.activity.length ? (
          <Empty icon={<IconActivity className="h-8 w-8" />} title="Nothing yet" />
        ) : (
          <ol className="relative ml-2 border-l border-gold/40 pl-5">
            {data.activity.map((r, i) => (
              <li key={i} className="relative mb-4">
                <span className="absolute -left-[26px] top-2 h-2.5 w-2.5 rounded-full bg-gold" />
                <p className="text-[15px] text-ink"><strong className="font-semibold">{r.actor}</strong> {describe(r, names)}</p>
                <p className="text-xs text-ink-soft">{relative(r.at)}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </main>
  );
}
