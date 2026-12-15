import type { Fn } from "./types";

/**
 * Same rule the database uses (private.function_for_time) so the camera can
 * say "Saving to Sangeet" even with no signal. The database has the final say
 * when the photo is registered.
 */
const H = 3600_000;

export function functionForTime(functions: Fn[], at: Date): Fn | null {
  const t = at.getTime();
  const c = functions
    .filter((f) => f.starts_at)
    .map((f) => {
      const s = new Date(f.starts_at!).getTime();
      const e = f.ends_at ? new Date(f.ends_at).getTime() : s + 4 * H;
      return { f, s, e };
    })
    .filter(({ s, e }) => t >= s - 6 * H && t <= e + 6 * H)
    .map(({ f, s, e }) => {
      const inside = t >= s && t <= e;
      const tier = inside ? 0 : t >= s - 0.5 * H && t <= e + 1 * H ? 1 : 2;
      const score = inside ? -s : Math.min(Math.abs(t - s), Math.abs(t - e));
      return { f, tier, score };
    })
    .sort((a, b) => a.tier - b.tier || a.score - b.score || a.f.id.localeCompare(b.f.id));
  return c[0]?.f ?? null;
}

/**
 * The function happening now, or the next one coming up. "Now" uses the same
 * rule as the camera and the database: of the functions that have started and
 * not ended, the one that started last is live (Haldi 10:00 and Sangeet 11:10,
 * both without an end time, at 12:10 -> Sangeet).
 */
export function nowOrNext(functions: Fn[], now = new Date()) {
  const t = now.getTime();
  const timed = functions.filter((f) => f.starts_at).sort((a, b) => +new Date(a.starts_at!) - +new Date(b.starts_at!) || a.id.localeCompare(b.id));
  const live = timed.filter((f) => {
    const s = +new Date(f.starts_at!);
    const e = f.ends_at ? +new Date(f.ends_at) : s + 4 * H;
    return t >= s && t <= e;
  });
  if (live.length) {
    // Latest start wins; equal starts fall back to the id, like the database.
    const latest = Math.max(...live.map((f) => +new Date(f.starts_at!)));
    return { fn: live.filter((f) => +new Date(f.starts_at!) === latest)[0], live: true };
  }
  const next = timed.find((f) => +new Date(f.starts_at!) > t);
  return next ? { fn: next, live: false } : null;
}

/**
 * Where a camera shot goes when no function is on: the one happening now (or
 * within a few hours), else the next one coming up, else the latest one that
 * has passed, else the first one listed. Null only when there are no functions.
 */
export function cameraFunction(functions: Fn[], now = new Date()): Fn | null {
  const near = functionForTime(functions, now);
  if (near) return near;
  const t = now.getTime();
  const timed = functions.filter((f) => f.starts_at).sort((a, b) => +new Date(a.starts_at!) - +new Date(b.starts_at!));
  return timed.find((f) => +new Date(f.starts_at!) > t) ?? timed[timed.length - 1] ?? functions[0] ?? null;
}
