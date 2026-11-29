"use client";

import { useMemo, useState } from "react";
import { useLoad } from "@/lib/client/useLoad";
import type { Member } from "@/lib/client/types";
import { Spinner } from "@/components/ui/kit";
import { IconCheck } from "@/components/motifs/Icons";

/** Search everyone who joined and tick people (for chat groups). */
export function PeoplePicker({
  weddingId,
  selected,
  onChange,
  exclude = [],
}: {
  weddingId: string;
  selected: string[];
  onChange: (ids: string[]) => void;
  exclude?: string[];
}) {
  const { data, loading } = useLoad<{ members: Member[] }>(`/api/w/${weddingId}/guests`);
  const [q, setQ] = useState("");
  const people = useMemo(
    () =>
      (data?.members ?? [])
        .filter((m) => m.status === "active" && !exclude.includes(m.user_id))
        .filter((m) => !q.trim() || m.display_name.toLowerCase().includes(q.trim().toLowerCase())),
    [data, q, exclude],
  );
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  return (
    <div>
      <input className="input" type="search" placeholder="Search by name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search people" />
      <div className="mt-2 flex items-center justify-between text-sm text-ink-soft">
        <span>{selected.length} chosen</span>
        {people.length > 0 && (
          <button className="text-primary underline" onClick={() => onChange(Array.from(new Set([...selected, ...people.map((p) => p.user_id)])))}>
            Choose all {q ? "shown" : ""}
          </button>
        )}
      </div>
      <ul className="mt-2 max-h-[42dvh] divide-y divide-line-soft overflow-y-auto rounded-2xl bg-surface ring-1 ring-line-soft">
        {loading && <li className="p-6"><Spinner className="h-8 w-8" /></li>}
        {!loading && !people.length && <li className="p-4 text-center text-sm text-ink-soft">{q ? "Nobody by that name yet." : "Nobody else has joined yet."}</li>}
        {people.map((m) => {
          const on = selected.includes(m.user_id);
          return (
            <li key={m.user_id}>
              <button onClick={() => toggle(m.user_id)} className="flex w-full items-center gap-3 px-4 py-3 text-left" aria-pressed={on}>
                <span className={`grid h-6 w-6 flex-none place-items-center rounded-md ring-1 ${on ? "bg-primary text-gold-light ring-primary" : "ring-line"}`}>
                  {on && <IconCheck className="h-4 w-4" />}
                </span>
                <span className="flex-1 truncate text-ink">{m.display_name}</span>
                {m.role !== "guest" && <span className="text-xs text-ink-soft">{m.role === "owner" ? "Owner" : m.role === "co_host" ? "Admin" : "Photographer"}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
