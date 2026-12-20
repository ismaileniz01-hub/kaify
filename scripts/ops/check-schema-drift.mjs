#!/usr/bin/env node
/**
 * Compares `supabase db diff --linked` output with the known production drift.
 *
 * Production predates the migration chain and keeps a legacy shape the code is
 * written for (gem_ledger.transaction_type, extra enum labels, legacy profile
 * columns, platform grants that `revoke` cannot remove). That difference is
 * expected and recorded in supabase/drift-baseline.sql. Before this check
 * the daily job failed on it every day, so a new, real difference could not
 * be told apart from the old ones.
 *
 * usage: check-schema-drift.mjs <diff.sql> <baseline.sql>
 *   exit 1: the diff has a statement line the baseline does not (new drift)
 *   exit 0: no new lines; baseline lines that no longer differ are listed as a
 *           notice so the baseline can be trimmed
 *   exit 2: usage or read error (fails closed)
 */
import { existsSync, readFileSync } from "node:fs";

export function driftLines(text) {
  const out = new Set();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("--")) continue;
    out.add(line);
  }
  return out;
}

export function compareDrift(diffText, baselineText) {
  const diff = driftLines(diffText);
  const baseline = driftLines(baselineText);
  return {
    added: [...diff].filter((l) => !baseline.has(l)),
    resolved: [...baseline].filter((l) => !diff.has(l)),
  };
}

function main(argv) {
  const [diffPath, baselinePath] = argv;
  if (!diffPath || !baselinePath) {
    console.error("usage: check-schema-drift.mjs <diff.sql> <baseline.sql>");
    return 2;
  }
  if (!existsSync(baselinePath)) {
    console.error(`::error::Drift baseline ${baselinePath} is missing.`);
    return 2;
  }
  const diffText = existsSync(diffPath) ? readFileSync(diffPath, "utf8") : "";
  const { added, resolved } = compareDrift(diffText, readFileSync(baselinePath, "utf8"));
  if (resolved.length) {
    console.log(
      `::notice::${resolved.length} known drift line(s) no longer differ; supabase/drift-baseline.sql can be trimmed.`,
    );
    console.log("::group::Known drift lines that no longer differ");
    for (const line of resolved) console.log(`  ${line}`);
    console.log("::endgroup::");
  }
  if (added.length) {
    console.log(`::error::Production schema has ${added.length} new difference(s) from the migrations:`);
    for (const line of added) console.log(`  ${line}`);
    return 1;
  }
  console.log("No new schema drift (known legacy differences only).");
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exit(main(process.argv.slice(2)));
}
