"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { sectionLive } from "@/lib/client/types";
import { useLoad } from "@/lib/client/useLoad";
import { useT } from "@/lib/client/i18n";
import { BackHeader, Empty, PetalBurst, Spinner, useToast } from "@/components/ui/kit";
import { LotusDivider } from "@/components/motifs/Ornaments";
import { IconChevronLeft, IconChevronRight } from "@/components/motifs/Icons";
import { GameCard, Leaderboard } from "@/components/games/GameCard";
import { IconGames, gameError, type GameQuestion, type GamesData } from "@/components/games/shared";

/**
 * Couple quiz & games for guests: one question per card. Tap the bride's or
 * groom's side (or an option), then watch how everyone voted. Once the family
 * reveals the answers: the right answers, your score and the leaderboard.
 */
export default function Games() {
  const b = useBundle();
  const w = b.wedding;
  const toast = useToast();
  const { t } = useT();
  const live = sectionLive(b, "games");
  const { data, loading, error, reload, setData } = useLoad<GamesData>(live ? `/api/w/${w.id}/games` : null);
  const [cur, setCur] = useState<string | null>(null);
  const [dir, setDir] = useState<1 | -1>(1);
  const [busy, setBusy] = useState(false);
  const [burst, setBurst] = useState(0);
  const startX = useRef<number | null>(null);

  // Live percentages: refresh every 20 s while the screen is open.
  useEffect(() => {
    if (!live) return;
    const tick = setInterval(() => document.visibilityState === "visible" && void reload(), 20_000);
    return () => clearInterval(tick);
  }, [live, reload]);

  const qs = useMemo(() => data?.questions ?? [], [data]);
  const firstOpen = qs.findIndex((q) => q.my_choice === null);
  const idx = Math.max(0, cur ? qs.findIndex((q) => q.id === cur) : data?.revealed ? 0 : firstOpen === -1 ? 0 : firstOpen);
  const q: GameQuestion | undefined = qs[idx];
  const answered = qs.filter((x) => x.my_choice !== null).length;
  const scorable = qs.filter((x) => x.correct !== null && x.my_choice !== null);
  const score = scorable.filter((x) => x.my_choice === x.correct).length;
  const allDone = qs.length > 0 && answered === qs.length;
  const one = w.couple_one ?? "";
  const two = w.couple_two ?? "";

  const go = (to: number) => {
    if (to < 0 || to >= qs.length) return;
    setDir(to > idx ? 1 : -1);
    setCur(qs[to].id);
  };
  const nextOpen = () => {
    const after = qs.findIndex((x, i) => i > idx && x.my_choice === null);
    const any = after === -1 ? qs.findIndex((x) => x.my_choice === null) : after;
    go(any === -1 ? Math.min(idx + 1, qs.length - 1) : any);
  };

  async function answer(choice: number) {
    if (!q || busy) return;
    setBusy(true);
    try {
      const r = await api<{ question: GameQuestion | null }>(`/api/w/${w.id}/games/answer`, { body: { questionId: q.id, choice } });
      setCur(q.id);
      if (r.question) setData((d) => (d ? { ...d, questions: d.questions.map((x) => (x.id === q.id ? r.question! : x)) } : d));
      if (answered + 1 === qs.length) setBurst((n) => n + 1);
    } catch (e) {
      toast(gameError(e), "error");
      await reload();
    } finally {
      setBusy(false);
    }
  }

  if (!live)
    return (
      <main className="page px-4 pt-16">
        <Empty icon={<IconGames className="h-8 w-8" />} title={t("Games")} body={t("Games aren't on for this wedding right now.")} />
      </main>
    );

  return (
    <main className="page pb-10">
      <BackHeader kicker={t("Couple quiz")} title={t("Games")} back={`/w/${w.id}`} />
      {burst > 0 && <PetalBurst key={burst} />}
      <div className="space-y-5 px-4">
        <div className="rise text-center">
          <p className="font-display text-[22px] italic leading-snug text-ink-soft">{t("How well do you know {one} & {two}?", { one, two })}</p>
          <LotusDivider className="mx-auto mt-2 h-5 w-40 text-gold" />
        </div>

        {loading && !data ? (
          <div className="py-16"><Spinner /></div>
        ) : error && !data ? (
          <Empty title={t("Games")} body={error} action={<button className="btn btn-primary" onClick={() => void reload()}>{t("Try again")}</button>} />
        ) : !qs.length ? (
          <Empty icon={<IconGames className="h-8 w-8" />} title={t("No questions yet")} body={t("The family is preparing the questions. Check back soon.")} />
        ) : (
          <>
            {/* Progress: one dot per question */}
            <div className="flex flex-wrap justify-center gap-1.5" aria-label={t("{n} of {total} answered", { n: answered, total: qs.length })}>
              {qs.map((x, i) => (
                <button
                  key={x.id}
                  aria-label={t("Question {n}", { n: i + 1 })}
                  onClick={() => go(i)}
                  className={`h-2.5 rounded-full transition-all duration-300 ${i === idx ? "w-6 bg-primary" : x.my_choice !== null ? "w-2.5 bg-gold" : "w-2.5 bg-line"}`}
                />
              ))}
            </div>
            <p className="-mt-2 text-center text-sm text-ink-soft">{t("{n} of {total} answered", { n: answered, total: qs.length })}</p>

            {q && (
              <div
                className="touch-pan-y"
                onPointerDown={(e) => (startX.current = e.clientX)}
                onPointerUp={(e) => {
                  const dx = startX.current === null ? 0 : e.clientX - startX.current;
                  startX.current = null;
                  if (dx < -60) go(idx + 1);
                  if (dx > 60) go(idx - 1);
                }}
              >
                <GameCard key={q.id} q={q} n={idx + 1} of={qs.length} one={one} two={two} busy={busy} revealed={data!.revealed} onAnswer={(c) => void answer(c)} dir={dir} />
              </div>
            )}

            <div className="flex items-center gap-3">
              <button aria-label={t("Previous question")} disabled={idx === 0} onClick={() => go(idx - 1)} className="grid h-12 w-12 flex-none place-items-center rounded-full bg-surface shadow-sm ring-1 ring-line-soft disabled:opacity-30">
                <IconChevronLeft className="h-5 w-5 text-primary" />
              </button>
              {q && q.my_choice !== null && !allDone ? (
                <button className="btn btn-primary flex-1" onClick={nextOpen}>{t("Next question")}</button>
              ) : (
                <p className="flex-1 text-center text-sm text-ink-soft">{allDone ? t("You've answered them all!") : data!.revealed ? t("The answers are out") : t("Tap your answer")}</p>
              )}
              <button aria-label={t("Next question")} disabled={idx >= qs.length - 1} onClick={() => go(idx + 1)} className="grid h-12 w-12 flex-none place-items-center rounded-full bg-surface shadow-sm ring-1 ring-line-soft disabled:opacity-30">
                <IconChevronRight className="h-5 w-5 text-primary" />
              </button>
            </div>

            {data!.revealed ? (
              <section className="card-dark relative overflow-hidden p-5">
                <p className="font-royal text-[10px] tracking-[0.3em] text-gold-light">{t("THE ANSWERS ARE OUT")}</p>
                {scorable.length > 0 && (
                  <p className="mt-2 font-display text-[30px] font-semibold leading-tight text-primary-ink">{t("You scored {score} of {total}", { score, total: scorable.length })}</p>
                )}
                {data!.leaderboard && data!.leaderboard.length > 0 ? (
                  <div className="mt-4 rounded-[20px] bg-bg p-3">
                    <p className="kicker mb-2 px-1">{t("Leaderboard")}</p>
                    <Leaderboard rows={data!.leaderboard} you={t("You")} points={(n) => (n === 1 ? t("1 point") : t("{n} points", { n }))} />
                  </div>
                ) : (
                  <p className="mt-2 text-primary-ink/80">{t("No scores yet.")}</p>
                )}
              </section>
            ) : (
              <p className="card px-4 py-3 text-center text-[15px] text-ink-soft">{t("The family will reveal the right answers and the leaderboard soon.")}</p>
            )}
          </>
        )}
      </div>
    </main>
  );
}
