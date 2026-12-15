"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import { can } from "@/lib/client/types";
import { packById } from "@/lib/packs";
import { BackHeader, Field, Sheet, Spinner, Toggle, useConfirm, useToast } from "@/components/ui/kit";
import { IconChevronDown, IconChevronRight, IconEdit, IconEye, IconLock, IconPlus, IconRefresh, IconTrash, IconX } from "@/components/motifs/Icons";
import { Leaderboard, VoteBars } from "@/components/games/GameCard";
import { IconGames, adminGameError, choicesOf, type GameQuestion, type GamesData } from "@/components/games/shared";

type Draft = {
  id: string | null;
  kind: "couple" | "trivia";
  prompt: string;
  promptHi: string;
  options: string[];
  correct: number | null;
  /** what the question was when the editor opened (to send only changes) */
  orig: GameQuestion | null;
};

const IDEAS: Record<Draft["kind"], string[]> = {
  couple: ["Who is the bigger shopaholic?", "Who snores louder?", "Who plans the holidays?", "Who forgets birthdays?", "Who is the better singer?"],
  trivia: ["Where did they first meet?", "Who proposed?", "Where is the honeymoon?", "What was their first date?", "How long have they known each other?"],
};

const blank = (kind: Draft["kind"]): Draft => ({ id: null, kind, prompt: "", promptHi: "", options: kind === "trivia" ? ["", ""] : [], correct: null, orig: null });

/**
 * Couple quiz & games (Shahi): the standard questions come ready; admins keep,
 * edit, remove or reorder them, add their own, set the right answers, and
 * reveal the answers and the leaderboard when the moment is right.
 */
