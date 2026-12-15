/**
 * Guests may type a title into the name box ("Dr Kavita Raghunathan-Iyer")
 * instead of tapping a salutation chip. These helpers split a leading title
 * off, so a greeting is "Dr Kavita" - never a bare "Dr" - and initials come
 * from the real name.
 */
const TITLES: Record<string, string> = { mr: "Mr", ms: "Ms", mrs: "Mrs", miss: "Miss", dr: "Dr" };

/** { title: "Dr", rest: "Kavita Raghunathan-Iyer" } for "dr. Kavita Raghunathan-Iyer". */
export function splitTitle(full: string): { title: string; rest: string } {
  const words = full.trim().split(/\s+/).filter(Boolean);
  const head = words[0]?.replace(/\.$/, "").toLowerCase();
  if (head && TITLES[head] && words.length > 1) return { title: TITLES[head], rest: words.slice(1).join(" ") };
  return { title: "", rest: words.join(" ") };
}

/** First given name, skipping a typed title: "Dr Kavita Iyer" -> "Kavita". */
export function firstName(full: string): string {
  return splitTitle(full).rest.split(" ")[0] ?? "";
}

/** "Dr Kavita": the chosen salutation (or the typed title) plus the first name. */
export function greetingName(full: string, salutation = ""): string {
  const { title, rest } = splitTitle(full);
  const first = rest.split(" ")[0] ?? "";
  if (!first) return "";
  return [salutation || title, first].filter(Boolean).join(" ");
}

/** Capital letter for avatars, from the name itself rather than its title. */
export function initial(full: string): string {
  return (splitTitle(full).rest.charAt(0) || full.trim().charAt(0)).toUpperCase();
}

/**
 * Font size (px) that keeps a script-font name inside `width` px. Long names
 * ("Rudraveer Singh Rathore") get a smaller size instead of running edge to
 * edge or wrapping onto three lines. Never smaller than `floor` of `max`.
 */
export function fitScript(text: string, max: number, width: number, floor = 0.55): number {
  const est = text.trim().length * 0.36 * max;
  if (est <= width) return max;
  return Math.round(Math.max(max * floor, (max * width) / est));
}
