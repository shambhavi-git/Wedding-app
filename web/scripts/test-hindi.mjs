// Every phrase the guest app shows through t()/tr() must have a Hindi entry in
// src/lib/client/hi.ts, so a new English-only line fails CI instead of
// appearing in English for Hindi readers.
// Run: node scripts/test-hindi.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../src", import.meta.url));
const { HI } = await import(new URL("../src/lib/client/hi.ts", import.meta.url).href);
const used = new Set();
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx?$/.test(f)) {
      const s = readFileSync(p, "utf8");
      // t("…"), tr("…"), tt("…") and t(cond ? "…" : "…")
      for (const m of s.matchAll(/\b(?:t|tr|tt)\(\s*(?:[\w.]+\s*(?:===|>|<)[^?]*\?\s*)?"((?:[^"\\]|\\.)*)"(?:\s*:\s*"((?:[^"\\]|\\.)*)")?/g)) {
        used.add(m[1]);
        if (m[2]) used.add(m[2]);
      }
    }
  }
};
walk(root);
const missing = [...used].filter((k) => !(k in HI));
console.log(`Hindi: ${used.size} phrases used, ${Object.keys(HI).length} translated, ${missing.length} missing`);
for (const k of missing) console.log("  MISSING:", k);
process.exit(missing.length ? 1 : 0);