export default function AdminGames() {
  const b = useBundle();
  const w = b.wedding;
  const toast = useToast();
  const { confirm, node } = useConfirm();
  const feature = b.features.find((f) => f.feature_id === "games");
  const included = Boolean(feature?.included);
  const editable = can(b.me, "setup");
  const canSwitch = can(b.me, "sections");
  const [data, setData] = useState<GamesData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const one = w.couple_one ?? "";
  const two = w.couple_two ?? "";

  const load = useCallback(async () => {
    try {
      // The first time an admin opens games, the standard questions are added.
      const d = editable
        ? await api<GamesData>(`/api/w/${w.id}/games`, { body: { action: "ensure" } })
        : await api<GamesData>(`/api/w/${w.id}/games`);
      setData(d);
      setLoadError(null);
    } catch (e) {
      setLoadError(adminGameError(e));
    }
  }, [editable, w.id]);

  useEffect(() => {
    if (included) void load();
  }, [included, load]);

  async function run(label: string, fn: () => Promise<GamesData>, done?: string) {
    setBusy(label);
    try {
      setData(await fn());
      if (done) toast(done);
    } catch (e) {
      toast(adminGameError(e), "error");
    } finally {
      setBusy(null);
    }
  }
  const act = (body: Record<string, unknown>) => api<GamesData>(`/api/w/${w.id}/games`, { body });

  async function switchGames(on: boolean) {
    setBusy("switch");
    try {
      await api(`/api/w/${w.id}/features`, { body: { featureId: "games", enabled: on } });
      await b.refresh();
      toast(on ? "Games are on for guests" : "Games are hidden from guests");
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(null);
    }
  }

  async function reveal(on: boolean) {
    if (on && !(await confirm({ title: "Reveal the answers?", body: "Guests see the right answers, their scores and the leaderboard. Answering closes until you hide them again.", action: "Reveal now" }))) return;
    await run("reveal", () => act({ action: "reveal", revealed: on }), on ? "Answers revealed - the leaderboard is live" : "Answers hidden; guests can play again");
  }

  async function move(i: number, d: number) {
    const qs = data?.questions ?? [];
    const j = i + d;
    if (j < 0 || j >= qs.length) return;
    const order = qs.map((q) => q.id);
    [order[i], order[j]] = [order[j], order[i]];
    await run("move", () => act({ action: "reorder", ids: order }));
  }

  async function remove(q: GameQuestion) {
    const votes = q.total ?? 0;
    if (!(await confirm({ title: "Remove this question?", body: votes ? `${votes} guest answer${votes === 1 ? "" : "s"} go with it.` : q.standard_key ? "You can bring standard questions back any time." : undefined, action: "Remove", danger: true }))) return;
    await run("remove", () => api<GamesData>(`/api/w/${w.id}/games/questions/${q.id}`, { method: "DELETE" }), "Question removed");
  }

  async function removeStandard() {
    if (!(await confirm({ title: "Remove all standard questions?", body: "Only your own questions stay. You can bring the standard ones back any time.", action: "Remove them", danger: true }))) return;
    await run("standard", () => act({ action: "remove_standard" }), "Standard questions removed");
  }

  async function restore() {
    setBusy("standard");
    try {
      const r = await api<GamesData & { added: number }>(`/api/w/${w.id}/games`, { body: { action: "restore" } });
      setData(r);
      toast(r.added ? `${r.added} standard question${r.added === 1 ? "" : "s"} added back` : "Every standard question is already here");
    } catch (e) {
      toast(adminGameError(e), "error");
    } finally {
      setBusy(null);
    }
  }

  async function clearAnswers() {
    if (!(await confirm({ title: "Clear every answer?", body: "Every guest's answers and scores are wiped, so everyone can play fresh. Handy after the family has tried it out.", action: "Clear answers", danger: true }))) return;
    await run("clear", () => act({ action: "clear_answers" }), "All answers cleared");
  }

  function edit(q: GameQuestion) {
    setDraft({ id: q.id, kind: q.kind, prompt: q.prompt, promptHi: q.prompt_hi ?? "", options: [...q.options], correct: q.correct, orig: q });
  }

  async function save() {
    if (!draft) return;
    const prompt = draft.prompt.trim();
    const options = draft.options.map((o) => o.trim());
    if (!prompt) return toast("Please write the question.", "error");
    if (draft.kind === "trivia" && (options.length < 2 || options.some((o) => !o))) return toast("Fill in every option (at least two).", "error");
    const o = draft.orig;
    try {
      setBusy("save");
      if (!draft.id) {
        setData(await api<GamesData>(`/api/w/${w.id}/games/questions`, { body: { kind: draft.kind, prompt, promptHi: draft.promptHi.trim() || null, options: draft.kind === "trivia" ? options : undefined, correct: draft.correct } }));
        toast("Question added");
      } else {
        const patch: Record<string, unknown> = {};
        if (prompt !== o?.prompt) patch.prompt = prompt;
        if (draft.promptHi.trim() !== (o?.prompt_hi ?? "")) patch.promptHi = draft.promptHi.trim() || null;
        if (draft.kind === "trivia" && JSON.stringify(options) !== JSON.stringify(o?.options)) patch.options = options;
        if (draft.correct !== o?.correct) patch.correct = draft.correct;
        if (Object.keys(patch).length) {
          setData(await api<GamesData>(`/api/w/${w.id}/games/questions/${draft.id}`, { method: "PATCH", body: patch }));
          toast("Saved");
        }
      }
      setDraft(null);
    } catch (e) {
      toast(adminGameError(e), "error");
    } finally {
      setBusy(null);
    }
  }

  if (!included)
    return (
      <main className="page pb-10">
        <BackHeader kicker="Fun for guests" title="Couple quiz & games" back={`/w/${w.id}/admin/more`} />
        <div className="space-y-4 px-4">
          <div className="card-dark p-6 text-center">
            <IconLock className="mx-auto h-8 w-8 text-gold-light" />
            <p className="mt-3 font-display text-2xl font-semibold text-primary-ink">Part of {packById("shahi")?.name}</p>
            <p className="mt-1 text-primary-ink/80">&ldquo;Who is more kharcheela?&rdquo; Fun questions about the two of you - guests tap the bride&apos;s or groom&apos;s side, see how everyone voted, and race up a leaderboard. 15 questions ready, or write your own.</p>
            <Link href={`/w/${w.id}/admin/billing?pack=shahi`} className="btn btn-gold btn-block mt-5">See upgrade</Link>
          </div>
        </div>
      </main>
    );

  const qs = data?.questions ?? [];
  const answers = qs.reduce((n, q) => n + (q.total ?? 0), 0);
  const missingAnswer = qs.filter((q) => q.kind === "trivia" && q.correct === null).length;
  const standardCount = qs.filter((q) => q.standard_key).length;

  return (
    <main className="page pb-10">
      <BackHeader kicker="Fun for guests" title="Couple quiz & games" back={`/w/${w.id}/admin/more`} />
      <div className="space-y-4 px-4">
        <p className="text-[15px] text-ink-soft">Guests answer fun questions about {one} and {two}, see how everyone voted, and score points for knowing you best.</p>

        <div className="card divide-y divide-line-soft">
          <div className="flex items-center gap-3 px-4 py-4">
            <span className="grid h-11 w-11 flex-none place-items-center rounded-2xl bg-gold-pale/70 text-primary ring-1 ring-line-soft"><IconGames className="h-6 w-6" /></span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-xl font-semibold text-ink">Show to guests</p>
              <p className="text-sm text-ink-soft">{canSwitch ? (feature?.enabled ? "A Games tile is on every guest's home" : "Hidden - prepare questions first if you like") : "The main owner controls app sections"}</p>
            </div>
            <Toggle label="Show games to guests" checked={Boolean(feature?.enabled)} disabled={!canSwitch || busy === "switch"} onChange={(v) => void switchGames(v)} />
          </div>
          <div className="flex items-center gap-3 px-4 py-4">
            <span className="grid h-11 w-11 flex-none place-items-center rounded-2xl bg-gold-pale/70 text-primary ring-1 ring-line-soft"><IconEye className="h-6 w-6" /></span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-xl font-semibold text-ink">Reveal answers</p>
              <p className="text-sm text-ink-soft">{data?.revealed ? "Guests see right answers, scores and the leaderboard" : "Do it at the sangeet or reception for a big moment"}</p>
            </div>
            <Toggle label="Reveal answers and leaderboard" checked={Boolean(data?.revealed)} disabled={!editable || !data || busy === "reveal"} onChange={(v) => void reveal(v)} />
          </div>
        </div>

        {!editable && <p className="text-center text-sm text-ink-soft">The main owner can give you itinerary controls to change the questions.</p>}

        {loadError && !data ? (
          <div className="card p-5 text-center">
            <p className="text-ink-soft">{loadError}</p>
            <button className="btn btn-primary mt-3" onClick={() => void load()}>Try again</button>
          </div>
        ) : !data ? (
          <div className="py-10"><Spinner /></div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                [qs.length, qs.length === 1 ? "question" : "questions"],
                [answers, answers === 1 ? "answer" : "answers"],
                [qs.filter((q) => q.correct !== null).length, "with answers set"],
              ].map(([n, l]) => (
                <div key={String(l)} className="card px-2 py-3">
                  <p className="font-display text-2xl font-semibold text-primary tabular-nums">{n}</p>
                  <p className="text-xs text-ink-soft">{l}</p>
                </div>
              ))}
            </div>

            {missingAnswer > 0 && (
              <p className="rounded-2xl bg-gold-pale px-4 py-3 text-sm text-gold-deep ring-1 ring-line">{missingAnswer} trivia question{missingAnswer === 1 ? " has" : "s have"} no right answer yet - set it so guests can score.</p>
            )}

            {editable && (
              <div className="grid grid-cols-2 gap-2">
                <button className="btn btn-primary" disabled={!!busy || qs.length >= 50} onClick={() => setDraft(blank("couple"))}><IconPlus className="h-5 w-5" /> Who&apos;s more likely</button>
                <button className="btn btn-gold" disabled={!!busy || qs.length >= 50} onClick={() => setDraft(blank("trivia"))}><IconPlus className="h-5 w-5" /> Trivia</button>
              </div>
            )}

            {qs.length === 0 ? (
              <div className="card p-6 text-center text-ink-soft">No questions yet. Add your own, or bring back the standard ones below.</div>
            ) : (
              <ul className="space-y-2.5">
                {qs.map((q, i) => {
                  const labels = choicesOf(q, one, two);
                  const expanded = open === q.id;
                  return (
                    <li key={q.id} className="card overflow-hidden">
                      <button className="flex w-full items-start gap-3 px-4 pt-3.5 text-left" onClick={() => setOpen(expanded ? null : q.id)} aria-expanded={expanded}>
                        <span className="mt-0.5 grid h-7 w-7 flex-none place-items-center rounded-full bg-gold-pale font-royal text-xs text-gold-deep ring-1 ring-line">{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-display text-lg font-semibold leading-snug text-ink">{q.prompt}</span>
                          <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="rounded-full bg-surface-2 px-2 py-0.5 text-ink-soft ring-1 ring-line-soft">{q.kind === "couple" ? `${one} or ${two}` : `Trivia · ${q.options.length} options`}</span>
                            {q.standard_key && <span className="rounded-full bg-gold-pale px-2 py-0.5 text-gold-deep">Standard</span>}
                            {q.prompt_hi && <span className="rounded-full bg-surface-2 px-2 py-0.5 font-hindi text-ink-soft">हिंदी</span>}
                            <span className="text-ink-soft">{q.total ?? 0} vote{q.total === 1 ? "" : "s"}</span>
                            {q.correct !== null ? (
                              <span className="text-success">· Answer: {labels[q.correct]}</span>
                            ) : q.kind === "trivia" ? (
                              <span className="text-danger">· No right answer yet</span>
                            ) : null}
                          </span>
                        </span>
                        <IconChevronDown className={`mt-1 h-5 w-5 flex-none text-gold transition-transform ${expanded ? "rotate-180" : ""}`} />
                      </button>
                      {expanded && (
                        <div className="fade px-4 pt-3">
                          <VoteBars q={q} labels={labels} youLabel="You" rightLabel="Right" />
                        </div>
                      )}
                      {editable ? (
                        <div className="mt-2 flex items-center justify-end gap-1 px-2 pb-2">
                          <button aria-label="Move up" disabled={!!busy || i === 0} onClick={() => void move(i, -1)} className="grid h-10 w-10 place-items-center rounded-full text-primary disabled:opacity-30"><IconChevronDown className="h-5 w-5 rotate-180" /></button>
                          <button aria-label="Move down" disabled={!!busy || i === qs.length - 1} onClick={() => void move(i, 1)} className="grid h-10 w-10 place-items-center rounded-full text-primary disabled:opacity-30"><IconChevronDown className="h-5 w-5" /></button>
                          <button aria-label={`Edit question ${i + 1}`} disabled={!!busy} onClick={() => edit(q)} className="grid h-10 w-10 place-items-center rounded-full text-primary"><IconEdit className="h-5 w-5" /></button>
                          <button aria-label={`Remove question ${i + 1}`} disabled={!!busy} onClick={() => void remove(q)} className="grid h-10 w-10 place-items-center rounded-full text-danger"><IconTrash className="h-5 w-5" /></button>
                        </div>
                      ) : (
                        <div className="pb-3" />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {data.leaderboard && data.leaderboard.length > 0 && (
              <section className="card p-4">
                <p className="kicker">Leaderboard {data.revealed ? "" : "(only you see it until you reveal)"}</p>
                <div className="mt-3"><Leaderboard rows={data.leaderboard} you="You" points={(n) => `${n} point${n === 1 ? "" : "s"}`} /></div>
              </section>
            )}

            {editable && (
              <div className="card divide-y divide-line-soft overflow-hidden">
                <button disabled={!!busy} onClick={() => void restore()} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
                  <IconRefresh className="h-5 w-5 text-primary" />
                  <span className="flex-1"><span className="block font-medium text-ink">Bring back standard questions</span><span className="text-sm text-ink-soft">Adds any of the 15 you removed</span></span>
                </button>
                {standardCount > 0 && (
                  <button disabled={!!busy} onClick={() => void removeStandard()} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
                    <IconX className="h-5 w-5 text-primary" />
                    <span className="flex-1"><span className="block font-medium text-ink">Remove all standard questions</span><span className="text-sm text-ink-soft">Keep only the ones you wrote ({standardCount} standard now)</span></span>
                  </button>
                )}
                {answers > 0 && (
                  <button disabled={!!busy} onClick={() => void clearAnswers()} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
                    <IconTrash className="h-5 w-5 text-danger" />
                    <span className="flex-1"><span className="block font-medium text-danger">Clear every answer</span><span className="text-sm text-ink-soft">Start fresh after trying it out</span></span>
                  </button>
                )}
              </div>
            )}

            {feature?.live && (
              <Link href={`/w/${w.id}/games`} className="card flex items-center gap-3 px-4 py-3.5">
                <IconEye className="h-5 w-5 text-primary" />
                <span className="flex-1 font-medium text-ink">Play it as a guest</span>
                <IconChevronRight className="h-5 w-5 text-gold" />
              </Link>
            )}
          </>
        )}
      </div>

      <Sheet open={Boolean(draft)} onClose={() => setDraft(null)} title={draft?.id ? "Edit question" : draft?.kind === "trivia" ? "New trivia question" : "New “who's more likely”"}>
        {draft && (
          <div>
            {!draft.id && (
              <div className="mb-4">
                <p className="field-label">Ideas</p>
                <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
                  {IDEAS[draft.kind].map((idea) => (
                    <button key={idea} type="button" className="chip" aria-pressed={draft.prompt === idea} onClick={() => setDraft({ ...draft, prompt: idea })}>{idea}</button>
                  ))}
                </div>
              </div>
            )}
            <Field label="Question" hint={draft.kind === "couple" ? `Guests choose ${one} or ${two}.` : undefined}>
              {(id) => <textarea id={id} className="input min-h-[84px]" maxLength={200} value={draft.prompt} onChange={(e) => setDraft({ ...draft, prompt: e.target.value })} placeholder={draft.kind === "couple" ? "Who is more kharcheela?" : "Where did they first meet?"} />}
            </Field>
            <Field
              label="In Hindi (optional)"
              hint={draft.orig && draft.prompt.trim() !== draft.orig.prompt && draft.promptHi.trim() === (draft.orig.prompt_hi ?? "") && draft.orig.prompt_hi ? "You changed the English - update the Hindi too, or Hindi readers will see your new English wording." : "Guests reading in Hindi see this."}
            >
              {(id) => <input id={id} className="input font-hindi" maxLength={200} value={draft.promptHi} onChange={(e) => setDraft({ ...draft, promptHi: e.target.value })} placeholder={draft.kind === "couple" ? "कौन ज़्यादा खर्चीला है?" : "वे पहली बार कहाँ मिले?"} />}
            </Field>

            {draft.kind === "trivia" && (
              <div className="mb-4">
                <p className="field-label">Options - tap the circle of the right one</p>
                {draft.orig && (draft.orig.total ?? 0) > 0 && <p className="mb-2 text-sm text-ink-soft">Guests have answered, so options are fixed. You can still change the right answer.</p>}
                <div className="space-y-2">
                  {draft.options.map((opt, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Option ${i + 1} is the right answer`}
                        aria-pressed={draft.correct === i}
                        onClick={() => setDraft({ ...draft, correct: draft.correct === i ? null : i })}
                        className={`grid h-9 w-9 flex-none place-items-center rounded-full ring-1 ${draft.correct === i ? "bg-success text-white ring-success" : "bg-surface text-ink-faint ring-line"}`}
                      >
                        {draft.correct === i ? "✓" : String.fromCharCode(65 + i)}
                      </button>
                      <input
                        aria-label={`Option ${i + 1}`}
                        className="input flex-1"
                        maxLength={80}
                        value={opt}
                        disabled={Boolean(draft.orig && (draft.orig.total ?? 0) > 0)}
                        onChange={(e) => setDraft({ ...draft, options: draft.options.map((x, j) => (j === i ? e.target.value : x)) })}
                      />
                      {draft.options.length > 2 && !(draft.orig && (draft.orig.total ?? 0) > 0) && (
                        <button
                          type="button"
                          aria-label={`Remove option ${i + 1}`}
                          onClick={() => setDraft({ ...draft, options: draft.options.filter((_, j) => j !== i), correct: draft.correct === i ? null : draft.correct !== null && draft.correct > i ? draft.correct - 1 : draft.correct })}
                          className="grid h-9 w-9 flex-none place-items-center rounded-full text-ink-soft"
                        >
                          <IconX className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {draft.options.length < 4 && !(draft.orig && (draft.orig.total ?? 0) > 0) && (
                  <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => setDraft({ ...draft, options: [...draft.options, ""] })}><IconPlus className="h-4 w-4" /> Add an option</button>
                )}
              </div>
            )}

            {draft.kind === "couple" && (
              <div className="mb-4">
                <p className="field-label">The couple&apos;s own answer (optional)</p>
                <div className="flex flex-wrap gap-2">
                  {[one, two].map((name, i) => (
                    <button key={i} type="button" className="chip" aria-pressed={draft.correct === i} onClick={() => setDraft({ ...draft, correct: i })}>{name}</button>
                  ))}
                  <button type="button" className="chip" aria-pressed={draft.correct === null} onClick={() => setDraft({ ...draft, correct: null })}>Just for fun</button>
                </div>
                <p className="mt-1.5 text-sm text-ink-soft">Set it and guests who guess the same score a point.</p>
              </div>
            )}

            <button className="btn btn-primary btn-block" disabled={busy === "save"} onClick={() => void save()}>{busy === "save" ? "Saving…" : draft.id ? "Save question" : "Add question"}</button>
          </div>
        )}
      </Sheet>
      {node}
    </main>
  );
}
