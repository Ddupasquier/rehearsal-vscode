import { describe, expect, it } from "vitest";
import {
  SavedResultContractError,
  candidateFiles,
  decideRehearseFile,
  isKnownMigrationPath,
  migrationFileState,
  parseSavedRunResult,
  pathMatchesMigration,
  presentMigrationFileState,
  presentProjectResult,
  resultForMigrationFile,
  type SavedRunResult,
} from "../../../src/migrations/file/migration_file.js";
import type { ProjectSnapshot } from "../../../src/workspace/inspection/project_snapshot.js";

const sha = (character: string) => character.repeat(64);

const candidates = (
  files: NonNullable<ProjectSnapshot["candidates"]>["files"],
): NonNullable<ProjectSnapshot["candidates"]> => ({
  count: files.length,
  digest: sha("d"),
  files,
  targets: [{ name: "primary", configPath: "rehearsal.config.mjs", count: 1 }],
});

const sqlCandidates = candidates([
  {
    version: "20261201000000",
    name: "add_orders",
    filename: "20261201000000_add_orders.sql",
    sha256: sha("a"),
    target: "primary",
  },
  {
    version: "20261202000000",
    name: "add_index",
    filename: "20261202000000_add_index.sql",
    sha256: sha("b"),
    target: "primary",
  },
]);

const snapshot = (
  overrides: Partial<ProjectSnapshot> = {},
): ProjectSnapshot => ({
  workspaceName: "shop",
  workspaceRoot: "/workspace/shop",
  availability: "ready",
  candidates: sqlCandidates,
  ...overrides,
});

const savedData = (result: Record<string, unknown>) => ({
  state: "present",
  path: ".rehearsal/results/20261208T120000Z-run-0a1b2c3d.json",
  result: {
    schemaVersion: 1,
    rehearsalVersion: "2.7.0",
    resultId: "20261208T120000Z-run-0a1b2c3d",
    command: "run",
    outcome: "passed",
    line: "✓ Rehearsed 2 migrations · proof passed (npm test) · 41s",
    startedAt: "2026-12-08T11:59:19.000Z",
    finishedAt: "2026-12-08T12:00:00.000Z",
    durationMs: 41000,
    runtimeDurationMs: 30000,
    operationId: null,
    targets: ["primary"],
    candidateSha256: sha("d"),
    migrations: [
      {
        target: "primary",
        filename: "20261201000000_add_orders.sql",
        sha256: sha("a"),
      },
      {
        target: "primary",
        filename: "20261202000000_add_index.sql",
        sha256: sha("b"),
      },
    ],
    proofs: [],
    failure: null,
    ...result,
  },
});

const saved = (result: Record<string, unknown> = {}): SavedRunResult =>
  parseSavedRunResult(savedData(result))!;

