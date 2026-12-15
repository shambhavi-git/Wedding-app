"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/client/i18n";
import { IconCheck } from "@/components/motifs/Icons";
import { choicesOf, percent, type GameQuestion, type LeaderRow } from "./shared";

/** Animated vote bars: they grow from nothing when the card shows them. */
export function VoteBars({ q, labels, youLabel, rightLabel }: { q: GameQuestion; labels: string[]; youLabel: string; rightLabel: string }) {
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setGrown(true)));
    return () => cancelAnimationFrame(r);
  }, []);
  return (
    <ul className="space-y-2.5">
      {labels.map((label, i) => {
        const p = percent(q, i);
        const mine = q.my_choice === i;
        const right = q.correct === i;
        return (
          <li key={i} className={`game-bar relative overflow-hidden rounded-2xl px-4 py-3 ring-1 ${right ? "ring-success/60" : mine ? "ring-gold" : "ring-line-soft"}`}>
            <span
              className={`game-bar-fill absolute inset-y-0 left-0 ${right ? "bg-success/20" : mine ? "bg-gold/30" : "bg-gold-pale/70"}`}
              style={{ width: grown ? `${Math.max(p, 2)}%` : "0%", transitionDelay: `${i * 90}ms` }}
            />
            <span className="relative flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate font-display text-lg font-semibold text-ink">{label}</span>
              {right && <span className="flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success"><IconCheck className="h-3.5 w-3.5" />{rightLabel}</span>}
              {mine && <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-gold-light">{youLabel}</span>}
              <span className="w-12 text-right font-display text-lg font-semibold text-primary tabular-nums">{p}%</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** One question: tap a side (or an option), then see how everyone voted. */
export function GameCard({
  q,
  n,
  of,
  one,
  two,
  busy,
  revealed,
  onAnswer,
  dir,
}: {
  q: GameQuestion;
  n: number;
  of: number;
  one: string;
  two: string;
  busy: boolean;
  revealed: boolean;
  onAnswer: (choice: number) => void;
  dir: 1 | -1;
}) {
  const { t, lang } = useT();
  const prompt = lang === "hi" && q.prompt_hi ? q.prompt_hi : q.prompt;
  const labels = choicesOf(q, one, two);
  const answered = q.my_choice !== null;
  const showVotes = q.counts !== null && (answered || revealed);
  const total = q.total ?? 0;

  return (
    <article className="game-card card-royal relative overflow-hidden px-5 pb-6 pt-5" style={{ "--dir": dir } as React.CSSProperties} aria-live="polite">
      <div className="flex items-center justify-between">
        <p className="kicker">{q.kind === "couple" ? t("Who's more likely?") : t("Couple trivia")}</p>
        <p className="font-royal text-xs tracking-[0.2em] text-gold-deep tabular-nums">{n} / {of}</p>
      </div>
      <h2 className="mt-3 font-display text-[28px] font-semibold leading-tight text-primary">{prompt}</h2>

      {!answered && !revealed ? (
        q.kind === "couple" ? (
          <div className="mt-6 grid grid-cols-2 gap-3">
            {labels.map((name, i) => (
              <button
                key={i}
                disabled={busy}
                onClick={() => onAnswer(i)}
                className="game-side group flex flex-col items-center gap-3 rounded-[22px] bg-surface px-3 pb-4 pt-5 ring-1 ring-line-soft active:scale-[0.96] disabled:opacity-60"
              >
                <span className={`game-face grid h-20 w-20 place-items-center rounded-full font-display text-4xl font-semibold ${i === 0 ? "game-face-one" : "game-face-two"}`}>
                  {name.trim().charAt(0).toUpperCase()}
                </span>
                <span className="w-full truncate text-center font-display text-xl font-semibold text-ink">{name}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-5 space-y-2.5">
            {labels.map((opt, i) => (
              <button
                key={i}
                disabled={busy}
                onClick={() => onAnswer(i)}
                className="flex w-full items-center gap-3 rounded-2xl bg-surface px-4 py-3.5 text-left ring-1 ring-line-soft active:scale-[0.98] disabled:opacity-60"
              >
                <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-gold-pale font-royal text-sm text-gold-deep ring-1 ring-line">{String.fromCharCode(65 + i)}</span>
                <span className="font-display text-lg font-semibold text-ink">{opt}</span>
              </button>
            ))}
          </div>
        )
      ) : (
        <div className="mt-5">
          {showVotes ? (
            <VoteBars q={q} labels={labels} youLabel={t("You")} rightLabel={t("Right answer")} />
          ) : (
            <p className="text-ink-soft">{t("Votes will show here soon.")}</p>
          )}
          <p className="mt-3 text-center text-sm text-ink-soft">
            {total === 1 ? t("1 vote so far") : t("{n} votes so far", { n: total })}
          </p>
          {answered && q.correct !== null && (
            <p className={`scale-in mt-3 rounded-2xl px-4 py-2.5 text-center font-display text-lg font-semibold ${q.my_choice === q.correct ? "bg-success/15 text-success" : "bg-gold-pale text-primary"}`}>
              {q.my_choice === q.correct ? t("You got it right!") : t("Not quite - it was {answer}", { answer: labels[q.correct] ?? "" })}
            </p>
          )}
        </div>
      )}
    </article>
  );
}

/** Top scorers, with your own row marked. */
export function Leaderboard({ rows, you, points }: { rows: LeaderRow[]; you: string; points: (n: number) => string }) {
  const medal = ["bg-gold text-primary-ink", "bg-[#c9c3bb] text-ink", "bg-[#c98b5a] text-white"];
  return (
    <ol className="space-y-2">
      {rows.map((r, i) => (
        <li key={`${r.name}-${i}`} className={`rise flex items-center gap-3 rounded-2xl px-3 py-2.5 ${r.is_me ? "bg-gold-pale ring-1 ring-gold" : "bg-surface ring-1 ring-line-soft"}`} style={{ "--i": i } as React.CSSProperties}>
          <span className={`grid h-9 w-9 flex-none place-items-center rounded-full font-display text-lg font-semibold ${medal[r.rank - 1] ?? "bg-surface-2 text-ink-soft"}`}>{r.rank}</span>
          <span className="min-w-0 flex-1 truncate font-display text-lg font-semibold text-ink">
            {r.name} {r.is_me && <span className="text-sm font-normal text-gold-deep">· {you}</span>}
          </span>
          <span className="whitespace-nowrap text-sm text-ink-soft">{points(r.score)}</span>
        </li>
      ))}
    </ol>
  );
}
