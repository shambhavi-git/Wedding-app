#!/usr/bin/env node
/**
 * Runs the pgTAP suite in supabase/tests/database against the migrations in
 * supabase/migrations, using PGlite (real Postgres compiled to WebAssembly).
 * No Docker or local Postgres needed, so it runs on any laptop and in CI.
 *
 *   npm test              summary per file, failures in full
 *   npm test -- --verbose every TAP line
 *
 * Exit code 1 if any file errors, any test fails, or a plan is not met.
 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgtap } from "@electric-sql/pglite-pgtap";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const migrationsDir = join(root, "supabase/migrations");
const testsDir = join(root, "supabase/tests/database");
const verbose = process.argv.includes("--verbose");

const sqlFiles = (dir) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

const db = await PGlite.create({ extensions: { pgtap } });
await db.exec(readFileSync(join(here, "supabase-stub.sql"), "utf8"));

for (const file of sqlFiles(migrationsDir)) {
  try {
    await db.exec(readFileSync(join(migrationsDir, file), "utf8"));
    console.log(`migrated  ${file}`);
  } catch (err) {
    console.error(`MIGRATION FAILED  ${file}\n  ${err.message}`);
    process.exit(1);
  }
}

let failedFiles = 0;
let totalTests = 0;

for (const file of sqlFiles(testsDir)) {
  const sql = readFileSync(join(testsDir, file), "utf8");
  const lines = [];
  let error = null;
  try {
    const results = await db.exec(sql);
    for (const r of results) {
      for (const row of r.rows) {
        for (const v of Object.values(row)) {
          if (typeof v === "string") lines.push(...v.split("\n"));
        }
      }
    }
  } catch (err) {
    error = err;
  }
  // pg_prove gives each file a fresh connection. Emulate that: no open
  // transaction, role, settings or pgTAP temp tables carry over.
  for (const stmt of ["rollback", "reset role", "reset all", "discard temp"]) {
    try {
      await db.exec(stmt);
    } catch {
      /* nothing to reset */
    }
  }

  const oks = lines.filter((l) => /^ok \d+/.test(l)).length;
  const notOks = lines.filter((l) => /^not ok \d+/.test(l));
  const planLine = lines.find((l) => /^1\.\.\d+/.test(l));
  const planned = planLine ? Number(planLine.slice(3)) : null;
  const ran = oks + notOks.length;
  totalTests += ran;

  const problems = [];
  if (error) problems.push(`error: ${error.message}`);
  if (notOks.length) problems.push(`${notOks.length} failed`);
  if (planned === null) problems.push("no plan");
  else if (planned !== ran) problems.push(`planned ${planned}, ran ${ran}`);

  if (problems.length) {
    failedFiles++;
    console.log(`FAIL      ${file}  (${problems.join("; ")})`);
    // Print failures and their diagnostics.
    let inFailure = false;
    for (const l of lines) {
      if (/^not ok/.test(l)) inFailure = true;
      else if (/^ok \d+/.test(l)) inFailure = false;
      if (inFailure || verbose) console.log(`  ${l}`);
    }
  } else {
    console.log(`ok        ${file}  (${ran} tests)`);
    if (verbose) for (const l of lines) console.log(`  ${l}`);
  }
}

await db.close();
console.log(
  failedFiles
    ? `\n${failedFiles} test file(s) failed.`
    : `\nAll ${totalTests} database tests passed.`,
);
process.exit(failedFiles ? 1 : 0);
