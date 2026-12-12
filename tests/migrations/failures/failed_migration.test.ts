import { describe, expect, it } from "vitest";
import {
  describeFailedMigration,
  failedCandidateNote,
  failedCandidateState,
  lastFailedMigrationFrom,
  pendingFailedMigration,
  type LastFailedMigration,
} from "../../../src/migrations/failures/failed_migration.js";
import type { SavedRunResult } from "../../../src/migrations/file/migration_file.js";

const sha = (character: string) => character.repeat(64);
const failedFile = "20261208230000_account_data_deletion.sql";

const result = (overrides: Partial<SavedRunResult> = {}): SavedRunResult => ({
  command: "run",
  outcome: "failed",
  line: `✗ ${failedFile} failed · details in .rehearsal/results/latest.json`,
  finishedAt: "2026-12-09T07:22:28.000Z",
  operationId: sha("e"),
  migrations: [
    {
      target: "primary",
      filename: "20261201000000_create_accounts.sql",
      sha256: sha("a"),
    },
    {
      target: "analytics",
      filename: "20261202000000_events.sql",
      sha256: sha("c"),
    },
    { target: "primary", filename: failedFile, sha256: sha("b") },
  ],
  failedMigration: {
    target: "primary",
    filename: failedFile,
    sha256: sha("b"),
    position: 2,
    statement: 1,
    line: null,
  },
  ...overrides,
});

const located: LastFailedMigration = {
  operationId: sha("e"),
  target: "primary",
  filename: failedFile,
  sha256: sha("b"),
  position: 2,
  count: 2,
  statement: 1,
  line: null,
};

describe("the migration the last run failed on", () => {
  it("counts its position among the run's migrations for its target", () => {
    expect(lastFailedMigrationFrom(result())).toEqual(located);
    expect(describeFailedMigration(located)).toBe(
      `${failedFile} at statement 1 (migration 2 of 2 for primary)`,
    );
  });

  it("names a reported line, and only the target when the position is unknown", () => {
    expect(
      describeFailedMigration({ ...located, statement: null, line: 7 }),
    ).toBe(`${failedFile} at line 7 (migration 2 of 2 for primary)`);
    expect(
      describeFailedMigration({ ...located, position: null, count: null }),
    ).toBe(`${failedFile} at statement 1 (for primary)`);
    expect(
      describeFailedMigration({
        ...located,
        target: null,
        position: null,
        count: null,
        statement: null,
      }),
    ).toBe(failedFile);
  });

  it("drops a position that does not point at the same file and digest", () => {
    for (const position of [1, 3]) {
      const failed = lastFailedMigrationFrom(
        result({
          failedMigration: { ...result().failedMigration!, position },
        }),
      );
      expect(failed).toMatchObject({ position: null, count: null });
    }
  });

  it("names nothing for passed, cancelled, verify or unattributed results", () => {
    expect(lastFailedMigrationFrom(null)).toBeUndefined();
    expect(
      lastFailedMigrationFrom(result({ outcome: "passed" })),
    ).toBeUndefined();
    expect(
      lastFailedMigrationFrom(result({ outcome: "cancelled" })),
    ).toBeUndefined();
    expect(
      lastFailedMigrationFrom(result({ command: "verify" })),
    ).toBeUndefined();
    expect(
      lastFailedMigrationFrom(result({ failedMigration: null })),
    ).toBeUndefined();
  });

  it("marks a pending candidate failed while its digest matches, and changed after an edit", () => {
    const candidate = {
      filename: failedFile,
      sha256: sha("b"),
      target: "primary",
    };
    expect(failedCandidateState(located, candidate)).toBe("failed");
    expect(
      failedCandidateState(located, { ...candidate, sha256: sha("f") }),
    ).toBe("changed");
    expect(
      failedCandidateState(located, { ...candidate, target: "analytics" }),
    ).toBeNull();
    expect(
      failedCandidateState(
        { ...located, target: null },
        {
          ...candidate,
          target: "analytics",
        },
      ),
    ).toBe("failed");
    expect(failedCandidateState(undefined, candidate)).toBeNull();
    expect(failedCandidateNote(located, "failed")).toBe(
      "Failed at statement 1 in the last rehearsal. Fix it, then rehearse again.",
    );
    expect(failedCandidateNote(located, "changed")).toBe(
      "Changed since it failed in the last rehearsal.",
    );
  });

  it("finds the failed file among the current candidates, ignoring plain filenames", () => {
    const candidates = (
      files: NonNullable<
        Parameters<typeof pendingFailedMigration>[0]["candidates"]
      >["files"],
    ) => ({
      count: files.length,
      digest: sha("d"),
      files,
      targets: [],
    });
    const object = {
      version: "20261208230000",
      name: "account_data_deletion",
      filename: failedFile,
      sha256: sha("b"),
      target: "primary",
    };
    expect(
      pendingFailedMigration({
        lastFailedMigration: located,
        candidates: candidates([object]),
      }),
    ).toEqual({ migration: located, state: "failed" });
    expect(
      pendingFailedMigration({
        lastFailedMigration: located,
        candidates: candidates([failedFile]),
      }),
    ).toBeUndefined();
    expect(
      pendingFailedMigration({ candidates: candidates([object]) }),
    ).toBeUndefined();
  });
});
