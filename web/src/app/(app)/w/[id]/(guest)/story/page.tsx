"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { isAdmin, sectionLive } from "@/lib/client/types";
import { weddingDates } from "@/lib/client/format";
import { useT } from "@/lib/client/i18n";
import { Empty } from "@/components/ui/kit";
import { IconHeart } from "@/components/motifs/Icons";
import { StoryTimeline } from "@/components/story/StoryTimeline";
import type { StoryData } from "@/components/story/types";

const cacheKey = (id: string) => `jh:story:${id}`;

/** Our story: the couple's chapters, for guests (admins see it exactly as guests do). */
export default function OurStory() {
  const b = useBundle();
  const w = b.wedding;
  const { t } = useT();
  const live = sectionLive(b, "couple_story");
  const admin = isAdmin(b.me);
  const [data, setData] = useState<StoryData | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!live && !admin) return;
    let gone = false;
    // Last good copy first (works with no signal), then the fresh one.
    try {
      const saved = localStorage.getItem(cacheKey(w.id));
      if (saved) setData(JSON.parse(saved) as StoryData);
    } catch {}
    api<StoryData>(`/api/w/${w.id}/story`)
      .then((d) => {
        if (gone) return;
        setData(d);
        setFailed(false);
        try {
          localStorage.setItem(cacheKey(w.id), JSON.stringify(d));
        } catch {}
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
    };
  }, [w.id, live, admin, attempt]);

  if (!live && !admin) {
    return (
      <main className="page px-4 pt-14">
        <Empty
          title={t("Our story isn't on for this wedding")}
          icon={<IconHeart className="h-8 w-8" />}
          action={<Link href={`/w/${w.id}`} className="btn btn-primary">{t("Back to home")}</Link>}
        />
      </main>
    );
  }

  // Guests never see drafts; admins preview exactly what guests get.
  const chapters = (data?.chapters ?? []).filter((c) => !c.hidden);
  const drafts = (data?.chapters ?? []).length - chapters.length;

  return (
    <main className="page pb-4">
      <StoryTimeline
        chapters={chapters}
        couple={data?.photos ?? []}
        one={w.couple_one ?? ""}
        two={w.couple_two ?? ""}
        dates={weddingDates(w.starts_on, w.ends_on)}
        city={w.city}
        startsOn={w.starts_on}
        base={`/w/${w.id}`}
        loading={!data && !failed}
      />
      {failed && !data && (
        <div className="card mx-4 mt-6 p-5 text-center">
          <p className="text-ink-soft">{t("Couldn't load the story. Check your signal and try again.")}</p>
          <button className="btn btn-primary mt-3" onClick={() => { setFailed(false); setAttempt((n) => n + 1); }}>{t("Try again")}</button>
        </div>
      )}
      {admin && (
        <p className="mx-6 mt-6 text-center text-sm text-ink-soft">
          {!live ? "Guests don't see this yet: the story is switched off or not in your pack. " : ""}
          {drafts > 0 ? `${drafts} draft chapter${drafts === 1 ? " is" : "s are"} hidden here, as for guests. ` : ""}
          <Link href={`/w/${w.id}/admin/story`} className="text-primary underline">Edit the story</Link>
        </p>
      )}
    </main>
  );
}
