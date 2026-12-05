"use client";

import { ApiError, friendly } from "@/lib/client/api";
import { tr } from "@/lib/client/i18n";

export type GameQuestion = {
  id: string;
  kind: "couple" | "trivia";
  prompt: string;
  prompt_hi: string | null;
  options: string[];
  sort: number;
  standard_key: string | null;
  my_choice: number | null;
  /** Votes per option; null until you've answered (or the answers are revealed). */
  counts: number[] | null;
  total: number | null;
  /** The right answer (the couple's own answer); null until revealed, or none set. */
  correct: number | null;
};

export type LeaderRow = { rank: number; name: string; score: number; answered: number; is_me: boolean };

export type GamesData = {
  revealed: boolean;
  started: boolean;
  canManage: boolean;
  questions: GameQuestion[];
  leaderboard: LeaderRow[] | null;
};

/** The labels of a question's choices: the couple's names, or the trivia options. */
export const choicesOf = (q: GameQuestion, one: string, two: string) => (q.kind === "couple" ? [one || "1", two || "2"] : q.options);

export const percent = (q: GameQuestion, i: number) => {
  const total = q.total ?? 0;
  return total ? Math.round(((q.counts?.[i] ?? 0) / total) * 100) : 0;
};

/** Error text for the guest app (Hindi when chosen). */
export function gameError(e: unknown) {
  const code = e instanceof ApiError ? e.code : "";
  if (code === "already_answered") return tr("You've already answered this one.");
  if (code === "answers_revealed") return tr("The answers are out - no more answering.");
  if (code === "feature_locked") return tr("Games aren't on for this wedding right now.");
  if (code === "offline") return tr("No signal right now. Please try again.");
  return tr("Something went wrong. Please try again.");
}

/** Error text for the admin cockpit (English). */
export function adminGameError(e: unknown) {
  const code = e instanceof ApiError ? e.code : "";
  const map: Record<string, string> = {
    feature_locked: "Couple quiz & games is part of the Shahi pack.",
    not_allowed: "You need the itinerary control for this. The main owner can give it to you.",
    question_answered: "Guests have already answered this one, so its options can't change. Add a new question instead.",
    game_limit_reached: "A wedding can have up to 50 questions. Remove some to add more.",
    invalid_choice: "Please pick the right answer from the options.",
    invalid_option: "Options can't be empty.",
    question_not_found: "That question was already removed.",
  };
  return map[code] ?? friendly(e);
}

/** A small drawn mark for games: two hearts on a playing card. */
export function IconGames({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <rect x="4.5" y="3.5" width="15" height="17" rx="2.5" />
      <path d="M9.6 9.6c-.8-.9-2.3-.3-2.3.9 0 1.3 2.3 2.6 2.3 2.6s2.3-1.3 2.3-2.6c0-1.2-1.5-1.8-2.3-.9Z" />
      <path d="M14.4 12.4c-.7-.8-2-.3-2 .8 0 1.1 2 2.3 2 2.3s2-1.2 2-2.3c0-1.1-1.3-1.6-2-.8Z" />
      <path d="M7.5 6.5h.01M16.5 17.5h.01" />
    </svg>
  );
}