describe("saved result contract", () => {
  it("reads a saved result and treats an absent one as none", () => {
    expect(
      parseSavedRunResult({ state: "absent", path: null, result: null }),
    ).toBeNull();
    expect(saved()).toMatchObject({
      command: "run",
      outcome: "passed",
      finishedAt: "2026-12-08T12:00:00.000Z",
      failedMigration: null,
    });
    expect(saved().migrations).toHaveLength(2);
  });

  it("keeps the failed migration from the failure record", () => {
    expect(
      saved({
        outcome: "failed",
        failure: {
          category: "migration_candidate_failure",
          code: "MIGRATION_FAILED",
          exitCode: 4,
          diagnosticId: "d-1",
          message: "Migration failed.",
          suggestions: [],
          migration: {
            filename: "20261202000000_add_index.sql",
            sha256: sha("b"),
          },
        },
      }).failedMigration,
    ).toEqual({
      target: null,
      filename: "20261202000000_add_index.sql",
      sha256: sha("b"),
      position: null,
      statement: null,
      line: null,
    });
  });

  it("keeps a newer result's target, position, statement and operation", () => {
    const result = saved({
      outcome: "failed",
      operationId: sha("e"),
      failure: {
        category: "migration_candidate_failure",
        code: "MANAGER_RUN_FAILED",
        exitCode: 6,
        diagnosticId: "d-1",
        message: "20261202000000_add_index.sql failed at statement 3.",
        suggestions: [],
        migration: {
          target: "primary",
          filename: "20261202000000_add_index.sql",
          sha256: sha("b"),
          position: 2,
          statement: 3,
          line: null,
        },
      },
    });
    expect(result.operationId).toBe(sha("e"));
    expect(result.failedMigration).toEqual({
      target: "primary",
      filename: "20261202000000_add_index.sql",
      sha256: sha("b"),
      position: 2,
      statement: 3,
      line: null,
    });
    expect(saved().operationId).toBeNull();
  });

  it.each([
    ["an unknown state", { state: "pending" }],
    ["an unknown outcome", savedData({ outcome: "skipped" })],
    [
      "a malformed digest",
      savedData({
        migrations: [{ target: "primary", filename: "x.sql", sha256: "abc" }],
      }),
    ],
    [
      "a path that leaves the migration folder",
      savedData({
        migrations: [
          { target: "primary", filename: "../secrets.sql", sha256: sha("a") },
        ],
      }),
    ],
    [
      "an absolute path",
      savedData({
        migrations: [
          { target: "primary", filename: "/etc/x.sql", sha256: sha("a") },
        ],
      }),
    ],
    ["an invalid time", savedData({ finishedAt: "yesterday" })],
    ...[
      ["a zero statement", { statement: 0 }],
      ["a fractional line", { line: 1.5 }],
      ["a text position", { position: "2" }],
      ["an unbounded position", { position: 1_000_001 }],
      ["an empty target", { target: "" }],
    ].map(([label, change]): [string, unknown] => [
      label as string,
      savedData({
        outcome: "failed",
        failure: {
          category: "migration_candidate_failure",
          code: "MANAGER_RUN_FAILED",
          exitCode: 6,
          diagnosticId: "d-1",
          message: "Migration failed.",
          suggestions: [],
          migration: {
            target: "primary",
            filename: "20261202000000_add_index.sql",
            sha256: sha("b"),
            position: 2,
            statement: null,
            line: null,
            ...(change as object),
          },
        },
      }),
    ]),
  ])("refuses %s", (_label, data) => {
    expect(() => parseSavedRunResult(data)).toThrow(SavedResultContractError);
  });
});

describe("migration file matching", () => {
  it.each([
    [
      "supabase/migrations/20261201000000_add_orders.sql",
      "20261201000000_add_orders.sql",
      true,
    ],
    [
      "db\\migrations\\20261201000000_add_orders.sql",
      "20261201000000_add_orders.sql",
      true,
    ],
    [
      "prisma/migrations/20261201000000_init/migration.sql",
      "20261201000000_init/migration.sql",
      true,
    ],
    ["drizzle/0003_brave_orders.sql", "0003_brave_orders.sql", true],
    [
      "supabase/migrations/120261201000000_add_orders.sql",
      "20261201000000_add_orders.sql",
      false,
    ],
    [
      "prisma/migrations/other/migration.sql",
      "20261201000000_init/migration.sql",
      false,
    ],
  ])("%s matches %s: %s", (path, filename, expected) => {
    expect(pathMatchesMigration(path, filename)).toBe(expected);
  });

  it("skips Prisma 8 candidates, which carry a migration hash rather than a file hash", () => {
    expect(
      candidateFiles(
        candidates([
          {
            nativeIdentity: {
              kind: "prisma8",
              migrationHash: sha("c"),
              to: "x",
            } as never,
            name: "init",
            filename: "app/init",
            sha256: sha("c"),
            target: "primary",
          },
          "20261201000000_add_orders.sql",
        ]),
      ),
    ).toEqual([
      {
        filename: "20261201000000_add_orders.sql",
        sha256: null,
        target: "primary",
      },
    ]);
  });

  it("recognizes candidates and previously rehearsed files by name", () => {
    const result = saved({
      migrations: [
        {
          target: "primary",
          filename: "20261101000000_old.sql",
          sha256: sha("e"),
        },
      ],
    });
    expect(
      isKnownMigrationPath(
        "supabase/migrations/20261202000000_add_index.sql",
        sqlCandidates,
        null,
      ),
    ).toBe(true);
    expect(
      isKnownMigrationPath(
        "supabase/migrations/20261101000000_old.sql",
        undefined,
        result,
      ),
    ).toBe(true);
    expect(isKnownMigrationPath("src/app.ts", sqlCandidates, result)).toBe(
      false,
    );
  });
});

