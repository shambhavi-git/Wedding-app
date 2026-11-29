/**
 * Reads the text of an Indian wedding invite (from on-device text recognition
 * or a PDF) into a draft itinerary. Runs entirely on the phone - no server, no
 * AI service. The host reviews every field before anything is saved, so the
 * parser prefers leaving a field empty to guessing.
 *
 * Kept free of imports so it can be unit-tested directly with Node.
 */

export type ParsedFunction = {
  name: string;
  date: string | null; // YYYY-MM-DD
  startTime: string | null; // HH:MM (24h, India time)
  endTime: string | null;
  venueName: string | null;
  venueAddress: string | null;
  dressCode: string | null;
  notes: string | null;
  confidence: "high" | "medium" | "low";
  sourceText: string;
};

export type ParsedInvite = {
  coupleOne: string | null;
  coupleTwo: string | null;
  familyLine: string | null;
  city: string | null;
  /** The couple's hashtag, e.g. "#AshaKiVikram". */
  hashtag: string | null;
  functions: ParsedFunction[];
  warnings: string[];
};

// ---------------------------------------------------------------- vocabulary

const FUNCTIONS: [RegExp, string][] = [
  [/\b(ganesh(a)?\s*(puja|pooja|sthapana|vandana)|vinayak(a)?\s*puja)\b|गणेश\s*(पूजा|पूजन|स्थापना)/i, "Ganesh Puja"],
  [/\b(mata\s*ki\s*chowki|jagran)\b|माता\s*की\s*चौकी|जागरण/i, "Mata ki Chowki"],
  [/\b(griha|grah|graha)\s*shanti\b|\bhavan\b|गृह\s*शांति|हवन/i, "Griha Shanti"],
  [/\broka\b|रोका/i, "Roka"],
  [/\b(ring\s*ceremony|engagement|sagai|mangni)\b|सगाई|मंगनी/i, "Engagement"],
  [/\btilak\b|तिलक/i, "Tilak"],
  [/\b(haldi|pithi|ubtan|mayian|maiyan)\b|हल्दी|पीठी|उबटन/i, "Haldi"],
  [/\b(mehe?n?dh?i|mehandi|mehndi)\b|मेहंदी|मेहँदी|मेंहदी/i, "Mehendi"],
  [/\b(sangeeth?|musical\s*night|sangeet\s*sandhya)\b|संगीत/i, "Sangeet"],
  [/\bcocktails?\b/i, "Cocktail"],
  [/\b(chooda|chura)\s*(ceremony|rasm)?\b|चूड़ा/i, "Chooda"],
  [/\b(mayra|bhaat|bhat)\b|मायरा|भात/i, "Mayra"],
  [/\b(baa?raat|barat|baraat\s*swagat|ghudchadhi|ghodi)\b|बारात|घुड़चढ़ी/i, "Baraat"],
  [/\bmilni\b|मिलनी/i, "Milni"],
  [/\b(var\s*mala|varmala|jai\s*mala|jaimala|jaymala)\b|वरमाला|जयमाला/i, "Varmala"],
  [/\bnikah\b|निकाह/i, "Nikah"],
  [/\banand\s*karaj\b/i, "Anand Karaj"],
  [/\b(pheras?|phere|saat\s*phere|lagna|pani\s*grahan|kanyadaan)\b|फेरे|पाणिग्रहण|कन्यादान|लग्न/i, "Pheras"],
  [/\b(wedding\s*ceremony|shubh\s*vivah|vivah|shaadi|wedding)\b|विवाह|शादी|शुभ\s*विवाह/i, "Wedding"],
  [/\b(reception|receptiion)\b|प्रीतिभोज|स्वागत\s*समारोह|आशीर्वाद\s*समारोह/i, "Reception"],
  [/\b(bidaai|vidaai|vidai|bidai)\b|विदाई/i, "Vidaai"],
  [/\bwelcome\s*(lunch|dinner|brunch|drinks)\b/i, "Welcome $1"],
  [/\b(pool\s*party|after\s*party|brunch)\b/i, "$1"],
];

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11,
  dec: 12, december: 12,
  "जनवरी": 1, "फरवरी": 2, "फ़रवरी": 2, "मार्च": 3, "अप्रैल": 4, "मई": 5, "जून": 6, "जुलाई": 7, "अगस्त": 8,
  "सितंबर": 9, "सितम्बर": 9, "अक्टूबर": 10, "अक्तूबर": 10, "नवंबर": 11, "नवम्बर": 11, "दिसंबर": 12, "दिसम्बर": 12,
};
const MONTH_RX = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");

