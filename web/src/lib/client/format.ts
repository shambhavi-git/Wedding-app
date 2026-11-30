import { getLang } from "./i18n";

/**
 * Dates and times are shown in India time: the wedding happens in India, so a
 * guest flying in from abroad still sees "7:00 pm" as printed on the invite.
 */
export const TZ = "Asia/Kolkata";

/** Shown to people: in the guest's language (Hindi dates read "शुक्रवार, 12 फ़रवरी"). */
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(getLang() === "hi" ? "hi-IN" : "en-IN", { timeZone: TZ, ...o });
/** For keys and form values: always the same digits and order. */
const fmtFixed = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: TZ, ...o });

export const dayLabel = (iso: string) => fmt({ weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));
export const shortDay = (iso: string) => fmt({ weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));
export const timeLabel = (iso: string) =>
  fmt({ hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso)).replace(" ", " ").toLowerCase();
/** A calendar date ("2027-02-12", or a timestamp) at midday India time. */
const noon = (d: string) => new Date(d.slice(0, 10) + "T12:00:00+05:30");
export const dateOnly = (d: string) => fmt({ day: "numeric", month: "long", year: "numeric" }).format(noon(d));
export const monthYear = (d: string) => fmt({ month: "long", year: "numeric" }).format(noon(d));

/** Key for grouping by calendar day in India time (YYYY-MM-DD). */
export const dayKey = (iso: string) => {
  const p = fmtFixed({ year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(iso));
  const g = (t: string) => p.find((x) => x.type === t)?.value;
  return `${g("year")}-${g("month")}-${g("day")}`;
};

/** "2027-02-12" + "19:30" in India time -> ISO string with offset. */
export const istIso = (date: string, time: string) => `${date}T${time}:00+05:30`;

/** ISO -> { date: "2027-02-12", time: "19:30" } in India time, for form fields. */
export function istParts(iso: string | null): { date: string; time: string } {
  if (!iso) return { date: "", time: "" };
  const p = fmtFixed({ year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(iso));
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return { date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour").replace("24", "00")}:${g("minute")}` };
}

export function weddingDates(starts?: string | null, ends?: string | null) {
  if (!starts) return null;
  if (!ends || ends.slice(0, 10) === starts.slice(0, 10)) return dateOnly(starts);
  if (Number.isNaN(noon(starts).getTime())) return null;
  if (ends && Number.isNaN(noon(ends).getTime())) return dateOnly(starts);
  const a = noon(starts);
  const b = noon(ends);
  const sameMonth = a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
  if (sameMonth) return `${fmt({ day: "numeric" }).format(a)}–${fmt({ day: "numeric", month: "long", year: "numeric" }).format(b)}`;
  return `${fmt({ day: "numeric", month: "short" }).format(a)} – ${fmt({ day: "numeric", month: "short", year: "numeric" }).format(b)}`;
}

export function countdown(target: Date, now = new Date()) {
  const ms = target.getTime() - now.getTime();
  if (ms <= 0) return null;
  const days = Math.floor(ms / 86400000);
  const hours = Math.floor((ms % 86400000) / 3600000);
  const minutes = Math.floor((ms % 3600000) / 60000);
  return { days, hours, minutes };
}

export const relative = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  const hi = getLang() === "hi";
  if (s < 60) return hi ? "अभी" : "just now";
  if (s < 3600) return hi ? `${Math.floor(s / 60)} मिनट पहले` : `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return hi ? `${Math.floor(s / 3600)} घंटे पहले` : `${Math.floor(s / 3600)} h ago`;
  return shortDay(iso);
};

export const plural = (n: number, one: string, many = one + "s") => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
