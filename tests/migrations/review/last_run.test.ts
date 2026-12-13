import { describe, expect, it } from "vitest";
import {
  appliedToSandboxCount,
  lastRunMigrationsFrom,
  sinceLastRun,
} from "../../../src/migrations/review/last_run.js";
import type { SavedRunResult } from "../../../src/migrations/file/migration_file.js";
import type { MigrationReviewPlan } from "../../../src/migrations/review/migration_review.js";

const applied = [
  {
    target: "primary",
    filename: "20261201000000_a.sql",
    sha256: "a".repeat(64),
  },
  {
    target: "primary",
    filename: "20261202000000_b.sql",
    sha256: "b".repeat(64),
  },
];
const saved = (
  command: SavedRunResult["command"],
  outcome: SavedRunResult["outcome"] = "passed",
): SavedRunResult => ({
  command,
  outcome,
  line: "Rehearsal passed",
  finishedAt: "2026-12-12T10:00:00.000Z",
  operationId: null,
  migrations: applied,
  failedMigration: null,
});

describe("migrations since the last run", () => {
  it.each(["passed", "failed", "cancelled"] as const)(
    "keeps what a %s run took",
    (outcome) => {
      expect(lastRunMigrationsFrom(saved("run", outcome))).toEqual(applied);
    },
  );

  it.each(["verify", "reset"] as const)(
    "knows no run once a %s replaced the saved result",
    (command) => {
      expect(lastRunMigrationsFrom(saved(command))).toBeUndefined();
    },
  );

  it("knows no run without a saved result", () => {
    expect(lastRunMigrationsFrom(null)).toBeUndefined();
  });

  it("tells new and edited files from replays", () => {
    expect(sinceLastRun(applied, applied[0]!)).toBe("replay");
    expect(
      sinceLastRun(applied, { ...applied[1]!, sha256: "c".repeat(64) }),
    ).toBe("changed");
    expect(
      sinceLastRun(applied, {
        target: "primary",
        filename: "20261203000000_c.sql",
        sha256: "d".repeat(64),
      }),
    ).toBe("new");
    expect(
      sinceLastRun(applied, { ...applied[0]!, target: "publication" }),
    ).toBe("new");
    expect(sinceLastRun([], applied[0]!)).toBe("new");
    expect(sinceLastRun(undefined, applied[0]!)).toBeUndefined();
  });

  it("counts the migrations the sandbox already has across targets", () => {
    const plan = (statuses: string[][]) =>
      ({
        targets: statuses.map((entries) => ({
          entries: entries.map((status) => ({ status })),
        })),
      }) as unknown as MigrationReviewPlan;
    expect(appliedToSandboxCount(undefined)).toBe(0);
    expect(
      appliedToSandboxCount(
        plan([
          ["represented_by_baseline", "applied_to_current_runtime"],
          ["applied_to_current_runtime", "candidate"],
        ]),
      ),
    ).toBe(2);
    expect(appliedToSandboxCount(plan([["candidate"], []]))).toBe(0);
  });
});
