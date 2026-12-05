import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { registryTableNames } from "./schema-registry";
import { RETENTION_REGISTRY, retentionTableNames } from "./retention-registry";

describe("retention completeness", () => {
  it("every schema-registry table has a retention decision", () => {
    const schema = registryTableNames();
    const retention = retentionTableNames();
    expect(retention).toEqual(schema);
  });

  // K-105: the registry said three tables were never purged after K-068
  // started purging them. It must match what the purge job really deletes.
  it("tables marked purged are exactly the purge job targets", () => {
    const service = readFileSync("lib/services/retention-purge.service.ts", "utf8");
    const targets = [...service.matchAll(/^\s+(?:\{ )?table: "([a-z_]+)", column:|^\s+table: "([a-z_]+)",\r?\n\s+column:/gm)]
      .map((m) => m[1] ?? m[2])
      .sort();
    const purged = RETENTION_REGISTRY.filter((entry) => entry.purged).map((entry) => entry.table).sort();
    expect(targets.length).toBeGreaterThan(10);
    expect(purged).toEqual(targets);
  });
});