const VENUE_WORDS =
  /\b(hotel|palace|resort|bagh|garden|gardens|lawns?|farms?|farmhouse|club|banquet|hall|mahal|haveli|residence|villa|fort|courtyard|gurudwara|gurdwara|temple|mandir|marriage\s*garden|vatika|bhawan|bhavan|ballroom|terrace|poolside|retreat|kothi|niwas|estate|taj|oberoi|leela|itc|marriott|hyatt|radisson|ramada|novotel|jw|westin|sheraton|vivanta|trident|fairmont|ritz)\b|होटल|पैलेस|बाग|उद्यान|भवन|निवास|वाटिका|मंदिर|गुरुद्वारा/i;
const ADDRESS_WORDS = /\b(road|rd\.?|marg|nagar|sector|colony|lane|street|st\.?|highway|nh-?\d+|near|opp\.?|behind|enclave|vihar|chowk|gali|district|pin|\d{6})\b|,/i;
const HINDU_DATE = /\b(tithi|samvat|shukla|krishna\s*paksh|paksha|ekadashi|panchami|purnima|amavasya)\b|तिथि|संवत|शुक्ल|कृष्ण\s*पक्ष|पंचमी|एकादशी|पूर्णिमा/i;
const CITIES = [
  "Udaipur", "Jaipur", "Jodhpur", "Jaisalmer", "Delhi", "New Delhi", "Gurgaon", "Gurugram", "Noida", "Mumbai", "Pune", "Goa",
  "Bengaluru", "Bangalore", "Hyderabad", "Chennai", "Kolkata", "Lucknow", "Agra", "Chandigarh", "Amritsar", "Ludhiana", "Ahmedabad",
  "Surat", "Vadodara", "Indore", "Bhopal", "Kochi", "Mussoorie", "Rishikesh", "Shimla", "Varanasi", "Patna", "Nagpur", "Kanpur",
  "Dehradun", "Pushkar", "Neemrana", "Kerala", "Coorg", "Mysuru", "Mysore",
];

// ---------------------------------------------------------------- helpers