describe("Rehearse This Migration decision", () => {
  const path = "supabase/migrations/20261202000000_add_index.sql";

  it("runs the complete candidate set that contains the saved file", () => {
    expect(
      decideRehearseFile({
        snapshot: snapshot(),
        relativePath: path,
        sha256: sha("b"),
      }),
    ).toEqual({
      kind: "run",
      filename: "20261202000000_add_index.sql",
      position: 2,
      count: 2,
    });
  });

  it("asks for a fresh inspection when the saved bytes differ", () => {
    expect(
      decideRehearseFile({
        snapshot: snapshot(),
        relativePath: path,
        sha256: sha("f"),
      }),
    ).toEqual({ kind: "stale", filename: "20261202000000_add_index.sql" });
  });

  it("refuses files that are not pending candidates", () => {
    expect(
      decideRehearseFile({
        snapshot: snapshot(),
        relativePath: "supabase/migrations/20261101000000_old.sql",
        sha256: sha("e"),
      }),
    ).toEqual({ kind: "not_candidate" });
  });

  describe("after a run applied every migration to the sandbox", () => {
    const entry = (
      filename: string,
      sha256: string,
      status: "represented_by_baseline" | "applied_to_current_runtime",
    ) => ({
      id: filename,
      target: "primary",
      name: filename,
      filename,
      sha256,
      order: 1,
      status,
      required: false,
      dependsOn: [],
      warnings: [],
      selectionReason: "",
    });
    const applied = snapshot({
      candidates: candidates([]),
      migrationReview: {
        schemaVersion: 1,
        candidateSha256: sha("d"),
        candidateCount: 0,
        selection: "complete-ordered-suffix",
        targets: [
          {
            name: "primary",
            provider: "postgresql",
            baselineGenerationId: "g",
            candidateSha256: sha("d"),
            entries: [
              entry(
                "20261101000000_old.sql",
                sha("e"),
                "represented_by_baseline",
              ),
              entry(
                "20261201000000_add_orders.sql",
                sha("a"),
                "applied_to_current_runtime",
              ),
              entry(
                "20261202000000_add_index.sql",
                sha("b"),
                "applied_to_current_runtime",
              ),
            ],
          },
        ],
      },
    });

    it("offers to rehearse the applied migrations again", () => {
      expect(
        decideRehearseFile({
          snapshot: applied,
          relativePath: path,
          sha256: sha("b"),
        }),
      ).toEqual({ kind: "applied", filename: "20261202000000_add_index.sql" });
    });

    it("offers the same for a SQLite sandbox from its history", () => {
      const { migrationReview, ...withoutReview } = applied;
      const sqlite = {
        ...withoutReview,
        sandboxHistory: {
          ...migrationReview!,
          targets: migrationReview!.targets.map((target) => ({
            ...target,
            provider: "sqlite" as const,
          })),
        },
      };
      expect(
        decideRehearseFile({
          snapshot: sqlite,
          relativePath: path,
          sha256: sha("b"),
        }),
      ).toEqual({ kind: "applied", filename: "20261202000000_add_index.sql" });
      expect(
        decideRehearseFile({
          snapshot: sqlite,
          relativePath: path,
          sha256: sha("f"),
        }),
      ).toEqual({ kind: "stale", filename: "20261202000000_add_index.sql" });
      expect(
        decideRehearseFile({
          snapshot: withoutReview,
          relativePath: path,
          sha256: sha("b"),
        }),
      ).toEqual({ kind: "not_candidate" });
    });

    it("asks for a fresh inspection when the applied file was edited", () => {
      expect(
        decideRehearseFile({
          snapshot: applied,
          relativePath: path,
          sha256: sha("f"),
        }),
      ).toEqual({ kind: "stale", filename: "20261202000000_add_index.sql" });
    });

    it("still refuses a file the verified baseline holds", () => {
      expect(
        decideRehearseFile({
          snapshot: applied,
          relativePath: "supabase/migrations/20261101000000_old.sql",
          sha256: sha("e"),
        }),
      ).toEqual({ kind: "not_candidate" });
    });

    it("does not offer a reset while other migrations are waiting", () => {
      expect(
        decideRehearseFile({
          snapshot: { ...applied, candidates: sqlCandidates },
          relativePath: "supabase/migrations/20261101000000_old.sql",
          sha256: sha("e"),
        }),
      ).toEqual({ kind: "not_candidate" });
      expect(
        decideRehearseFile({
          snapshot: {
            ...applied,
            candidates: candidates([
              {
                version: "20261203000000",
                name: "add_sku",
                filename: "20261203000000_add_sku.sql",
                sha256: sha("c"),
                target: "primary",
              },
            ]),
          },
          relativePath: path,
          sha256: sha("b"),
        }),
      ).toEqual({ kind: "not_candidate" });
    });
  });

  it("waits for a ready project with a candidate list", () => {
    for (const unready of [
      snapshot({ availability: "not_ready" }),
      (({ candidates: _candidates, ...rest }) => rest)(snapshot()),
    ])
      expect(
        decideRehearseFile({
          snapshot: unready,
          relativePath: path,
          sha256: sha("b"),
        }),
      ).toEqual({ kind: "not_ready" });
  });
});

