"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { isAdmin } from "@/lib/client/types";
import { seenKey, type ChatMessage } from "@/lib/client/chat";
import { useT } from "@/lib/client/i18n";
import { timeLabel, shortDay } from "@/lib/client/format";
import { Sheet, Spinner, Toggle, useConfirm, useToast } from "@/components/ui/kit";
import { PeoplePicker } from "@/components/app/PeoplePicker";
import { IconChevronLeft, IconSend, IconUsers, IconTrash, IconSettings } from "@/components/motifs/Icons";

type RoomInfo = { id: string; kind: "announcements" | "admins" | "group"; name: string; posting: "everyone" | "admins"; can_post: boolean };
type Load = { room: RoomInfo; messages: ChatMessage[]; members: { user_id: string; display_name: string }[] | null; visible: string[] | null };

/** One chat room. New messages arrive every few seconds while it's open. */
export default function ChatRoom({ params }: { params: Promise<{ rid: string }> }) {
  const { rid } = use(params);
  const b = useBundle();
  const toast = useToast();
  const { confirm, node: confirmNode } = useConfirm();
  const admin = isAdmin(b.me);
  const { t } = useT();
  const url = `/api/w/${b.wedding.id}/chat/${rid}`;
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [members, setMembers] = useState<{ user_id: string; display_name: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [manage, setManage] = useState(false);
  const [adding, setAdding] = useState<string[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const lastAt = useRef<string | null>(null);
  const stick = useRef(true);

  const scrollEnd = (smooth = true) => requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "end" }));
  const markSeen = (at: string | null) => {
    if (!at) return;
    try { localStorage.setItem(seenKey(rid), at); } catch {}
  };

  const loadAll = useCallback(async () => {
    try {
      const r = await api<Load>(url);
      setRoom(r.room);
      setMsgs(r.messages);
      setMembers(r.members ?? []);
      lastAt.current = r.messages.at(-1)?.created_at ?? null;
      markSeen(lastAt.current ?? new Date().toISOString());
      setError(null);
      scrollEnd(false);
    } catch (e) {
      setError(friendly(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  const poll = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    try {
      const since = lastAt.current ? `?since=${encodeURIComponent(lastAt.current)}` : "";
      const r = await api<Load>(url + since);
      setRoom(r.room);
      setMsgs((cur) => {
        // Drop messages an admin removed (the server lists the latest ones still visible).
        const visible = r.visible ? new Set(r.visible) : null;
        const keep = visible ? cur.filter((m) => visible.has(m.id)) : cur;
        const ids = new Set(keep.map((m) => m.id));
        const next = [...keep, ...r.messages.filter((m) => !ids.has(m.id))];
        if (r.messages.length) {
          lastAt.current = next.at(-1)!.created_at;
          markSeen(lastAt.current);
          if (stick.current) scrollEnd();
        }
        return next;
      });
    } catch {
      /* offline for a moment: try again next tick */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  useEffect(() => {
    void loadAll();
    const t = setInterval(() => void poll(), 4000);
    const onVis = () => document.visibilityState === "visible" && void poll();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [loadAll, poll]);

  async function send() {
    const body = text.trim();
    if (!body) return;
    setSending(true);
    try {
      const r = await api<{ message: ChatMessage }>(url, { body: { action: "send", body } });
      setText("");
      setMsgs((cur) => (cur.some((m) => m.id === r.message.id) ? cur : [...cur, r.message]));
      lastAt.current = r.message.created_at;
      markSeen(lastAt.current);
      stick.current = true;
      scrollEnd();
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setSending(false);
    }
  }

  async function remove(m: ChatMessage) {
    if (!admin) return;
    if (!(await confirm({ title: "Remove this message?", body: `"${m.body.slice(0, 120)}" will disappear for everyone.`, action: "Remove", danger: true }))) return;
    try {
      await api(url, { body: { action: "remove_message", messageId: m.id } });
      setMsgs((cur) => cur.filter((x) => x.id !== m.id));
    } catch (e) {
      toast(friendly(e), "error");
    }
  }

  async function setPosting(everyone: boolean) {
    try {
      await api(`/api/w/${b.wedding.id}/chat`, { body: { action: "posting", posting: everyone ? "everyone" : "admins" } });
      setRoom((r) => (r ? { ...r, posting: everyone ? "everyone" : "admins", can_post: true } : r));
      toast(everyone ? "Everyone can post announcements now" : "Only admins can post announcements");
    } catch (e) {
      toast(friendly(e), "error");
    }
  }

  async function changeMembers(add: string[], removeIds: string[]) {
    try {
      await api(url, { body: { action: "members", add, remove: removeIds } });
      setAdding([]);
      await loadAll();
      toast(add.length ? `Added ${add.length}` : "Removed from the group");
    } catch (e) {
      toast(friendly(e), "error");
    }
  }

  const back = `/w/${b.wedding.id}/chat`;
  return (
    <div className="flex h-dvh flex-col bg-bg sm:h-full">
      <header className="safe-top z-10 flex items-center gap-2 border-b border-line-soft bg-surface px-2 pb-2">
        <Link href={back} aria-label="Back to chats" className="grid h-11 w-11 place-items-center rounded-full text-primary"><IconChevronLeft className="h-6 w-6" /></Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-[22px] font-semibold leading-tight text-primary">{room ? (room.kind === "group" ? room.name : t(room.name)) : t("Chat")}</h1>
          <p className="truncate text-xs text-ink-soft">
            {room?.kind === "announcements" ? (room.posting === "admins" ? t("Everyone reads · admins post") : t("Everyone reads and posts")) : room?.kind === "admins" ? t("Only admins") : t("{n} people", { n: members.length })}
          </p>
        </div>
        {admin && room && room.kind !== "admins" && (
          <button onClick={() => setManage(true)} aria-label={room.kind === "group" ? "People in this group" : "Announcement settings"} className="grid h-11 w-11 place-items-center rounded-full text-primary">
            {room.kind === "group" ? <IconUsers className="h-6 w-6" /> : <IconSettings className="h-6 w-6" />}
          </button>
        )}
      </header>

      <div className="flex-1 overflow-y-auto px-3 py-4" onScroll={(e) => {
        const el = e.currentTarget;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
      }}>
        {error ? (
          <p className="card mx-1 p-5 text-ink-soft">{error}</p>
        ) : !room ? (
          <div className="py-16"><Spinner /></div>
        ) : !msgs.length ? (
          <p className="mx-auto mt-16 max-w-xs text-center font-display text-lg italic text-ink-soft">
            {room.kind === "announcements" ? t("News from the family will appear here.") : t("Say hello to start the conversation.")}
          </p>
        ) : (
          <ol className="space-y-1.5">
            {msgs.map((m, i) => {
              const day = shortDay(m.created_at);
              const showDay = i === 0 || shortDay(msgs[i - 1].created_at) !== day;
              const sameAsPrev = i > 0 && msgs[i - 1].sender_id === m.sender_id && !showDay;
              return (
                <li key={m.id}>
                  {showDay && <p className="my-3 text-center font-royal text-[10px] tracking-[0.25em] text-ink-faint">{day.toUpperCase()}</p>}
                  <div className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
                    <button
                      onContextMenu={(e) => { if (admin) { e.preventDefault(); void remove(m); } }}
                      onDoubleClick={() => void remove(m)}
                      className={`max-w-[82%] rounded-[20px] px-3.5 py-2 text-left ${m.mine ? "rounded-br-md bg-primary text-primary-ink" : room.kind === "announcements" ? "rounded-bl-md bg-gold-pale/80 text-ink ring-1 ring-gold/40" : "rounded-bl-md bg-surface text-ink ring-1 ring-line-soft"}`}
                    >
                      {!m.mine && !sameAsPrev && <span className="block text-xs font-semibold text-gold-deep">{m.sender_name}</span>}
                      <span className="whitespace-pre-wrap break-words text-[15px]">{m.body}</span>
                      <span className={`ml-2 inline-block align-bottom text-[10px] ${m.mine ? "text-primary-ink/60" : "text-ink-faint"}`}>{timeLabel(m.created_at)}</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        <div ref={endRef} />
      </div>

      {room && (room.can_post ? (
        <form
          className="flex items-end gap-2 border-t border-line-soft bg-surface px-3 pb-[max(env(safe-area-inset-bottom),10px)] pt-2"
          onSubmit={(e) => { e.preventDefault(); void send(); }}
        >
          <textarea
            className="input !min-h-[48px] max-h-32 flex-1 resize-none !py-3 leading-snug [field-sizing:content]"
            rows={1}
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); void send(); } }}
            placeholder={room.kind === "announcements" ? t("Write an announcement…") : t("Message")}
            aria-label="Message"
          />
          <button type="submit" disabled={sending || !text.trim()} aria-label="Send" className="grid h-12 w-12 flex-none place-items-center rounded-full bg-primary text-gold-light disabled:opacity-50">
            <IconSend className="h-5 w-5" />
          </button>
        </form>
      ) : (
        <p className="border-t border-line-soft bg-surface px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 text-center text-sm text-ink-soft">{t("Only admins post here.")}</p>
      ))}
      {admin && msgs.length > 0 && <p className="sr-only">Admins: double-tap or long-press a message to remove it.</p>}

      <Sheet open={manage} onClose={() => setManage(false)} title={room?.kind === "group" ? "People in this group" : "Announcements"}>
        {room?.kind === "announcements" ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[16px] font-medium text-ink">Everyone can post</span>
              <Toggle checked={room.posting === "everyone"} onChange={(v) => void setPosting(v)} label="Everyone can post" />
            </div>
            <p className="mt-2 text-sm text-ink-soft">Off: only admins post and guests read. On: every guest can post too.</p>
            <p className="mt-4 text-sm text-ink-soft">Everyone who joins the wedding is in Announcements automatically. Double-tap any message to remove it.</p>
          </>
        ) : (
          <>
            <ul className="divide-y divide-line-soft rounded-2xl bg-surface ring-1 ring-line-soft">
              {members.map((m) => (
                <li key={m.user_id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="flex-1 truncate text-ink">{m.display_name}</span>
                  <button className="grid h-9 w-9 place-items-center rounded-full text-danger" aria-label={`Remove ${m.display_name}`} onClick={() => void changeMembers([], [m.user_id])}>
                    <IconTrash className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
            <p className="label mt-5">Add people</p>
            <PeoplePicker weddingId={b.wedding.id} selected={adding} onChange={setAdding} exclude={members.map((m) => m.user_id)} />
            <button className="btn btn-primary btn-block mt-3" disabled={!adding.length} onClick={() => void changeMembers(adding, [])}>
              Add {adding.length || ""} to the group
            </button>
            <p className="mt-3 text-sm text-ink-soft">Double-tap any message to remove it.</p>
          </>
        )}
      </Sheet>
      {confirmNode}
    </div>
  );
}
