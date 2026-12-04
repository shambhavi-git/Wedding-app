"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { isAdmin, sectionLive } from "@/lib/client/types";
import { relative } from "@/lib/client/format";
import { useLoad } from "@/lib/client/useLoad";
import { seenKey, type Room } from "@/lib/client/chat";
import { useT } from "@/lib/client/i18n";
import { Empty, SectionTitle, Sheet, Spinner, useToast } from "@/components/ui/kit";
import { PeoplePicker } from "@/components/app/PeoplePicker";
import { IconChat, IconChevronRight, IconCrown, IconLock, IconMegaphone, IconPlus, IconUsers } from "@/components/motifs/Icons";

/** Chat (Shahi): Announcements, the Admins room and groups, newest first. */
export default function ChatList() {
  const b = useBundle();
  const router = useRouter();
  const toast = useToast();
  const { t } = useT();
  const { data, loading, error, reload } = useLoad<{ rooms: Room[] }>(sectionLive(b, "chat") || isAdmin(b.me) ? `/api/w/${b.wedding.id}/chat` : null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [people, setPeople] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [seen, setSeen] = useState<Record<string, string>>({});

  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && void reload(), 20_000);
    return () => clearInterval(t);
  }, [reload]);
  useEffect(() => {
    const out: Record<string, string> = {};
    try {
      for (const r of data?.rooms ?? []) out[r.id] = localStorage.getItem(seenKey(r.id)) ?? "";
    } catch {}
    setSeen(out);
  }, [data]);

  async function create() {
    if (!name.trim()) return toast(t("Give the group a name."), "error");
    setBusy(true);
    try {
      const r = await api<{ roomId: string }>(`/api/w/${b.wedding.id}/chat`, { body: { action: "create_group", name: name.trim(), userIds: people } });
      setCreating(false);
      setName("");
      setPeople([]);
      router.push(`/w/${b.wedding.id}/chat/${r.roomId}`);
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(false);
    }
  }

  if (!sectionLive(b, "chat") && !isAdmin(b.me)) {
    return (
      <main className="page px-4 pt-14">
        <Empty icon={<IconLock className="h-8 w-8" />} title={t("Chat isn't on for this wedding")} />
      </main>
    );
  }

  const icon = (r: Room) => (r.kind === "announcements" ? IconMegaphone : r.kind === "admins" ? IconCrown : IconUsers);
  return (
    <main className="page px-4 pt-[max(env(safe-area-inset-top),16px)]">
      <div className="flex items-end justify-between pt-8">
        <SectionTitle kicker={t("Together")} title={t("Chat")} />
        {isAdmin(b.me) && (
          <button className="btn btn-primary btn-sm mb-3" onClick={() => setCreating(true)}><IconPlus className="h-4 w-4" /> {t("New group")}</button>
        )}
      </div>
      {loading ? (
        <div className="py-16"><Spinner /></div>
      ) : error ? (
        <p className="card p-5 text-ink-soft">{error}</p>
      ) : !data?.rooms.length ? (
        <Empty icon={<IconChat className="h-8 w-8" />} title={t("No chats yet")} />
      ) : (
        <ul className="space-y-2.5">
          {data.rooms.map((r, i) => {
            const Icon = icon(r);
            const unread = r.last_at && (!seen[r.id] || seen[r.id] < r.last_at);
            return (
              <li key={r.id} className="rise" style={{ "--i": i } as React.CSSProperties}>
                <Link href={`/w/${b.wedding.id}/chat/${r.id}`} className={`tap tap-soft card flex items-center gap-3 p-4 ${r.kind === "announcements" ? "ring-1 ring-gold/50" : ""}`}>
                  <span className={`grid h-12 w-12 flex-none place-items-center rounded-2xl ${r.kind === "group" ? "bg-gold-pale/70 text-primary" : "bg-primary text-gold-light"}`}>
                    <Icon className="h-6 w-6" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate font-display text-xl font-semibold text-primary">{r.kind === "group" ? r.name : t(r.name)}</span>
                      {r.last_at && <span className="flex-none text-xs text-ink-faint">{relative(r.last_at)}</span>}
                    </span>
                    <span className={`block truncate text-sm ${unread ? "font-semibold text-ink" : "text-ink-soft"}`}>
                      {r.last_body ? `${r.last_sender}: ${r.last_body}` : r.kind === "announcements" ? t("News from the family appears here") : r.kind === "admins" ? t("Just the admins") : t("{n} people", { n: r.members })}
                    </span>
                  </span>
                  {unread ? <span className="h-2.5 w-2.5 flex-none rounded-full bg-gold" aria-label={t("New messages")} /> : <IconChevronRight className="h-5 w-5 flex-none text-gold" />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {isAdmin(b.me) && !sectionLive(b, "chat") && (
        <p className="mt-4 text-center text-sm text-ink-soft">{t("Guests see chat once the wedding is on the Shahi pack.")}</p>
      )}
      <Sheet open={creating} onClose={() => setCreating(false)} title={t("New group")}>
        <label className="label" htmlFor="g-name">{t("Group name")}</label>
        <input id="g-name" className="input" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Bride's cousins")} />
        <p className="label mt-4">{t("Who's in it")}</p>
        <PeoplePicker weddingId={b.wedding.id} selected={people} onChange={setPeople} />
        <p className="mt-2 text-xs text-ink-soft">{t("You're added too. Only people in a group can see it.")}</p>
        <button className="btn btn-primary btn-block mt-4" disabled={busy || !name.trim()} onClick={() => void create()}>
          {busy ? t("Creating…") : people.length ? t("Create group with {n}", { n: people.length }) : t("Create group")}
        </button>
      </Sheet>
    </main>
  );
}