describe("migration file state", () => {
  const path = "supabase/migrations/20261202000000_add_index.sql";
  const failure = (migration: unknown) => ({
    outcome: "failed",
    failure: {
      category: "migration_candidate_failure",
      code: "X",
      exitCode: 4,
      diagnosticId: "d",
      message: "m",
      suggestions: [],
      migration,
    },
  });

  it("reports passed, changed and not rehearsed against the saved bytes", () => {
    const result = saved();
    expect(
      migrationFileState({
        relativePath: path,
        sha256: sha("b"),
        candidates: sqlCandidates,
        result,
      })?.kind,
    ).toBe("passed");
    expect(
      migrationFileState({
        relativePath: path,
        sha256: sha("f"),
        candidates: sqlCandidates,
        result,
      })?.kind,
    ).toBe("changed");
    expect(
      migrationFileState({
        relativePath: path,
        sha256: sha("b"),
        candidates: sqlCandidates,
        result: null,
      }),
    ).toEqual({
      kind: "not_rehearsed",
      filename: "20261202000000_add_index.sql",
      result: null,
    });
    expect(
      migrationFileState({
        relativePath: "src/app.ts",
        sha256: sha("b"),
        candidates: sqlCandidates,
        result,
      }),
    ).toBeNull();
  });

  it("says where a failed rehearsal stopped", () => {
    const at = (migration: unknown) => {
      const state = migrationFileState({
        relativePath: path,
        sha256: sha("b"),
        candidates: sqlCandidates,
        result: saved(failure(migration)),
      });
      return state?.kind === "failed" ? state.failedAt : null;
    };
    expect(
      at({ filename: "20261202000000_add_index.sql", sha256: sha("b") }),
    ).toEqual({
      kind: "this_file",
    });
    expect(
      at({ filename: "20261201000000_add_orders.sql", sha256: sha("a") }),
    ).toEqual({
      kind: "other_migration",
      filename: "20261201000000_add_orders.sql",
    });
    expect(at(null)).toEqual({ kind: "other_step" });
  });

  it("treats a cancelled rehearsal as not rehearsed", () => {
    const state = migrationFileState({
      relativePath: path,
      sha256: sha("b"),
      candidates: sqlCandidates,
      result: saved({ outcome: "cancelled" }),
    })!;
    expect(state.kind).toBe("not_rehearsed");
    expect(presentMigrationFileState(state).tooltip).toContain("was cancelled");
  });

  it("reads the last rehearsal for a file after a reset or verify replaces it", () => {
    const run = saved();
    const reset: SavedRunResult = {
      ...saved(),
      command: "reset",
      migrations: [],
    };
    const verify: SavedRunResult = { ...reset, command: "verify" };
    expect(resultForMigrationFile(run, null)).toBe(run);
    expect(resultForMigrationFile(reset, run)).toBe(run);
    expect(resultForMigrationFile(verify, run)).toBe(run);
    expect(resultForMigrationFile(reset, null)).toBe(reset);
    expect(resultForMigrationFile(null, null)).toBeNull();
    const later = saved({ finishedAt: "2026-12-09T12:00:00.000Z" });
    expect(resultForMigrationFile(later, run)).toBe(later);
  });

  it("says a waiting file has not been rehearsed since the last reset", () => {
    const state = migrationFileState({
      relativePath: path,
      sha256: sha("b"),
      candidates: sqlCandidates,
      result: { ...saved(), command: "reset", migrations: [] },
    })!;
    expect(state.kind).toBe("not_rehearsed");
    expect(presentMigrationFileState(state).tooltip).toContain(
      "has not been rehearsed since the last reset.",
    );
  });

  it("gives every status a readable label that names the file", () => {
    const result = saved();
    const states = [
      migrationFileState({
        relativePath: path,
        sha256: sha("b"),
        candidates: sqlCandidates,
        result,
      }),
      migrationFileState({
        relativePath: path,
        sha256: sha("f"),
        candidates: sqlCandidates,
        result,
      }),
      migrationFileState({
        relativePath: path,
        sha256: sha("b"),
        candidates: sqlCandidates,
        result: saved(
          failure({
            filename: "20261201000000_add_orders.sql",
            sha256: sha("a"),
          }),
        ),
      }),
      migrationFileState({
        relativePath: path,
        sha256: sha("b"),
        candidates: sqlCandidates,
        result: null,
      }),
    ];
    expect(
      states.map((state) => presentMigrationFileState(state!).text),
    ).toEqual([
      "$(pass) Rehearsal: passed",
      "$(circle-outline) Rehearsal: changed since last run",
      "$(error) Rehearsal: failed",
      "$(circle-outline) Rehearsal: not rehearsed",
    ]);
    for (const state of states) {
      const presentation = presentMigrationFileState(state!);
      expect(presentation.accessibilityLabel).toContain(
        "20261202000000_add_index.sql",
      );
      expect(presentation.accessibilityLabel).toContain(
        "open the Rehearsal dashboard",
      );
      expect(presentation.accessibilityLabel).not.toContain("$(");
    }
    expect(presentMigrationFileState(states[2]!).accessibilityLabel).toContain(
      "failed at 20261201000000_add_orders.sql",
    );
  });

  it("names the statement or line where the open file failed", () => {
    for (const [reported, text] of [
      [{ statement: 3, line: null }, "failed at statement 3 in the last"],
      [{ statement: null, line: 12 }, "failed at line 12 in the last"],
      [{ statement: null, line: null }, "failed in the last rehearsal."],
    ] as const) {
      const state = migrationFileState({
        relativePath: path,
        sha256: sha("b"),
        candidates: sqlCandidates,
        result: saved(
          failure({
            target: "primary",
            filename: "20261202000000_add_index.sql",
            sha256: sha("b"),
            position: 2,
            ...reported,
          }),
        ),
      });
      expect(presentMigrationFileState(state!).tooltip).toContain(
        `20261202000000_add_index.sql ${text}`,
      );
    }
  });

  it("summarizes the project's last result when no migration is open", () => {
    expect(presentProjectResult(saved())).toMatchObject({
      text: "$(pass) Rehearsal: last run passed",
    });
    expect(
      presentProjectResult(saved({ command: "verify", outcome: "failed" }))
        .text,
    ).toBe("$(error) Rehearsal: last verify failed");
  });
});
