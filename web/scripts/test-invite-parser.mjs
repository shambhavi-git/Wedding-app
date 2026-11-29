// Unit tests for the on-device invite parser. Node 24 runs the TypeScript
// source directly (type stripping). Usage: node scripts/test-invite-parser.mjs
import { parseInvite, findTimes, findDate } from "../src/lib/invite-parser.ts";

let fails = 0;
const eq = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}${ok ? "" : `\n      got:  ${JSON.stringify(got)}\n      want: ${JSON.stringify(want)}`}`);
};
const today = new Date("2026-11-29T10:00:00+05:30");

// --- helpers
eq("time 7:30 PM", findTimes("Evening 7:30 PM onwards"), { start: "19:30", end: null });
eq("time range 11 am - 2 pm", findTimes("11 am - 2 pm"), { start: "11:00", end: "14:00" });
eq("bare range 7 - 10 pm", findTimes("7 - 10 pm"), { start: "19:00", end: "22:00" });
eq("time p.m.", findTimes("at 8.00 p.m."), { start: "20:00", end: null });
eq("hindi evening time", findTimes("सायं 7 बजे से"), { start: "19:00", end: null });
eq("hindi morning time", findTimes("प्रातः 10 बजे"), { start: "10:00", end: null });
eq("24h hrs", findTimes("1930 hrs"), { start: null, end: null });
eq("date 12th February 2027", findDate("Saturday, 12th February 2027"), { d: 12, m: 2, y: 2027 });
eq("date Feb 13", findDate("Sunday, Feb 13"), { d: 13, m: 2, y: null });
eq("date 14.02.2027", findDate("14.02.2027"), { d: 14, m: 2, y: 2027 });
eq("date hindi", findDate("१२ फरवरी २०२७"), { d: 12, m: 2, y: 2027 });

// --- a typical English card
const card = `
With the blessings of the Almighty
Sharma & Rathore Families
request the pleasure of your company at the wedding of
Asha weds Vikram
Haldi
Friday, 12th February 2027
10:00 AM onwards
Venue: The Oberoi Udaivilas, Haridasji Ki Magri, Udaipur
Mehendi
Friday, 12th February 2027
4 pm - 8 pm
Poolside Lawns, The Oberoi Udaivilas
Dress code: Shades of green
Sangeet
Saturday, 13th February 2027
7:30 PM
City Palace, Udaipur
Theme: Indo-western glam
Wedding Ceremony
Sunday, 14th February 2027
Baraat at 6 pm, Pheras at 9 pm
Jagmandir Island Palace, Lake Pichola
Reception
Monday, 15th February 2027
8 pm onwards
Fateh Prakash Palace
`;
const a = parseInvite(card, { today });
eq("couple", [a.coupleOne, a.coupleTwo], ["Asha", "Vikram"]);
eq("family line", a.familyLine, "Sharma & Rathore families");
eq("city", a.city, "Udaipur");
eq("function names", a.functions.map((f) => f.name), ["Haldi", "Mehendi", "Sangeet", "Baraat", "Pheras", "Reception"]);
const haldi = a.functions.find((f) => f.name === "Haldi");
eq("haldi details", [haldi.date, haldi.startTime, haldi.venueName, haldi.venueAddress, haldi.confidence], ["2027-02-12", "10:00", "The Oberoi Udaivilas", "Haridasji Ki Magri, Udaipur", "high"]);
const meh = a.functions.find((f) => f.name === "Mehendi");
eq("mehendi range + dress code", [meh.startTime, meh.endTime, meh.dressCode, meh.venueName], ["16:00", "20:00", "Shades of green", "Poolside Lawns"]);
const sang = a.functions.find((f) => f.name === "Sangeet");
eq("sangeet", [sang.date, sang.startTime, sang.venueName, sang.dressCode], ["2027-02-13", "19:30", "City Palace", "Indo-western glam"]);
const rec = a.functions.find((f) => f.name === "Reception");
eq("reception", [rec.date, rec.startTime, rec.venueName], ["2027-02-15", "20:00", "Fateh Prakash Palace"]);
eq("'the wedding of' heading is not a function", a.functions.filter((f) => f.name === "Wedding").every((f) => f.date === "2027-02-14"), true);
eq("no warnings on a complete card", a.warnings, []);

// --- date header followed by functions; year missing
const schedule = `
Rohan & Kanika
13 Feb
Mehndi - 11 am to 3 pm - Kapoor Farms, Chhatarpur, New Delhi
Sangeet - 8 pm - The Leela Ambience, Gurugram
14 Feb
Haldi 9 am at home
Pheras 7 pm, The Leela Ambience
`;
const b = parseInvite(schedule, { today, yearHint: 2027 });
eq("couple from 'X & Y'", [b.coupleOne, b.coupleTwo], ["Rohan", "Kanika"]);
eq("date header carries down", b.functions.map((f) => [f.name, f.date, f.startTime]), [
  ["Mehendi", "2027-02-13", "11:00"],
  ["Sangeet", "2027-02-13", "20:00"],
  ["Haldi", "2027-02-14", "09:00"],
  ["Pheras", "2027-02-14", "19:00"],
]);
eq("year warning", b.warnings.some((w) => w.includes("year")), true);

// --- Hindi card
const hindi = `
शुभ विवाह
आयुष्मान रोहित संग आयुष्मती प्रिया
हल्दी
१२ फरवरी २०२७, प्रातः १० बजे
स्थान: शर्मा निवास, जयपुर
संगीत
१२ फरवरी २०२७ सायं ७ बजे
होटल राजमहल पैलेस, जयपुर
विवाह
१३ फरवरी २०२७ रात्रि ९ बजे
`;
const c = parseInvite(hindi, { today });
eq("hindi functions", c.functions.map((f) => [f.name, f.date, f.startTime]), [
  ["Haldi", "2027-02-12", "10:00"],
  ["Sangeet", "2027-02-12", "19:00"],
  ["Wedding", "2027-02-13", "21:00"],
]);
eq("hindi venue", c.functions[0].venueName, "शर्मा निवास");
eq("hindi city", c.city, "Jaipur");

// --- video frames repeat text
const frames = card + "\n" + card;
const d = parseInvite(frames, { today });
eq("repeated frames are merged", d.functions.length, a.functions.length);

// --- Hindu calendar date only
const tithi = `
Mehendi
Magh Shukla Panchami, Samvat 2083
Evening
`;
const e = parseInvite(tithi, { today });
eq("tithi: date left empty", e.functions[0]?.date, null);
eq("tithi warning", e.warnings.some((w) => w.includes("Hindu calendar")), true);

// --- garbage
const f = parseInvite("Lorem ipsum dolor sit amet", { today });
eq("nothing found -> helpful warning", [f.functions.length, f.warnings.length > 0], [0, true]);

// --- hashtags
eq("hashtag found", parseInvite("Join us! #love  # AshaKiVikram  Sangeet 6 pm", { today }).hashtag, "#AshaKiVikram");
eq("no hashtag", f.hashtag, null);

console.log(fails ? `\n${fails} parser test(s) failed` : "\nAll parser tests passed");
process.exit(fails ? 1 : 0);