const DEV_DIGITS = "०१२३४५६७८९";
export function normalise(text: string) {
  return text
    .replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)))
    .replace(/[‘’`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/ /g, " ")
    .replace(/[|¦]/g, " ")
    .replace(/[ \t]+/g, " ")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .join("\n");
}

const pad = (n: number) => String(n).padStart(2, "0");
const validDate = (y: number, m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate();

type FoundDate = { y: number | null; m: number; d: number };

const devDigits = (s: string) => s.replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)));

export function findDate(line: string): FoundDate | null {
  const l = devDigits(line).toLowerCase();
  let m = new RegExp(`\\b(\\d{1,2})\\s*(?:st|nd|rd|th)?\\s*(?:of\\s*)?(${MONTH_RX})\\.?,?\\s*(\\d{4})?`, "i").exec(l);
  if (m) return { d: +m[1], m: MONTHS[m[2]], y: m[3] ? +m[3] : null };
  m = new RegExp(`\\b(${MONTH_RX})\\.?\\s*(\\d{1,2})\\s*(?:st|nd|rd|th)?,?\\s*(\\d{4})?`, "i").exec(l);
  if (m) return { d: +m[2], m: MONTHS[m[1]], y: m[3] ? +m[3] : null };
  m = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})\b/.exec(l);
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return { d: +m[1], m: +m[2], y }; // India writes DD/MM/YYYY
  }
  return null;
}

type FoundTime = { start: string | null; end: string | null };

function to24(h: number, min: number, mer: string | null, hindi: string | null): string | null {
  if (min > 59) return null;
  let hh = h;
  // Morning first: "प्रातः" (morning) contains the letters of "रात" (night).
  const am = mer ? /a/i.test(mer) : hindi ? /प्रात|सुबह/.test(hindi) : null;
  const pm = am ? false : mer ? /p/i.test(mer) : hindi ? /सायं|शाम|रात्रि|^रात|संध्या/.test(hindi) || (/दोपहर/.test(hindi) && h < 7) : null;
  if (pm && hh < 12) hh += 12;
  if (am && hh === 12) hh = 0;
  if (!mer && !hindi && hh <= 24 && !(pm || am)) {
    if (hh > 23) return null;
  }
  if (hh > 23) return null;
  return `${pad(hh)}:${pad(min)}`;
}

export function findTimes(input: string): FoundTime {
  const line = devDigits(input);
  // No \b around Hindi words: JavaScript word boundaries only know ASCII letters.
  const rx =
    /(सायं|शाम|रात्रि|रात|संध्या|प्रातः|प्रात|सुबह|दोपहर)?\s*(?<![\d:.])(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?|hrs|hours|बजे)(?![a-z])/gi;
  const hits: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = rx.exec(line))) {
    const mer = /a\.?\s*m|p\.?\s*m/i.test(m[4]) ? m[4].replace(/[\s.]/g, "") : null;
    const t = to24(+m[2], m[3] ? +m[3] : 0, mer, m[1] ?? null);
    if (t) hits.push(t);
  }
  // A bare range like "7 - 10 pm": give the first number the second's meridiem.
  if (hits.length === 1) {
    const r = /\b(\d{1,2})(?:[:.](\d{2}))?\s*(?:-|to|till|until)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?)/i.exec(line);
    if (r) {
      const mer = r[5].replace(/[\s.]/g, "");
      const a = to24(+r[1], r[2] ? +r[2] : 0, mer, null);
      if (a && a !== hits[0]) return { start: a, end: hits[0] };
    }
  }
  return { start: hits[0] ?? null, end: hits[1] ?? null };
}

function splitFunctions(line: string): string[] {
  const cuts: number[] = [];
  for (const [rx] of FUNCTIONS) {
    const g = new RegExp(rx.source, rx.flags + "g");
    let m: RegExpExecArray | null;
    while ((m = g.exec(line))) {
      cuts.push(m.index);
      if (!m[0].length) g.lastIndex++;
    }
  }
  const uniq = [...new Set(cuts)].sort((a, b) => a - b).filter((c, i, arr) => i === 0 || c - arr[i - 1] > 3);
  if (uniq.length < 2 || !/[,;]|\band\b/i.test(line)) return [line];
  const parts: string[] = [];
  for (let i = 0; i < uniq.length; i++) {
    const from = i === 0 ? 0 : uniq[i];
    const to = i + 1 < uniq.length ? uniq[i + 1] : line.length;
    const seg = line.slice(from, to).replace(/^[,;\s]+|[,;\s]+$/g, "").replace(/\s+and$/i, "").trim();
    if (seg) parts.push(seg);
  }
  // Split only when every part carries its own time; otherwise it's prose.
  return parts.every((p) => findTimes(p).start) ? parts : [line];
}

function matchFunction(line: string): string | null {
  for (const [rx, name] of FUNCTIONS) {
    const m = rx.exec(line);
    if (!m) continue;
    if (name === "Wedding") {
      // "Wedding invitation", "the wedding of", "wedding celebrations" are headings, not the ceremony.
      if (/wedding\s*(of|invitation|invite|celebrations?|festivities|functions?|events?|itinerary|card|website|app)|our\s*wedding|to\s*the\s*wedding/i.test(line)
        && !/ceremony|pheras?|vivah/i.test(line)) continue;
    }
    if (name.includes("$1")) {
      const v = m[1] ?? "";
      return name.replace("$1", v.charAt(0).toUpperCase() + v.slice(1).toLowerCase()).replace(/\s+/g, " ").trim();
    }
    return name;
  }
  return null;
}

const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s(-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
const cleanName = (s: string) => {
  const t = s.replace(/[^\p{L}\s.'-]/gu, " ").replace(/\b(chi|sau|ka|kum|chiranjeevi|saubhagyavati|late|shri|smt|dr|mr|mrs|ms)\.?\s+/gi, " ").trim().split(/\s+/)[0] ?? "";
  return t.length >= 2 ? titleCase(t) : null;
};

function findCouple(lines: string[]): { one: string | null; two: string | null } {
  const head = lines.slice(0, Math.min(lines.length, 30));
  for (const l of head) {
    const m = /^(.{2,40}?)\s+(?:weds|wed|&|and|♥|❤|संग|के\s*साथ|x)\s+(.{2,40})$/i.exec(l);
    if (m && !/famil|parivar|son|daughter|invite|request|pleasure|blessings/i.test(l)) {
      const a = cleanName(m[1]);
      const b = cleanName(m[2]);
      if (a && b && !matchFunction(l)) return { one: a, two: b };
    }
  }
  // Traditional: "Chi. Rohan" (groom) and "Chi. Sau. Kanika" / "Sau. Ka." (bride)
  const groom = head.map((l) => /\bchi\.?\s+(?!sau)([A-Z][a-z]+)/.exec(l)?.[1]).find(Boolean);
  const bride = head.map((l) => /\b(?:chi\.?\s*sau\.?|sau\.?\s*ka\.?|sau\.?)\s+([A-Z][a-z]+)/i.exec(l)?.[1]).find(Boolean);
  if (groom && bride) return { one: titleCase(bride), two: titleCase(groom) };
  return { one: null, two: null };
}

function findFamily(lines: string[]) {
  for (const l of lines) {
    const m = /(\p{Lu}[\p{L}]+(?:\s*(?:&|and)\s*\p{Lu}[\p{L}]+)?)\s+(families|family|parivar)\b/iu.exec(l);
    if (m && !/^(the|our|your|with|and)$/i.test(m[1])) {
      const kind = /parivar/i.test(m[2]) ? "parivar" : /&|\band\b/i.test(m[1]) ? "families" : "family";
      return `${titleCase(m[1]).replace(/ And /, " & ")} ${kind}`;
    }
  }
  return null;
}

const HINDI_CITIES: Record<string, string> = {
  "जयपुर": "Jaipur", "उदयपुर": "Udaipur", "जोधपुर": "Jodhpur", "जैसलमेर": "Jaisalmer", "नई दिल्ली": "New Delhi", "दिल्ली": "Delhi",
  "मुंबई": "Mumbai", "लखनऊ": "Lucknow", "आगरा": "Agra", "इंदौर": "Indore", "भोपाल": "Bhopal", "पटना": "Patna", "वाराणसी": "Varanasi",
  "कानपुर": "Kanpur", "अमृतसर": "Amritsar", "चंडीगढ़": "Chandigarh", "अहमदाबाद": "Ahmedabad", "पुणे": "Pune", "गुरुग्राम": "Gurugram",
  "नोएडा": "Noida", "देहरादून": "Dehradun", "पुष्कर": "Pushkar", "ऋषिकेश": "Rishikesh", "नागपुर": "Nagpur", "सूरत": "Surat",
};

function findCity(text: string) {
  const counts = new Map<string, number>();
  const add = (c: string, n: number) => n && counts.set(c, (counts.get(c) ?? 0) + n);
  for (const [hi, en] of Object.entries(HINDI_CITIES)) add(en, text.split(hi).length - 1);
  for (const c of CITIES) add(c, (text.match(new RegExp(`\\b${c}\\b`, "gi")) ?? []).length);
  let best: string | null = null;
  let max = 0;
  for (const [c, n] of counts) if (n > max) [best, max] = [c, n];
  return best === "Bangalore" ? "Bengaluru" : best === "Gurgaon" ? "Gurugram" : best;
}

// ---------------------------------------------------------------- main

/**
 * The couple's wedding hashtag. Cards print it as "#AshaKiVikram" (OCR sometimes
 * adds a space after the #). The longest one wins (a card may also show #love).
 */
export function findHashtag(raw: string): string | null {
  const tags = Array.from(raw.matchAll(/#\s?([A-Za-z][A-Za-z0-9_]{2,59})/g), (m) => m[1]);
  if (!tags.length) return null;
  return "#" + tags.sort((a, b) => b.length - a.length)[0];
}

export function parseInvite(raw: string, opts: { yearHint?: number | null; today?: Date } = {}): ParsedInvite {
  const text = normalise(raw);
  // "Baraat at 6 pm, Pheras at 9 pm" -> one line per function.
  const lines = text.split("\n").flatMap(splitFunctions);
  const warnings: string[] = [];
  const today = opts.today ?? new Date();

  // Dates seen on each line (for carrying a date header down to its functions).
  const dateOnLine = lines.map((l) => findDate(l));
  const fnOnLine = lines.map((l) => matchFunction(l));

  const starts = fnOnLine.map((f, i) => (f ? i : -1)).filter((i) => i >= 0);
  // A line that is only a date and sits right above a function is that
  // function's heading ("14 Feb" then "Haldi 9 am"), not part of the one before.
  const isHeader = (i: number) =>
    Boolean(dateOnLine[i]) && !fnOnLine[i] && !findTimes(lines[i]).start && Boolean(fnOnLine[i + 1]) && lines[i].length <= 40;
  const blocks = starts.map((s, k) => {
    let to = k + 1 < starts.length ? starts[k + 1] : lines.length;
    while (to - 1 > s && isHeader(to - 1)) to--;
    return { name: fnOnLine[s]!, from: s, to };
  });

  let assumedYear = false;
  const yearFor = (fd: FoundDate) => {
    if (fd.y) return fd.y;
    assumedYear = true;
    if (opts.yearHint) return opts.yearHint;
    const y = today.getFullYear();
    const candidate = new Date(y, fd.m - 1, fd.d);
    return candidate.getTime() < today.getTime() - 86400000 * 30 ? y + 1 : y;
  };

  const out: ParsedFunction[] = [];
  for (const b of blocks) {
    const blockLines = lines.slice(b.from, b.to);
    const blockText = blockLines.join("\n");

    // Date: in this block, else the nearest date above it.
    let fd: FoundDate | null = null;
    for (let i = b.from; i < b.to && !fd; i++) fd = dateOnLine[i];
    if (!fd) for (let i = b.from - 1; i >= 0 && !fd; i--) fd = dateOnLine[i];
    let date: string | null = null;
    if (fd) {
      const y = yearFor(fd);
      if (validDate(y, fd.m, fd.d)) date = `${y}-${pad(fd.m)}-${pad(fd.d)}`;
    }

    let start: string | null = null;
    let end: string | null = null;
    for (const l of blockLines) {
      const t = findTimes(l);
      if (t.start && !start) {
        start = t.start;
        end = t.end;
      } else if (t.start && start && !end && t.start !== start) end = t.start;
    }

    let venueName: string | null = null;
    let venueAddress: string | null = null;
    for (let i = 0; i < blockLines.length; i++) {
      const l = blockLines[i];
      const labelled = /^(?:venue|at|place|location|स्थान|स्थल)\s*[:\-–]?\s*(.+)$/i.exec(l);
      const cand = labelled ? labelled[1] : VENUE_WORDS.test(l) && !findTimes(l).start && !findDate(l) ? l : null;
      if (cand && !matchFunction(cand)) {
        const parts = cand.split(/,\s*/);
        venueName = parts[0].replace(/^(at|the venue)\s+/i, "").trim();
        if (parts.length > 1) venueAddress = parts.slice(1).join(", ");
        const next = blockLines[i + 1];
        if (!venueAddress && next && ADDRESS_WORDS.test(next) && !findTimes(next).start && !matchFunction(next)) venueAddress = next;
        break;
      }
    }

    let dressCode: string | null = null;
    for (const l of blockLines) {
      const m = /(?:dress\s*code|attire|theme|wear|colou?r\s*code)\s*[:\-–]?\s*(.+)$/i.exec(l);
      if (m) {
        dressCode = m[1].trim();
        break;
      }
      const s = /\bin\s+(shades\s+of\s+[\w\s&,]+|[\w\s]+\s+(?:attire|outfits?))/i.exec(l);
      if (s) {
        dressCode = titleCase(s[1].trim());
        break;
      }
    }

    const notes = blockLines
      .filter((l) => /\b(followed\s+by|onwards|lunch|dinner|hi-tea|high\s*tea|breakfast|drinks)\b/i.test(l) && !matchFunction(l))
      .join(" ")
      .slice(0, 200) || null;

    // A generic "Wedding" with no time and no date in its block is a heading, not a function.
    const ownDate = dateOnLine.slice(b.from, b.to).some(Boolean);
    if ((b.name === "Wedding" || b.name === "Reception") && !start && !ownDate && !venueName) continue;

    const confidence: ParsedFunction["confidence"] =
      date && start && venueName ? "high" : date && (start || venueName) ? "medium" : "low";
    out.push({
      name: b.name,
      date,
      startTime: start,
      endTime: end,
      venueName,
      venueAddress,
      dressCode,
      notes: notes && notes !== venueName ? notes : null,
      confidence,
      sourceText: blockText.slice(0, 300),
    });
  }

  // Video frames and two-language cards repeat the same function: merge them.
  const merged: ParsedFunction[] = [];
  for (const f of out) {
    const same = merged.find((m) => m.name === f.name && (m.date === f.date || !m.date || !f.date));
    if (!same) {
      merged.push(f);
      continue;
    }
    for (const k of ["date", "startTime", "endTime", "venueName", "venueAddress", "dressCode", "notes"] as const) {
      if (!same[k] && f[k]) same[k] = f[k];
    }
    same.confidence = same.date && same.startTime && same.venueName ? "high" : same.date && (same.startTime || same.venueName) ? "medium" : "low";
  }
  // A "Wedding" heading with no time, when its ceremonies are listed, is only a heading.
  const ceremonies = new Set(["Baraat", "Pheras", "Varmala", "Nikah", "Anand Karaj", "Milni"]);
  for (let i = merged.length - 1; i >= 0; i--) {
    const w = merged[i];
    if (w.name === "Wedding" && !w.startTime && merged.some((m) => ceremonies.has(m.name) && m.date === w.date)) merged.splice(i, 1);
  }
  merged.sort((a, b) => `${a.date ?? "9999"}${a.startTime ?? "99"}`.localeCompare(`${b.date ?? "9999"}${b.startTime ?? "99"}`));

  if (assumedYear) warnings.push("The invite doesn't show the year, so we've assumed it. Please check the dates.");
  if (HINDU_DATE.test(text) && merged.some((f) => !f.date))
    warnings.push("Some dates are written in the Hindu calendar. Please fill in the English date for those functions.");
  if (merged.some((f) => !f.startTime)) warnings.push("Some functions have no time we could read. Please add them.");
  if (!merged.length) warnings.push("We couldn't find any functions in this invite. You can add them yourself in a minute.");

  const couple = findCouple(lines);
  return { coupleOne: couple.one, coupleTwo: couple.two, familyLine: findFamily(lines), city: findCity(text), hashtag: findHashtag(raw), functions: merged, warnings };
}
